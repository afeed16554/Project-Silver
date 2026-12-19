import type { Stroke } from '../types';

export interface PreviewBlock {
  kind: 'h1' | 'h2' | 'h3' | 'check-done' | 'check-todo' | 'bullet' | 'table' | 'p';
  text: string;
}

function decodeEntities(raw: string): string {
  return raw
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function stripTags(raw: string): string {
  return decodeEntities(raw.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Pure HTML-to-structured-preview extractor safe for both browser and Node tests.
 * Never injects raw HTML; emits structured mini-blocks for crisp document thumbnails.
 */
export function parseHtmlToPreviewBlocks(html: string, maxBlocks = 8): PreviewBlock[] {
  const trimmed = (html || '').trim();
  if (!trimmed) return [];

  const blocks: PreviewBlock[] = [];

  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(trimmed, 'text/html');
    const visit = (node: Element) => {
      if (blocks.length >= maxBlocks) return;
      const tag = node.tagName.toLowerCase();
      if (tag === 'table') {
        const rows = node.querySelectorAll('tr').length;
        const cols = node.querySelector('tr')?.querySelectorAll('th,td').length ?? 0;
        const firstCells = Array.from(node.querySelectorAll('th,td'))
          .slice(0, 3)
          .map((el) => (el.textContent || '').trim())
          .filter(Boolean)
          .join(' · ');
        blocks.push({
          kind: 'table',
          text: firstCells || `${rows}×${cols} table`,
        });
        return;
      }
      if (tag === 'ul' || tag === 'ol') {
        Array.from(node.children).forEach((child) => visit(child));
        return;
      }
      if (tag === 'li') {
        const checked = node.getAttribute('data-checked');
        const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
        if (!text) return;
        blocks.push({
          kind:
            checked === 'true'
              ? 'check-done'
              : checked === 'false'
                ? 'check-todo'
                : 'bullet',
          text,
        });
        return;
      }
      if (tag === 'h1' || tag === 'h2' || tag === 'h3') {
        const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
        if (text) blocks.push({ kind: tag, text });
        return;
      }
      if (tag === 'p' || tag === 'div' || tag === 'blockquote') {
        // Recurse if container has semantic block children
        const hasBlockChildren = Array.from(node.children).some((c) =>
          ['h1', 'h2', 'h3', 'p', 'div', 'ul', 'ol', 'table', 'li'].includes(c.tagName.toLowerCase()),
        );
        if (hasBlockChildren) {
          Array.from(node.children).forEach((c) => visit(c));
          return;
        }
        const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
        if (text) blocks.push({ kind: 'p', text });
      }
    };

    Array.from(doc.body.children).forEach((el) => visit(el));
    if (blocks.length === 0) {
      const fallback = (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
      if (fallback) blocks.push({ kind: 'p', text: fallback });
    }
    return blocks.slice(0, maxBlocks);
  }

  // Deterministic regex parser fallback for SSR / Node tests
  const tokenRe = /<(h1|h2|h3|li|p|div|table)([^>]*)>([\s\S]*?)<\/\1>/gi;
  let match: RegExpExecArray | null;
  while ((match = tokenRe.exec(trimmed)) !== null && blocks.length < maxBlocks) {
    const tag = match[1].toLowerCase();
    const attrs = match[2] || '';
    const inner = match[3] || '';
    if (tag === 'table') {
      const cellMatches = Array.from(inner.matchAll(/<(?:th|td)[^>]*>([\s\S]*?)<\/(?:th|td)>/gi))
        .slice(0, 3)
        .map((m) => stripTags(m[1]))
        .filter(Boolean);
      blocks.push({ kind: 'table', text: cellMatches.join(' · ') || 'Table' });
      continue;
    }
    const text = stripTags(inner);
    if (!text) continue;
    if (tag === 'li') {
      const checkedMatch = /data-checked=["']?(true|false)["']?/i.exec(attrs);
      blocks.push({
        kind: checkedMatch
          ? checkedMatch[1].toLowerCase() === 'true'
            ? 'check-done'
            : 'check-todo'
          : 'bullet',
        text,
      });
    } else if (tag === 'h1' || tag === 'h2' || tag === 'h3') {
      blocks.push({ kind: tag, text });
    } else {
      blocks.push({ kind: 'p', text });
    }
  }

  if (blocks.length === 0) {
    const plain = stripTags(trimmed);
    if (plain) blocks.push({ kind: 'p', text: plain });
  }
  return blocks.slice(0, maxBlocks);
}

/**
 * Computes a clean SVG viewBox enclosing all strokes on a page so previews never clip
 * wide horizontal sheets or dense sketches.
 */
export function computeStrokesViewBox(
  strokes: Stroke[],
  fallbackWidth = 800,
  fallbackHeight = 760,
): { viewBox: string; width: number; height: number } {
  let maxX = fallbackWidth;
  let maxY = fallbackHeight;
  for (const s of strokes) {
    for (const p of s.points) {
      if (p.x + 24 > maxX) maxX = p.x + 24;
      if (p.y + 24 > maxY) maxY = p.y + 24;
    }
  }
  const w = Math.ceil(maxX);
  const h = Math.ceil(maxY);
  return { viewBox: `0 0 ${w} ${h}`, width: w, height: h };
}
