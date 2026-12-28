import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { jsPDF } from 'jspdf';
import { PAGE_BACKGROUND_STYLES } from '../../data/seed';
import { getAllAttachmentsForNote } from '../../db/database';
import { renderSingleStroke } from '../stylus/StrokeRenderer';
import { getPageLayoutMetrics } from '../../utils/pageGeometry';
import {
  blockToPrintableHtml,
  serializeBlocksToMarkdown,
} from '../../utils/blockSerializers';
import { getResolvedStyleConfig, styleConfigToCssVars } from '../../utils/stylePresets';
import type { NoteItem, NotePage, PageBackgroundId, PageTemplate, StoredAttachmentRecord } from '../../types';

export type PdfDeliveryOutcome = 'shared' | 'downloaded' | 'saved-documents' | 'canceled';

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function safeName(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'note';
}

function isCanceledError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /cancel/i.test(msg);
}

function extractBase64Payload(dataUri: string): string {
  const idx = dataUri.indexOf('base64,');
  return idx >= 0 ? dataUri.slice(idx + 7) : dataUri;
}

export function htmlToMarkdown(html: string): string {
  const tmp = document.createElement('div');
  tmp.innerHTML = html;

  const lines: string[] = [];
  function walk(node: Node): void {
    if (node.nodeType === Node.TEXT_NODE) {
      return;
    }
    if (!(node instanceof HTMLElement)) return;
    const tag = node.tagName.toLowerCase();
    if (tag === 'h1') {
      lines.push(`# ${node.innerText.trim()}\n`);
    } else if (tag === 'h2') {
      lines.push(`## ${node.innerText.trim()}\n`);
    } else if (tag === 'h3') {
      lines.push(`### ${node.innerText.trim()}\n`);
    } else if (tag === 'p') {
      const t = node.innerText.trim();
      if (t) lines.push(`${t}\n`);
    } else if (tag === 'ul' || tag === 'ol') {
      const items = Array.from(node.querySelectorAll(':scope > li'));
      items.forEach((li, idx) => {
        const checked = li.getAttribute('data-checked');
        const txt = li.textContent?.trim() ?? '';
        if (checked === 'true') {
          lines.push(`- [x] ${txt}`);
        } else if (checked === 'false') {
          lines.push(`- [ ] ${txt}`);
        } else if (tag === 'ol') {
          lines.push(`${idx + 1}. ${txt}`);
        } else {
          lines.push(`- ${txt}`);
        }
      });
      lines.push('');
    } else if (tag === 'table') {
      const rows = Array.from(node.querySelectorAll('tr'));
      rows.forEach((tr, rIdx) => {
        const cells = Array.from(tr.querySelectorAll('th,td')).map((c) => c.textContent?.trim() ?? '');
        lines.push(`| ${cells.join(' | ')} |`);
        if (rIdx === 0) lines.push(`| ${cells.map(() => '---').join(' | ')} |`);
      });
      lines.push('');
    } else if (tag === 'blockquote') {
      lines.push(`> ${node.innerText.trim()}\n`);
    } else {
      Array.from(node.childNodes).forEach(walk);
    }
  }

  Array.from(tmp.childNodes).forEach(walk);
  return lines.join('\n').trim() || tmp.innerText.trim();
}

export function exportNoteAsJson(note: NoteItem): void {
  const blob = new Blob([JSON.stringify(note, null, 2)], { type: 'application/json' });
  downloadBlob(blob, `${safeName(note.title)}.json`);
}

export function exportWorkspaceAsJson(payload: unknown): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  downloadBlob(blob, `note-and-stylus-backup-${new Date().toISOString().slice(0, 10)}.json`);
}

export function exportNoteAsMarkdown(note: NoteItem): void {
  const sections: string[] = [`# ${note.title}`, ''];
  if (note.tags.length > 0) {
    sections.push(`Tags: ${note.tags.map((t) => `#${t}`).join(' ')}`, '');
  }
  note.pages.forEach((p, idx) => {
    sections.push(`---`, `## Page ${idx + 1}: ${p.label}`, '');
    sections.push(htmlToMarkdown(p.html));
    if (p.blocks && p.blocks.length > 0) {
      sections.push('', serializeBlocksToMarkdown(p.blocks));
    }
    if (p.stickyNotes.length > 0) {
      sections.push('', '### Sticky Notes');
      p.stickyNotes.forEach((s) => sections.push(`- ${s.text}`));
    }
    if (p.textBoxes.length > 0) {
      sections.push('', '### Text Boxes');
      p.textBoxes.forEach((tb) => sections.push(`- ${tb.text}`));
    }
    if (p.strokes.length > 0) {
      sections.push('', `> _(${p.strokes.length} stylus ink stroke(s) — export as PDF to preserve ink.)_`);
    }
    sections.push('');
  });
  const blob = new Blob([sections.join('\n')], { type: 'text/markdown;charset=utf-8' });
  downloadBlob(blob, `${safeName(note.title)}.md`);
}

function drawTemplateOnCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  tpl: PageTemplate,
  isLight: boolean,
): void {
  const lineCol = isLight ? 'rgba(68,71,73,0.18)' : 'rgba(142,145,147,0.18)';
  ctx.save();
  ctx.strokeStyle = lineCol;
  ctx.fillStyle = lineCol;
  ctx.lineWidth = 1;

  if (tpl === 'lined' || tpl === 'lined-narrow' || tpl === 'lined-wide' || tpl === 'journal') {
    const gap = tpl === 'lined-narrow' ? 22 : tpl === 'lined-wide' ? 40 : 30;
    for (let y = gap; y < h; y += gap) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  } else if (tpl === 'grid' || tpl === 'grid-narrow' || tpl === 'storyboard') {
    const size = tpl === 'grid-narrow' ? 20 : tpl === 'storyboard' ? 120 : 32;
    for (let x = size; x < w; x += size) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = size; y < h; y += size) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  } else if (tpl === 'dot-grid') {
    for (let x = 24; x < w; x += 24) {
      for (let y = 24; y < h; y += 24) {
        ctx.beginPath();
        ctx.arc(x, y, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (tpl === 'cornell') {
    ctx.beginPath();
    ctx.moveTo(w * 0.28, 0);
    ctx.lineTo(w * 0.28, h * 0.85);
    ctx.moveTo(0, h * 0.85);
    ctx.lineTo(w, h * 0.85);
    ctx.stroke();
    for (let y = 32; y < h * 0.85; y += 30) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

async function blobToImage(blob: Blob): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

function collectTextBlocks(html: string): { tag: string; text: string; checked?: string | null }[] {
  const tmp = document.createElement('div');
  tmp.innerHTML = html || '';
  const blocks: { tag: string; text: string; checked?: string | null }[] = [];

  const walk = (node: Node): void => {
    if (node.nodeType === Node.TEXT_NODE) {
      const txt = (node.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (txt) blocks.push({ tag: 'p', text: txt });
      return;
    }
    if (!(node instanceof HTMLElement)) return;
    const tag = node.tagName.toLowerCase();

    if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'p' || tag === 'blockquote') {
      const txt = (node.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (txt) blocks.push({ tag, text: txt });
      return;
    }
    if (tag === 'li') {
      const txt = (node.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (txt) blocks.push({ tag: 'li', text: txt, checked: node.getAttribute('data-checked') });
      return;
    }
    if (tag === 'ul' || tag === 'ol') {
      Array.from(node.children).forEach(walk);
      return;
    }
    if (tag === 'table') {
      Array.from(node.querySelectorAll('tr')).forEach((tr) => {
        const rowTxt = Array.from(tr.querySelectorAll('th,td'))
          .map((c) => (c.textContent ?? '').trim())
          .join('  |  ');
        if (rowTxt.trim()) blocks.push({ tag: 'p', text: rowTxt });
      });
      return;
    }
    if (tag === 'div') {
      const hasBlockChild = Array.from(node.children).some((c) =>
        ['h1', 'h2', 'h3', 'p', 'div', 'ul', 'ol', 'li', 'blockquote', 'table'].includes(c.tagName.toLowerCase()),
      );
      if (hasBlockChild) {
        Array.from(node.childNodes).forEach(walk);
      } else {
        const txt = (node.textContent ?? '').replace(/\s+/g, ' ').trim();
        if (txt) blocks.push({ tag: 'p', text: txt });
      }
      return;
    }
    Array.from(node.childNodes).forEach(walk);
  };

  Array.from(tmp.childNodes).forEach(walk);
  return blocks;
}

export async function renderPageToCanvas(
  note: NoteItem,
  page: NotePage,
  attachmentsMap: Map<string, StoredAttachmentRecord>,
): Promise<HTMLCanvasElement> {
  const layout = getPageLayoutMetrics(note.pageSize, note.pageOrientation);
  const width = layout.logicalWidth;
  const height = layout.logicalHeight;
  let contentW = width;
  let contentH = height;

  for (const s of page.strokes) {
    for (const pt of s.points) {
      if (pt.x + 28 > contentW) contentW = pt.x + 28;
      if (pt.y + 28 > contentH) contentH = pt.y + 28;
    }
  }
  for (const st of page.stickyNotes) {
    if (st.x + 210 > contentW) contentW = st.x + 210;
    if (st.y + 140 > contentH) contentH = st.y + 140;
  }
  for (const tb of page.textBoxes) {
    if (tb.x + tb.width + 20 > contentW) contentW = tb.x + tb.width + 20;
    if (tb.y + 92 > contentH) contentH = tb.y + 92;
  }

  const fitScale = Math.min(1, width / contentW, height / contentH);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const bgId: PageBackgroundId = page.background ?? note.pageBackground;
  const bgMeta = PAGE_BACKGROUND_STYLES[bgId] ?? PAGE_BACKGROUND_STYLES.transparent;
  ctx.fillStyle = bgMeta.bgHex;
  ctx.fillRect(0, 0, width, height);

  if (page.pdfPageImageId) {
    const pdfRec = attachmentsMap.get(page.pdfPageImageId);
    if (pdfRec) {
      const pdfImg = await blobToImage(pdfRec.blob);
      if (pdfImg) {
        const scale = Math.min(width / pdfImg.naturalWidth, height / pdfImg.naturalHeight);
        const drawW = pdfImg.naturalWidth * scale;
        const drawH = pdfImg.naturalHeight * scale;
        const drawX = (width - drawW) / 2;
        const drawY = (height - drawH) / 2;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(pdfImg, drawX, drawY, drawW, drawH);
      }
    }
  } else {
    drawTemplateOnCanvas(ctx, width, height, page.template ?? note.pageTemplate, bgMeta.isLight);
  }

  ctx.save();
  if (fitScale < 1) {
    ctx.scale(fitScale, fitScale);
  }

  // Render typed text blocks (handles h1-h3, p, div, li, blockquote, table, bare text)
  const blocks = collectTextBlocks(page.html);
  let y = 72;
  const padX = 56;
  const maxW = Math.max(240, contentW - padX * 2);
  ctx.fillStyle = bgMeta.textHex;

  for (const blk of blocks) {
    if (blk.tag === 'h1') {
      ctx.font = '700 32px Mulish, sans-serif';
      for (const ln of wrapText(ctx, blk.text, maxW)) {
        ctx.fillText(ln, padX, y);
        y += 42;
      }
      y += 8;
    } else if (blk.tag === 'h2') {
      ctx.font = '600 24px Mulish, sans-serif';
      for (const ln of wrapText(ctx, blk.text, maxW)) {
        ctx.fillText(ln, padX, y);
        y += 32;
      }
      y += 6;
    } else if (blk.tag === 'h3') {
      ctx.font = '600 20px Mulish, sans-serif';
      for (const ln of wrapText(ctx, blk.text, maxW)) {
        ctx.fillText(ln, padX, y);
        y += 28;
      }
      y += 4;
    } else if (blk.tag === 'li') {
      ctx.font = '400 17px Geist, sans-serif';
      const prefix = blk.checked === 'true' ? '☑ ' : blk.checked === 'false' ? '☐ ' : '• ';
      for (const ln of wrapText(ctx, prefix + blk.text, maxW - 18)) {
        ctx.fillText(ln, padX + 12, y);
        y += 26;
      }
    } else {
      ctx.font = '400 18px Geist, sans-serif';
      for (const ln of wrapText(ctx, blk.text, maxW)) {
        ctx.fillText(ln, padX, y);
        y += 28;
      }
      y += 8;
    }
  }

  // Render structured content blocks cleanly into PNG/PDF canvas exports
  if (page.blocks && page.blocks.length > 0) {
    const mdLines = serializeBlocksToMarkdown(page.blocks).split(/\r?\n/);
    y += 10;
    for (const rawLine of mdLines) {
      const line = rawLine.trim();
      if (!line) {
        y += 8;
        continue;
      }
      if (y > height - 48) break;
      const isHeading = line.startsWith('#### ');
      const cleanLine = line
        .replace(/^####\s+/, '')
        .replace(/^>\s?/, '')
        .replace(/\*\*/g, '');
      ctx.font = isHeading ? '700 18px Mulish, sans-serif' : '400 14px Geist, sans-serif';
      ctx.fillStyle = bgMeta.textHex;
      for (const ln of wrapText(ctx, cleanLine, maxW)) {
        if (y > height - 40) break;
        ctx.fillText(ln, padX, y);
        y += isHeading ? 24 : 20;
      }
    }
  }

  // Render image attachments
  for (const ref of page.attachments) {
    if (ref.kind !== 'image' && ref.kind !== 'scan') continue;
    const rec = attachmentsMap.get(ref.id);
    if (!rec) continue;
    const img = await blobToImage(rec.blob);
    if (!img) continue;
    const targetW = Math.min(maxW, ref.width ?? 360);
    const ratio = img.naturalHeight / Math.max(1, img.naturalWidth);
    const targetH = targetW * ratio;
    const ix = ref.x ?? padX;
    const iy = ref.y ?? Math.min(contentH - targetH - 40, y + 16);
    ctx.drawImage(img, ix, iy, targetW, targetH);
    y = Math.max(y, iy + targetH + 20);
  }

  // Render sticky notes
  for (const st of page.stickyNotes) {
    const sw = st.width ?? 190;
    const sh = st.height ?? 120;
    ctx.save();
    ctx.fillStyle = st.color || '#F7E28C';
    ctx.fillRect(st.x, st.y, sw, sh);
    ctx.fillStyle = '#1C1B1B';
    ctx.font = '500 14px Geist, sans-serif';
    let sy = st.y + 24;
    wrapText(ctx, st.text, Math.max(80, sw - 24)).slice(0, Math.max(3, Math.floor((sh - 30) / 19))).forEach((ln) => {
      ctx.fillText(ln, st.x + 12, sy);
      sy += 19;
    });
    ctx.restore();
  }

  // Render text boxes
  for (const tb of page.textBoxes) {
    ctx.save();
    ctx.strokeStyle = bgMeta.isLight ? 'rgba(68,71,73,0.45)' : 'rgba(229,226,225,0.45)';
    ctx.strokeRect(tb.x, tb.y, tb.width, 72);
    ctx.fillStyle = bgMeta.textHex;
    ctx.font = '400 15px Geist, sans-serif';
    let ty = tb.y + 24;
    wrapText(ctx, tb.text, tb.width - 18).slice(0, 3).forEach((ln) => {
      ctx.fillText(ln, tb.x + 9, ty);
      ty += 20;
    });
    ctx.restore();
  }

  // Render stylus ink strokes (tape on top so concealed answers stay covered)
  for (const s of page.strokes) {
    if (s.tool !== 'tape') renderSingleStroke(ctx, s);
  }
  for (const s of page.strokes) {
    if (s.tool === 'tape') renderSingleStroke(ctx, s);
  }

  ctx.restore();
  return canvas;
}

export async function exportPageAsPng(note: NoteItem, pageIndex: number): Promise<void> {
  const page = note.pages[pageIndex];
  if (!page) return;
  const recs = await getAllAttachmentsForNote(note.id);
  const map = new Map(recs.map((r) => [r.id, r]));
  const canvas = await renderPageToCanvas(note, page, map);
  await new Promise<void>((resolve) => {
    canvas.toBlob((blob) => {
      if (blob) downloadBlob(blob, `${safeName(note.title)}-page-${pageIndex + 1}.png`);
      resolve();
    }, 'image/png');
  });
}

async function buildNotesPdf(notes: NoteItem[]): Promise<{ pdf: jsPDF; filename: string; title: string }> {
  const validNotes = notes.filter((n) => n.pages.length > 0);
  const firstNote = validNotes[0] ?? notes[0];
  const firstLayout = getPageLayoutMetrics(firstNote?.pageSize, firstNote?.pageOrientation);

  const pdf = new jsPDF({
    orientation: firstLayout.pdfOrientation,
    unit: 'pt',
    format: firstLayout.pdfFormat,
  });

  let isFirstPage = true;
  for (const note of validNotes) {
    const recs = await getAllAttachmentsForNote(note.id);
    const map = new Map(recs.map((r) => [r.id, r]));
    const layout = getPageLayoutMetrics(note.pageSize, note.pageOrientation);

    for (const page of note.pages) {
      if (!isFirstPage) {
        pdf.addPage(layout.pdfFormat, layout.pdfOrientation);
      }
      isFirstPage = false;
      const pw = pdf.internal.pageSize.getWidth();
      const ph = pdf.internal.pageSize.getHeight();
      const canvas = await renderPageToCanvas(note, page, map);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
      pdf.addImage(dataUrl, 'JPEG', 0, 0, pw, ph, undefined, 'FAST');
    }
  }

  if (notes.length === 1 && firstNote) {
    const title = firstNote.title?.trim() || 'Note';
    return { pdf, filename: `${safeName(firstNote.title)}.pdf`, title };
  }
  const title = `${notes.length} Selected Notes`;
  return {
    pdf,
    filename: `note-and-stylus-selected-${notes.length}.pdf`,
    title,
  };
}

async function deliverPdfFile(
  pdf: jsPDF,
  title: string,
  filename: string,
  intent: 'export' | 'share',
): Promise<PdfDeliveryOutcome> {
  if (Capacitor.isNativePlatform()) {
    const base64 = extractBase64Payload(pdf.output('datauristring'));
    await Filesystem.writeFile({
      path: filename,
      data: base64,
      directory: Directory.Cache,
      recursive: true,
    });
    const { uri } = await Filesystem.getUri({
      directory: Directory.Cache,
      path: filename,
    });

    try {
      await Share.share({
        title,
        text: `${title} (PDF)`,
        files: [uri],
        dialogTitle: intent === 'share' ? 'Share PDF' : 'Save or share PDF',
      });
      return 'shared';
    } catch (err) {
      if (isCanceledError(err)) {
        return 'canceled';
      }
      await Filesystem.writeFile({
        path: `SilverNote/${filename}`,
        data: base64,
        directory: Directory.Documents,
        recursive: true,
      });
      return 'saved-documents';
    }
  }

  // Web / browser flow
  const pdfBlob = pdf.output('blob');
  if (intent === 'share' && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const file = new File([pdfBlob], filename, { type: 'application/pdf' });
    const canShareFiles =
      typeof navigator.canShare === 'function' ? navigator.canShare({ files: [file] }) : false;
    if (canShareFiles) {
      try {
        await navigator.share({ title, text: `${title} (PDF)`, files: [file] });
        return 'shared';
      } catch (err) {
        if (isCanceledError(err) || (err instanceof DOMException && err.name === 'AbortError')) {
          return 'canceled';
        }
      }
    }
  }

  downloadBlob(pdfBlob, filename);
  return 'downloaded';
}

export async function exportNoteAsPdf(note: NoteItem): Promise<PdfDeliveryOutcome> {
  const { pdf, filename, title } = await buildNotesPdf([note]);
  return deliverPdfFile(pdf, title, filename, 'export');
}

export async function shareNoteAsPdf(note: NoteItem): Promise<PdfDeliveryOutcome> {
  const { pdf, filename, title } = await buildNotesPdf([note]);
  return deliverPdfFile(pdf, title, filename, 'share');
}

export async function exportNotesAsPdf(notes: NoteItem[]): Promise<PdfDeliveryOutcome> {
  const { pdf, filename, title } = await buildNotesPdf(notes);
  return deliverPdfFile(pdf, title, filename, 'export');
}

export async function shareNotesAsPdf(notes: NoteItem[]): Promise<PdfDeliveryOutcome> {
  const { pdf, filename, title } = await buildNotesPdf(notes);
  return deliverPdfFile(pdf, title, filename, 'share');
}

/**
 * Generates a standalone printable HTML string honoring semantic theme variables,
 * repeating table headers (`thead`), and `break-inside: avoid` for clean
 * paged printing/export even when a note is viewed in pageless mode.
 */
export function buildPrintableNoteHtml(note: NoteItem): string {
  const styleCfg = getResolvedStyleConfig(note);
  const vars = Object.entries(styleConfigToCssVars(styleCfg))
    .map(([k, v]) => `${k}:${v}`)
    .join(';');
  const pagesHtml = note.pages
    .map(
      (page, idx) => `<section class="sn-page" style="break-after:${idx < note.pages.length - 1 ? 'page' : 'auto'};padding:24px;">
        <div>${page.html || ''}</div>
        ${(page.blocks ?? []).map(blockToPrintableHtml).join('\n')}
      </section>`,
    )
    .join('\n');

  const safeTitle = note.title
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${safeTitle}</title>
<style>
  :root { ${vars}; }
  body { margin: 0; font-family: var(--note-body-font); background: var(--note-page-bg); color: var(--note-text); }
  h1 { color: var(--note-heading-color); font-size: var(--note-h1-size); }
  h2 { color: var(--note-heading-color); font-size: var(--note-h2-size); }
  h3 { color: var(--note-heading-color); font-size: var(--note-h3-size); }
  thead { display: table-header-group; }
  tr, .sn-block { break-inside: avoid; page-break-inside: avoid; }
  @media print {
    body { background: #fff; color: #111; }
    .sn-page { padding: 12mm !important; }
  }
</style>
</head>
<body>
  <header style="padding:24px 24px 0;"><h1 style="margin:0;">${safeTitle}</h1></header>
  ${pagesHtml}
</body>
</html>`;
}
