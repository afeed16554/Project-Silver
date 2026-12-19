import { jsPDF } from 'jspdf';
import { PAGE_BACKGROUND_STYLES } from '../../data/seed';
import { getAllAttachmentsForNote } from '../../db/database';
import { renderSingleStroke } from '../stylus/StrokeRenderer';
import type { NoteItem, NotePage, PageBackgroundId, PageTemplate, StoredAttachmentRecord } from '../../types';

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function safeName(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'note';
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
    if (p.stickyNotes.length > 0) {
      sections.push('', '### Sticky Notes');
      p.stickyNotes.forEach((s) => sections.push(`- ${s.text}`));
    }
    if (p.textBoxes.length > 0) {
      sections.push('', '### Text Boxes');
      p.textBoxes.forEach((tb) => sections.push(`- ${tb.text}`));
    }
    if (p.strokes.length > 0) {
      sections.push('', `> _(${p.strokes.length} stylus ink stroke(s) — export as PNG or PDF to preserve ink.)_`);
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

export async function renderPageToCanvas(
  note: NoteItem,
  page: NotePage,
  attachmentsMap: Map<string, StoredAttachmentRecord>,
): Promise<HTMLCanvasElement> {
  const width = 960;
  const height = 1280;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const bgId: PageBackgroundId = page.background ?? note.pageBackground;
  const bgMeta = PAGE_BACKGROUND_STYLES[bgId] ?? PAGE_BACKGROUND_STYLES.transparent;
  ctx.fillStyle = bgMeta.bgHex;
  ctx.fillRect(0, 0, width, height);

  drawTemplateOnCanvas(ctx, width, height, page.template ?? note.pageTemplate, bgMeta.isLight);

  // Render text blocks
  const tmp = document.createElement('div');
  tmp.innerHTML = page.html;
  let y = 72;
  const padX = 56;
  const maxW = width - padX * 2;
  ctx.fillStyle = bgMeta.textHex;

  const blocks = tmp.querySelectorAll('h1, h2, h3, p, li, blockquote');
  if (blocks.length === 0) {
    ctx.font = '400 18px Geist, sans-serif';
    wrapText(ctx, tmp.innerText || '', maxW).forEach((ln) => {
      ctx.fillText(ln, padX, y);
      y += 28;
    });
  } else {
    blocks.forEach((el) => {
      const tag = el.tagName.toLowerCase();
      const text = (el.textContent ?? '').trim();
      if (!text) return;
      if (tag === 'h1') {
        ctx.font = '700 32px Mulish, sans-serif';
        wrapText(ctx, text, maxW).forEach((ln) => {
          ctx.fillText(ln, padX, y);
          y += 42;
        });
        y += 8;
      } else if (tag === 'h2') {
        ctx.font = '600 24px Mulish, sans-serif';
        wrapText(ctx, text, maxW).forEach((ln) => {
          ctx.fillText(ln, padX, y);
          y += 32;
        });
        y += 6;
      } else if (tag === 'h3') {
        ctx.font = '600 20px Mulish, sans-serif';
        wrapText(ctx, text, maxW).forEach((ln) => {
          ctx.fillText(ln, padX, y);
          y += 28;
        });
        y += 4;
      } else if (tag === 'li') {
        ctx.font = '400 17px Geist, sans-serif';
        const checked = el.getAttribute('data-checked');
        const prefix = checked === 'true' ? '☑ ' : checked === 'false' ? '☐ ' : '• ';
        wrapText(ctx, prefix + text, maxW - 18).forEach((ln) => {
          ctx.fillText(ln, padX + 12, y);
          y += 26;
        });
      } else {
        ctx.font = '400 18px Geist, sans-serif';
        wrapText(ctx, text, maxW).forEach((ln) => {
          ctx.fillText(ln, padX, y);
          y += 28;
        });
        y += 10;
      }
    });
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
    const iy = ref.y ?? Math.min(height - targetH - 40, y + 16);
    ctx.drawImage(img, ix, iy, targetW, targetH);
    y = Math.max(y, iy + targetH + 20);
  }

  // Render sticky notes
  for (const st of page.stickyNotes) {
    ctx.save();
    ctx.fillStyle = st.color || '#F7E28C';
    ctx.fillRect(st.x, st.y, 190, 120);
    ctx.fillStyle = '#1C1B1B';
    ctx.font = '500 14px Geist, sans-serif';
    let sy = st.y + 24;
    wrapText(ctx, st.text, 166).slice(0, 5).forEach((ln) => {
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

  // Render stylus ink strokes
  for (const s of page.strokes) {
    renderSingleStroke(ctx, s);
  }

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

export async function exportNoteAsPdf(note: NoteItem): Promise<void> {
  const recs = await getAllAttachmentsForNote(note.id);
  const map = new Map(recs.map((r) => [r.id, r]));
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pw = pdf.internal.pageSize.getWidth();
  const ph = pdf.internal.pageSize.getHeight();

  for (let i = 0; i < note.pages.length; i++) {
    if (i > 0) pdf.addPage();
    const canvas = await renderPageToCanvas(note, note.pages[i], map);
    const dataUrl = canvas.toDataURL('image/png', 0.92);
    pdf.addImage(dataUrl, 'PNG', 0, 0, pw, ph);
  }

  pdf.save(`${safeName(note.title)}.pdf`);
}
