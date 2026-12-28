/**
 * Strict allowlist SVG sanitizer that works in both browser and Node environments
 * without adding heavy external dependencies.
 * Strips `<script>`, `<foreignObject>`, `<style>`, inline `on*` handlers,
 * `javascript:`/`data:` URLs, and external `<image>` / `<use>` references.
 */

const ALLOWED_SVG_TAGS = new Set([
  'svg',
  'g',
  'path',
  'circle',
  'ellipse',
  'rect',
  'line',
  'polyline',
  'polygon',
  'text',
  'tspan',
  'defs',
  'lineargradient',
  'radialgradient',
  'stop',
  'marker',
  'clippath',
  'title',
  'desc',
]);

const FORBIDDEN_CONTAINER_TAGS = new Set([
  'script',
  'style',
  'foreignobject',
  'iframe',
  'object',
  'embed',
  'audio',
  'video',
  'canvas',
  'link',
  'meta',
]);

const ALLOWED_SVG_ATTRS = new Set([
  'xmlns',
  'viewbox',
  'width',
  'height',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'd',
  'points',
  'fill',
  'fill-opacity',
  'fill-rule',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stroke-opacity',
  'opacity',
  'transform',
  'font-size',
  'font-family',
  'font-weight',
  'text-anchor',
  'dominant-baseline',
  'letter-spacing',
  'id',
  'class',
  'offset',
  'stop-color',
  'stop-opacity',
  'gradientunits',
  'gradienttransform',
  'markerwidth',
  'markerheight',
  'refx',
  'refy',
  'orient',
  'marker-end',
  'marker-start',
  'clip-path',
  'preserveaspectratio',
  'role',
  'aria-label',
]);

function isSafeAttrValue(attrName: string, rawVal: string): boolean {
  const val = rawVal.trim();
  if (/^\s*javascript:/i.test(val) || /^\s*vbscript:/i.test(val) || /^\s*data:/i.test(val)) {
    return false;
  }
  if (/url\s*\(\s*['"]?\s*(?!#)/i.test(val)) {
    // Only allow internal fragment references like url(#grad1)
    return false;
  }
  if (attrName === 'href' || attrName === 'xlink:href') {
    return val.startsWith('#');
  }
  return true;
}

function escapeXmlAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function sanitizeSvgStringPure(raw: string): string {
  let out = raw.trim();
  if (!out) return '';

  // Remove HTML comments, XML prolog, DOCTYPE, and forbidden containers with content
  out = out.replace(/<!--[\s\S]*?-->/g, '');
  out = out.replace(/<\?[\s\S]*?\?>/g, '');
  out = out.replace(/<!DOCTYPE[\s\S]*?>/gi, '');
  for (const tag of FORBIDDEN_CONTAINER_TAGS) {
    const pairRe = new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}>`, 'gi');
    const selfRe = new RegExp(`<${tag}\\b[^>]*\\/?>`, 'gi');
    out = out.replace(pairRe, '').replace(selfRe, '');
  }

  // Must start with an <svg root tag
  const svgStart = out.search(/<svg\b/i);
  if (svgStart === -1) return '';
  const svgEnd = out.toLowerCase().lastIndexOf('</svg>');
  if (svgEnd === -1) return '';
  out = out.slice(svgStart, svgEnd + 6);

  // Filter tags and attributes token by token
  out = out.replace(/<(\/?)([a-zA-Z0-9:-]+)([^>]*)>/g, (_full, slash: string, rawTag: string, rawAttrs: string) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_SVG_TAGS.has(tag)) return '';
    if (slash) return `</${tag}>`;

    const selfClosing = /\/\s*$/.test(rawAttrs);
    const cleanedAttrSource = selfClosing ? rawAttrs.replace(/\/\s*$/, '') : rawAttrs;
    const attrPairs: string[] = [];
    const attrRegex = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
    let m: RegExpExecArray | null;
    while ((m = attrRegex.exec(cleanedAttrSource)) !== null) {
      const name = m[1].toLowerCase();
      if (name.startsWith('on')) continue;
      if (!ALLOWED_SVG_ATTRS.has(name)) continue;
      const val = m[2] ?? m[3] ?? m[4] ?? '';
      if (!isSafeAttrValue(name, val)) continue;
      const canonicalName =
        name === 'viewbox' ? 'viewBox' :
        name === 'gradientunits' ? 'gradientUnits' :
        name === 'gradienttransform' ? 'gradientTransform' :
        name === 'markerwidth' ? 'markerWidth' :
        name === 'markerheight' ? 'markerHeight' :
        name === 'refx' ? 'refX' :
        name === 'refy' ? 'refY' :
        name === 'preserveaspectratio' ? 'preserveAspectRatio' :
        name;
      attrPairs.push(`${canonicalName}="${escapeXmlAttr(val)}"`);
    }

    return `<${tag}${attrPairs.length ? ' ' + attrPairs.join(' ') : ''}${selfClosing ? ' />' : '>'}`;
  });

  return out;
}

/**
 * Sanitizes pasted raw SVG markup safely for inline rendering.
 * Uses DOMParser in the browser to eliminate parser-differential bypasses,
 * and falls back to strict allowlist tokenization in Node tests.
 */
export function sanitizeSvgMarkup(raw: string): string {
  const preCleaned = sanitizeSvgStringPure(raw);
  if (!preCleaned) return '';

  if (typeof DOMParser === 'undefined') {
    return preCleaned;
  }

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(preCleaned, 'image/svg+xml');
    if (doc.querySelector('parsererror')) return '';
    const root = doc.documentElement;
    if (!root || root.tagName.toLowerCase() !== 'svg') return '';

    const walk = (el: Element): void => {
      const children = Array.from(el.children);
      for (const child of children) {
        const tag = child.tagName.toLowerCase();
        if (!ALLOWED_SVG_TAGS.has(tag) || FORBIDDEN_CONTAINER_TAGS.has(tag)) {
          child.remove();
          continue;
        }
        for (const attr of Array.from(child.attributes)) {
          const name = attr.name.toLowerCase();
          if (name.startsWith('on') || !ALLOWED_SVG_ATTRS.has(name) || !isSafeAttrValue(name, attr.value)) {
            child.removeAttribute(attr.name);
          }
        }
        walk(child);
      }
    };

    for (const attr of Array.from(root.attributes)) {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on') || !ALLOWED_SVG_ATTRS.has(name) || !isSafeAttrValue(name, attr.value)) {
        root.removeAttribute(attr.name);
      }
    }
    walk(root);

    return new XMLSerializer().serializeToString(root);
  } catch {
    return '';
  }
}

/**
 * Checks if a snippet looks like Mermaid syntax so we can show a clean labeled
 * source preview instead of bundling the heavy Mermaid runtime.
 */
export function looksLikeMermaidSource(text: string): boolean {
  return /^\s*(graph|flowchart|sequenceDiagram|classDiagram|stateDiagram|erDiagram|gantt|pie|mindmap|timeline)\b/i.test(
    text.trim(),
  );
}
