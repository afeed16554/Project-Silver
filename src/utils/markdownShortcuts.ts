/**
 * Real-time Markdown prefix rules, inline formatting wrappers, keyboard
 * shortcut mapping, and live heading extraction helpers.
 * All pure functions are decoupled from the DOM for unit testing.
 */

export type MarkdownBlockAction =
  | 'h1'
  | 'h2'
  | 'h3'
  | 'bullet_list'
  | 'numbered_list'
  | 'checklist'
  | 'blockquote'
  | 'divider';

export type MarkdownInlineTag = 'strong' | 'em' | 's' | 'code';

export interface InlineMatchResult {
  tag: MarkdownInlineTag;
  innerText: string;
  startIndex: number;
  endIndex: number;
}

export type EditorShortcutCommand =
  | { type: 'format'; command: 'bold' | 'italic' | 'underline' }
  | { type: 'link' }
  | { type: 'block'; tag: 'h1' | 'h2' | 'h3' | 'p' };

export interface HeadingOutlineItem {
  id: string;
  level: 1 | 2 | 3;
  text: string;
  pageId: string;
  pageIndex: number;
  headingIndex: number;
}

const BLOCK_PREFIX_RULES: Array<{ pattern: RegExp; action: MarkdownBlockAction }> = [
  { pattern: /^###$/, action: 'h3' },
  { pattern: /^##$/, action: 'h2' },
  { pattern: /^#$/, action: 'h1' },
  { pattern: /^[-*]$/, action: 'bullet_list' },
  { pattern: /^1\.$/, action: 'numbered_list' },
  { pattern: /^\[\s?\]$/, action: 'checklist' },
  { pattern: /^>$/, action: 'blockquote' },
];

/**
 * Matches a block-level prefix typed immediately before pressing Space.
 * `rawBeforeCaret` should be the text in the current block before the caret.
 */
export function matchMarkdownBlockPrefix(rawBeforeCaret: string): MarkdownBlockAction | null {
  const normalized = rawBeforeCaret.replace(/\u00a0/g, ' ').trimStart();
  for (const rule of BLOCK_PREFIX_RULES) {
    if (rule.pattern.test(normalized)) {
      return rule.action;
    }
  }
  return null;
}

/**
 * Matches horizontal divider triggers (`---` typed on an otherwise empty block).
 */
export function isMarkdownDividerTrigger(rawLineText: string): boolean {
  return rawLineText.replace(/\u00a0/g, ' ').trim() === '---';
}

/**
 * Matches the slash-command block menu trigger (`/` at start of a line or after whitespace).
 */
export function isSlashMenuTrigger(rawBeforeCaret: string): boolean {
  const normalized = rawBeforeCaret.replace(/\u00a0/g, ' ');
  return normalized === '/' || /\s\/$/.test(normalized);
}

/**
 * Matches an inline markdown wrapper ending right at the caret inside a text node.
 * Supports `**bold**`, `*italic*`, `~~strike~~`, and `` `code` ``.
 */
export function matchInlineMarkdownWrapper(textBeforeCaret: string): InlineMatchResult | null {
  const rules: Array<{ regex: RegExp; tag: MarkdownInlineTag }> = [
    { regex: /\*\*([^*\n]+?)\*\*$/, tag: 'strong' },
    { regex: /~~([^~\n]+?)~~$/, tag: 's' },
    { regex: /`([^`\n]+?)`$/, tag: 'code' },
    { regex: /(^|[^*])\*([^*\n]+?)\*$/, tag: 'em' },
  ];

  for (const { regex, tag } of rules) {
    const match = regex.exec(textBeforeCaret);
    if (!match) continue;
    if (tag === 'em') {
      const leadChar = match[1] ?? '';
      const inner = match[2] ?? '';
      if (!inner) continue;
      const startIndex = match.index + leadChar.length;
      const endIndex = textBeforeCaret.length;
      return { tag, innerText: inner, startIndex, endIndex };
    }
    const inner = match[1] ?? '';
    if (!inner) continue;
    return {
      tag,
      innerText: inner,
      startIndex: match.index,
      endIndex: textBeforeCaret.length,
    };
  }
  return null;
}

/**
 * Maps a keyboard event shape to an editor shortcut command.
 * Safely skips IME composing events so Bangla / CJK / Unicode input is untouched.
 */
export function resolveEditorKeyboardShortcut(ev: {
  key: string;
  code?: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey?: boolean;
  isComposing?: boolean;
}): EditorShortcutCommand | null {
  if (ev.isComposing || ev.altKey) return null;
  const mod = ev.ctrlKey || ev.metaKey;
  if (!mod) return null;

  const key = ev.key.toLowerCase();
  if (!ev.shiftKey) {
    if (key === 'b') return { type: 'format', command: 'bold' };
    if (key === 'i') return { type: 'format', command: 'italic' };
    if (key === 'u') return { type: 'format', command: 'underline' };
    if (key === 'k') return { type: 'link' };
    return null;
  }

  // Ctrl/Cmd + Shift + 1/2/3/0 (also check event.code for non-US keyboard layouts)
  const digit = ev.code?.startsWith('Digit') ? ev.code.slice(5) : key;
  if (digit === '1') return { type: 'block', tag: 'h1' };
  if (digit === '2') return { type: 'block', tag: 'h2' };
  if (digit === '3') return { type: 'block', tag: 'h3' };
  if (digit === '0') return { type: 'block', tag: 'p' };
  return null;
}

function decodeBasicEntities(str: string): string {
  return str
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

/**
 * Pure regex-safe HTML heading extractor that works in both browser and Node tests.
 */
export function extractOutlineFromPages(
  pages: Array<{ id: string; html: string }>,
): HeadingOutlineItem[] {
  const items: HeadingOutlineItem[] = [];
  const headingRegex = /<h([123])(?:\s[^>]*)?>([\s\S]*?)<\/h\1>/gi;

  pages.forEach((page, pageIndex) => {
    if (!page.html) return;
    let headingIndex = 0;
    headingRegex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = headingRegex.exec(page.html)) !== null) {
      const level = Number(match[1]) as 1 | 2 | 3;
      const plain = decodeBasicEntities(match[2].replace(/<[^>]+>/g, ' '))
        .replace(/\s+/g, ' ')
        .trim();
      if (!plain) {
        headingIndex += 1;
        continue;
      }
      items.push({
        id: `${page.id}-h-${headingIndex}`,
        level,
        text: plain,
        pageId: page.id,
        pageIndex,
        headingIndex,
      });
      headingIndex += 1;
    }
  });

  return items;
}

function getCurrentBlockElement(sheet: HTMLElement, node: Node): HTMLElement | null {
  let curr: Node | null = node;
  while (curr && curr !== sheet) {
    if (
      curr instanceof HTMLElement &&
      /^(DIV|P|H1|H2|H3|LI|BLOCKQUOTE)$/.test(curr.tagName)
    ) {
      return curr;
    }
    curr = curr.parentNode;
  }
  return null;
}

function getTextBeforeCaretInBlock(block: HTMLElement | null, sheet: HTMLElement, range: Range): string {
  const container = block ?? sheet;
  try {
    const probe = document.createRange();
    probe.selectNodeContents(container);
    probe.setEnd(range.startContainer, range.startOffset);
    return probe.toString();
  } catch {
    return '';
  }
}

function clearLeadingPrefix(block: HTMLElement | null, sheet: HTMLElement, range: Range): void {
  const container = block ?? sheet;
  try {
    const del = document.createRange();
    del.selectNodeContents(container);
    del.setEnd(range.startContainer, range.startOffset);
    del.deleteContents();
  } catch {
    // ignore DOM range edge cases
  }
}

function placeCaretAtStart(el: HTMLElement): void {
  const sel = window.getSelection();
  if (!sel) return;
  const r = document.createRange();
  r.selectNodeContents(el);
  r.collapse(true);
  sel.removeAllRanges();
  sel.addRange(r);
}

/**
 * Applies a block-level Markdown shortcut if the caret immediately follows a
 * recognized trigger on Space keypress. Returns `{ action }` when consumed.
 */
export function tryApplyMarkdownSpaceShortcut(
  sheet: HTMLElement,
): MarkdownBlockAction | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || !sel.isCollapsed) return null;
  const range = sel.getRangeAt(0);
  if (!sheet.contains(range.startContainer)) return null;

  const block = getCurrentBlockElement(sheet, range.startContainer);
  const before = getTextBeforeCaretInBlock(block, sheet, range);
  const action = matchMarkdownBlockPrefix(before);
  if (!action) return null;

  clearLeadingPrefix(block, sheet, range);

  switch (action) {
    case 'h1':
      document.execCommand('formatBlock', false, '<h1>');
      break;
    case 'h2':
      document.execCommand('formatBlock', false, '<h2>');
      break;
    case 'h3':
      document.execCommand('formatBlock', false, '<h3>');
      break;
    case 'blockquote':
      document.execCommand('formatBlock', false, '<blockquote>');
      break;
    case 'bullet_list':
      document.execCommand('insertUnorderedList', false);
      break;
    case 'numbered_list':
      document.execCommand('insertOrderedList', false);
      break;
    case 'checklist': {
      const ul = document.createElement('ul');
      const li = document.createElement('li');
      li.setAttribute('data-checked', 'false');
      li.innerHTML = '<br/>';
      ul.appendChild(li);
      if (block && block.parentNode && block !== sheet && !block.textContent?.trim()) {
        block.replaceWith(ul);
      } else {
        range.insertNode(ul);
      }
      placeCaretAtStart(li);
      break;
    }
    default:
      break;
  }

  return action;
}

/**
 * Checks and converts `---` on the current line into a clean `<hr>` divider.
 */
export function tryApplyMarkdownDivider(sheet: HTMLElement): boolean {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || !sel.isCollapsed) return false;
  const range = sel.getRangeAt(0);
  if (!sheet.contains(range.startContainer)) return false;

  const block = getCurrentBlockElement(sheet, range.startContainer);
  const text = (block ? block.textContent : range.startContainer.textContent) ?? '';
  if (!isMarkdownDividerTrigger(text)) return false;

  const hr = document.createElement('hr');
  const nextP = document.createElement('p');
  nextP.innerHTML = '<br/>';

  if (block && block !== sheet && block.parentNode) {
    block.replaceWith(hr, nextP);
  } else {
    range.deleteContents();
    range.insertNode(nextP);
    range.insertNode(hr);
  }
  placeCaretAtStart(nextP);
  return true;
}

/**
 * Converts trailing inline markdown wrappers (`**bold**`, `*italic*`, `~~strike~~`, `` `code` ``)
 * inside the active text node while keeping the caret immediately after the formatted node.
 */
export function tryApplyInlineMarkdownShortcut(sheet: HTMLElement): MarkdownInlineTag | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || !sel.isCollapsed) return null;
  const range = sel.getRangeAt(0);
  if (range.startContainer.nodeType !== Node.TEXT_NODE) return null;
  const textNode = range.startContainer as Text;
  if (!sheet.contains(textNode)) return null;

  const rawText = textNode.data;
  const before = rawText.slice(0, range.startOffset);
  const match = matchInlineMarkdownWrapper(before);
  if (!match) return null;

  const prefix = rawText.slice(0, match.startIndex);
  const suffix = rawText.slice(match.endIndex);

  const el = document.createElement(match.tag);
  if (match.tag === 'code') {
    el.className = 'rounded px-1.5 py-0.5 bg-white/10 font-mono text-[0.92em]';
  }
  el.textContent = match.innerText;

  const trailing = document.createTextNode(suffix || '\u200B');
  const parent = textNode.parentNode;
  if (!parent) return null;

  if (prefix) {
    textNode.data = prefix;
    parent.insertBefore(el, textNode.nextSibling);
    parent.insertBefore(trailing, el.nextSibling);
  } else {
    parent.insertBefore(el, textNode);
    parent.insertBefore(trailing, textNode);
    parent.removeChild(textNode);
  }

  const nextRange = document.createRange();
  nextRange.setStart(trailing, suffix ? 0 : 1);
  nextRange.collapse(true);
  sel.removeAllRanges();
  sel.addRange(nextRange);

  return match.tag;
}

/**
 * Returns true if the current caret is at a `/` slash-menu position.
 */
export function detectSlashMenuAtCaret(sheet: HTMLElement): boolean {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || !sel.isCollapsed) return false;
  const range = sel.getRangeAt(0);
  if (!sheet.contains(range.startContainer)) return false;
  const block = getCurrentBlockElement(sheet, range.startContainer);
  const before = getTextBeforeCaretInBlock(block, sheet, range);
  return isSlashMenuTrigger(before);
}
