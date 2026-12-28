import type { NoteItem, NotePage } from '../../types';

function sanitizeEditorHtml(raw: string): string {
  return (raw || '')
    .replace(/<(script|style|iframe|object|embed|noscript)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|style|iframe|object|embed|link|meta)[^>]*\/?>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s+(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '');
}

function formatTimeNow(): string {
  const d = new Date();
  let h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  const ampm = h >= 12 ? 'pm' : 'am';
  h = h % 12 || 12;
  return `${h}:${m} ${ampm}`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function inlineMarkdownToHtml(line: string): string {
  let out = escapeHtml(line);
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  out = out.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>',
  );
  return out;
}

export function markdownToEditorHtml(markdown: string): { title?: string; html: string } {
  const lines = markdown.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const htmlParts: string[] = [];
  let inferredTitle: string | undefined;
  let inUl = false;
  let inOl = false;

  const closeLists = () => {
    if (inUl) {
      htmlParts.push('</ul>');
      inUl = false;
    }
    if (inOl) {
      htmlParts.push('</ol>');
      inOl = false;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    const trimmed = line.trim();
    if (!trimmed) {
      closeLists();
      continue;
    }
    if (trimmed.startsWith('### ')) {
      closeLists();
      htmlParts.push(`<h3>${inlineMarkdownToHtml(trimmed.slice(4))}</h3>`);
      continue;
    }
    if (trimmed.startsWith('## ')) {
      closeLists();
      htmlParts.push(`<h2>${inlineMarkdownToHtml(trimmed.slice(3))}</h2>`);
      continue;
    }
    if (trimmed.startsWith('# ')) {
      closeLists();
      const heading = trimmed.slice(2).trim();
      if (!inferredTitle) inferredTitle = heading;
      htmlParts.push(`<h1>${inlineMarkdownToHtml(heading)}</h1>`);
      continue;
    }
    const checkMatch = trimmed.match(/^-\s*\[([ xX])\]\s+(.*)$/);
    if (checkMatch) {
      if (inOl) {
        htmlParts.push('</ol>');
        inOl = false;
      }
      if (!inUl) {
        htmlParts.push('<ul>');
        inUl = true;
      }
      const checked = checkMatch[1].toLowerCase() === 'x' ? 'true' : 'false';
      htmlParts.push(`<li data-checked="${checked}">${inlineMarkdownToHtml(checkMatch[2])}</li>`);
      continue;
    }
    const ulMatch = trimmed.match(/^[-*]\s+(.*)$/);
    if (ulMatch) {
      if (inOl) {
        htmlParts.push('</ol>');
        inOl = false;
      }
      if (!inUl) {
        htmlParts.push('<ul>');
        inUl = true;
      }
      htmlParts.push(`<li>${inlineMarkdownToHtml(ulMatch[1])}</li>`);
      continue;
    }
    const olMatch = trimmed.match(/^\d+\.\s+(.*)$/);
    if (olMatch) {
      if (inUl) {
        htmlParts.push('</ul>');
        inUl = false;
      }
      if (!inOl) {
        htmlParts.push('<ol>');
        inOl = true;
      }
      htmlParts.push(`<li>${inlineMarkdownToHtml(olMatch[1])}</li>`);
      continue;
    }

    closeLists();
    htmlParts.push(`<p>${inlineMarkdownToHtml(trimmed)}</p>`);
  }

  closeLists();
  return {
    title: inferredTitle,
    html: htmlParts.join(''),
  };
}

function buildFreshNote(opts: {
  title: string;
  pages: NotePage[];
  excerpt: string;
  hasStrokes?: boolean;
}): NoteItem {
  const id = `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const now = Date.now();
  return {
    id,
    type: 'notes',
    group: 'today',
    preview: opts.hasStrokes ? 'sketch' : 'doc',
    title: opts.title.trim() || 'Imported Note',
    mode: opts.hasStrokes ? 'Typing + Stylus' : 'Typing',
    updated: formatTimeNow(),
    updatedAt: now,
    excerpt: opts.excerpt.slice(0, 105),
    tags: ['imported'],
    favorite: false,
    locked: false,
    pageTemplate: 'blank',
    scrollDirection: 'vertical',
    pageBackground: 'transparent',
    pageSize: 'auto',
    pageOrientation: 'vertical',
    adjustDarkMode: false,
    defaultEditorMode: opts.hasStrokes ? 'stylus' : 'typing',
    fingerDrawing: false,
    mathsSolver: false,
    cover: {
      enabled: false,
      category: 'text',
      palette: 'cobalt',
      style: 'summary',
      sticker: 'none',
    },
    activePageIndex: 0,
    pages: opts.pages.map((p, idx) => ({
      ...p,
      id: `${id}-p${idx + 1}`,
      label: p.label || `Page ${idx + 1}`,
    })),
  };
}

function normalizeImportedJsonNote(raw: Record<string, unknown>, fallbackTitle: string): NoteItem {
  const id = `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const rawPages = Array.isArray(raw.pages) ? raw.pages : [];
  const pages: NotePage[] =
    rawPages.length > 0
      ? rawPages.map((p, idx) => {
          const obj = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>;
          return {
            id: `${id}-p${idx + 1}`,
            label: typeof obj.label === 'string' && obj.label ? obj.label : `Page ${idx + 1}`,
            bookmarked: Boolean(obj.bookmarked),
            html: typeof obj.html === 'string' ? sanitizeEditorHtml(obj.html) : '',
            strokes: Array.isArray(obj.strokes) ? (obj.strokes as NotePage['strokes']) : [],
            attachments: [],
            stickyNotes: Array.isArray(obj.stickyNotes)
              ? (obj.stickyNotes as NotePage['stickyNotes'])
              : [],
            textBoxes: Array.isArray(obj.textBoxes)
              ? (obj.textBoxes as NotePage['textBoxes'])
              : [],
            equations: Array.isArray(obj.equations)
              ? (obj.equations as NotePage['equations'])
              : [],
          };
        })
      : [
          {
            id: `${id}-p1`,
            label: 'Page 1',
            bookmarked: false,
            html:
              typeof raw.body === 'string'
                ? `<p>${escapeHtml(raw.body)}</p>`
                : typeof raw.content === 'string'
                  ? `<p>${escapeHtml(raw.content)}</p>`
                  : typeof raw.text === 'string'
                    ? `<p>${escapeHtml(raw.text)}</p>`
                    : '',
            strokes: [],
            attachments: [],
            stickyNotes: [],
            textBoxes: [],
          },
        ];

  const hasStrokes = pages.some((p) => p.strokes.length > 0);
  const firstText = (pages[0]?.html ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

  return buildFreshNote({
    title:
      typeof raw.title === 'string' && raw.title.trim()
        ? raw.title.trim()
        : fallbackTitle,
    pages,
    excerpt:
      typeof raw.excerpt === 'string' && raw.excerpt.trim()
        ? raw.excerpt.trim()
        : firstText,
    hasStrokes,
  });
}

function stripTitleFromFilename(name: string): string {
  return name.replace(/\.(json|md|markdown|txt|html|htm)$/i, '').trim() || 'Imported Note';
}

export function parseImportedNoteFiles(
  files: { name: string; content: string }[],
): NoteItem[] {
  const imported: NoteItem[] = [];

  for (const file of files) {
    const baseTitle = stripTitleFromFilename(file.name);
    const lower = file.name.toLowerCase();
    const raw = file.content ?? '';

    if (lower.endsWith('.json')) {
      try {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          for (const entry of parsed) {
            if (entry && typeof entry === 'object') {
              imported.push(
                normalizeImportedJsonNote(entry as Record<string, unknown>, baseTitle),
              );
            }
          }
          continue;
        }
        if (parsed && typeof parsed === 'object') {
          const obj = parsed as Record<string, unknown>;
          if (Array.isArray(obj.notes)) {
            for (const entry of obj.notes) {
              if (entry && typeof entry === 'object') {
                imported.push(
                  normalizeImportedJsonNote(entry as Record<string, unknown>, baseTitle),
                );
              }
            }
            continue;
          }
          imported.push(normalizeImportedJsonNote(obj, baseTitle));
          continue;
        }
      } catch {
        // Fall through to plain text import if malformed JSON
      }
    }

    if (lower.endsWith('.html') || lower.endsWith('.htm')) {
      const titleMatch = raw.match(/<title[^>]*>([^<]+)<\/title>/i);
      const bodyMatch = raw.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
      const rawHtml = bodyMatch ? bodyMatch[1] : raw;
      const cleanHtml = sanitizeEditorHtml(rawHtml);
      const excerpt = cleanHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      imported.push(
        buildFreshNote({
          title: titleMatch?.[1]?.trim() || baseTitle,
          excerpt,
          pages: [
            {
              id: 'p1',
              label: 'Page 1',
              bookmarked: false,
              html: cleanHtml,
              strokes: [],
              attachments: [],
              stickyNotes: [],
              textBoxes: [],
            },
          ],
        }),
      );
      continue;
    }

    if (lower.endsWith('.md') || lower.endsWith('.markdown')) {
      const md = markdownToEditorHtml(raw);
      const excerpt = md.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      imported.push(
        buildFreshNote({
          title: md.title || baseTitle,
          excerpt,
          pages: [
            {
              id: 'p1',
              label: 'Page 1',
              bookmarked: false,
              html: md.html,
              strokes: [],
              attachments: [],
              stickyNotes: [],
              textBoxes: [],
            },
          ],
        }),
      );
      continue;
    }

    // Plain text fallback (.txt / generic)
    const paragraphs = raw
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split(/\n{2,}/)
      .map((block) => block.trim())
      .filter(Boolean)
      .map((block) => `<p>${escapeHtml(block).replace(/\n/g, '<br>')}</p>`);
    const html = paragraphs.join('');
    const excerpt = raw.replace(/\s+/g, ' ').trim();
    imported.push(
      buildFreshNote({
        title: baseTitle,
        excerpt,
        pages: [
          {
            id: 'p1',
            label: 'Page 1',
            bookmarked: false,
            html,
            strokes: [],
            attachments: [],
            stickyNotes: [],
            textBoxes: [],
          },
        ],
      }),
    );
  }

  return imported;
}
