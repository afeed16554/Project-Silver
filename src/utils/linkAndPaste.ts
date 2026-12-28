import { sanitizeHrefUrl } from './noteSecurity';
import type { HandwritingLanguageId, ToolbarItemConfig } from '../types';

export interface HandwritingLanguageOption {
  id: HandwritingLanguageId;
  label: string;
  region: string;
  nativeName: string;
}

export const HANDWRITING_LANGUAGES: HandwritingLanguageOption[] = [
  { id: 'en-US', label: 'English (US)', region: 'United States', nativeName: 'English' },
  { id: 'bn-BD', label: 'Bangla (Bangladesh)', region: 'Bangladesh', nativeName: 'বাংলা' },
  { id: 'bn-IN', label: 'Bangla (India)', region: 'India', nativeName: 'বাংলা (ভারত)' },
  { id: 'hi-IN', label: 'Hindi (India)', region: 'India', nativeName: 'हिन्दी' },
  { id: 'es-ES', label: 'Spanish (Spain)', region: 'Spain', nativeName: 'Español' },
  { id: 'fr-FR', label: 'French (France)', region: 'France', nativeName: 'Français' },
  { id: 'de-DE', label: 'German (Germany)', region: 'Germany', nativeName: 'Deutsch' },
  { id: 'ar-SA', label: 'Arabic (Saudi Arabia)', region: 'Saudi Arabia', nativeName: 'العربية' },
  { id: 'ja-JP', label: 'Japanese (Japan)', region: 'Japan', nativeName: '日本語' },
  { id: 'ko-KR', label: 'Korean (Korea)', region: 'South Korea', nativeName: '한국어' },
  { id: 'zh-CN', label: 'Chinese (Simplified)', region: 'China', nativeName: '简体中文' },
];

export function getHandwritingLanguageLabel(id: HandwritingLanguageId): string {
  return HANDWRITING_LANGUAGES.find((l) => l.id === id)?.label ?? 'English (US)';
}

export function isToolbarItemVisible(
  items: ToolbarItemConfig[] | undefined,
  id: string,
): boolean {
  if (!items || items.length === 0) return true;
  const found = items.find((it) => it.id === id);
  return found ? found.enabled : true;
}

export function getToolbarItemOrderIndex(
  items: ToolbarItemConfig[] | undefined,
  id: string,
): number {
  if (!items || items.length === 0) return 0;
  const idx = items.findIndex((it) => it.id === id);
  return idx === -1 ? items.length + 1 : idx;
}

export function moveToolbarItem(
  items: ToolbarItemConfig[],
  index: number,
  direction: 'up' | 'down',
): ToolbarItemConfig[] {
  const target = direction === 'up' ? index - 1 : index + 1;
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) {
    return items;
  }
  const next = items.map((x) => ({ ...x }));
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved);
  return next;
}

export function normalizePastePlainText(rawText: string): string {
  return rawText.replace(/\0/g, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}

const LINK_SCAN_RE =
  /(https?:\/\/[^\s<>"'`]+|www\.[^\s<>"'`]+|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/gi;

function escapeAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function linkifyTextSegment(text: string): string {
  if (!text || (!text.includes('http') && !text.includes('www.') && !text.includes('@'))) {
    return text;
  }
  return text.replace(LINK_SCAN_RE, (match) => {
    let trailing = '';
    let core = match;
    while (core.length > 0 && /[.,;:!?)]$/.test(core)) {
      if (core.endsWith(')') && core.includes('(')) break;
      trailing = core.slice(-1) + trailing;
      core = core.slice(0, -1);
    }
    if (!core) return match;
    let rawHref = core;
    if (/^www\./i.test(core)) {
      rawHref = `https://${core}`;
    } else if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(core) && !/^https?:\/\//i.test(core)) {
      rawHref = `mailto:${core}`;
    }
    const safeHref = sanitizeHrefUrl(rawHref);
    if (!safeHref) return match;
    return `<a href="${escapeAttr(safeHref)}" target="_blank" rel="noopener noreferrer">${core}</a>${trailing}`;
  });
}

/**
 * Safely wraps bare URLs & emails in HTML text nodes into clickable <a> elements,
 * without mutating tags, attributes, or content already inside <a>, <code>, or <pre>.
 */
export function autoLinkifyHtml(html: string): string {
  if (!html) return html;
  const tokens = html.split(/(<[^>]+>)/g);
  let skipDepth = 0;
  const out: string[] = [];

  for (const token of tokens) {
    if (!token) continue;
    if (token.startsWith('<') && token.endsWith('>')) {
      const tagMatch = token.match(/^<\s*(\/?)\s*([a-zA-Z0-9-]+)/);
      if (tagMatch) {
        const isClosing = tagMatch[1] === '/';
        const tagName = tagMatch[2].toLowerCase();
        const selfClosing = /\/\s*>$/.test(token);
        if (tagName === 'a' || tagName === 'code' || tagName === 'pre' || tagName === 'script' || tagName === 'style') {
          if (isClosing) {
            skipDepth = Math.max(0, skipDepth - 1);
          } else if (!selfClosing) {
            skipDepth += 1;
          }
        }
      }
      out.push(token);
    } else if (skipDepth > 0) {
      out.push(token);
    } else {
      out.push(linkifyTextSegment(token));
    }
  }
  return out.join('');
}

export interface WebPreviewMeta {
  safeHref: string;
  host: string;
  protocol: string;
  pathSummary: string;
  titleGuess: string;
  kind: 'web' | 'email' | 'anchor';
}

export function parseWebPreviewMeta(href: string): WebPreviewMeta | null {
  const safeHref = sanitizeHrefUrl(href);
  if (!safeHref) return null;

  if (safeHref.startsWith('#')) {
    const label = safeHref.slice(1).replace(/[-_]+/g, ' ').trim() || 'In-note section';
    return {
      safeHref,
      host: 'Note Anchor',
      protocol: 'Section',
      pathSummary: safeHref,
      titleGuess: label,
      kind: 'anchor',
    };
  }

  if (safeHref.toLowerCase().startsWith('mailto:')) {
    const email = safeHref.slice(7).split('?')[0] ?? '';
    const host = email.split('@')[1] ?? 'Email';
    return {
      safeHref,
      host,
      protocol: 'mailto',
      pathSummary: email,
      titleGuess: email || 'Send email',
      kind: 'email',
    };
  }

  try {
    const url = new URL(safeHref);
    const host = url.hostname.replace(/^www\./i, '');
    const cleanSegments = url.pathname
      .split('/')
      .filter(Boolean)
      .map((s) => decodeURIComponent(s).replace(/[-_]+/g, ' '));
    const titleGuess =
      cleanSegments.length > 0
        ? cleanSegments[cleanSegments.length - 1]
        : host;
    const pathSummary =
      url.pathname && url.pathname !== '/'
        ? `${url.pathname}${url.search ? url.search.slice(0, 32) : ''}`
        : '/';
    return {
      safeHref,
      host,
      protocol: url.protocol.replace(':', '').toUpperCase(),
      pathSummary,
      titleGuess,
      kind: 'web',
    };
  } catch {
    return null;
  }
}
