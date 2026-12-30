/**
 * Pure, XSS-safe converter from clipboard HTML (`text/html` copied from ChatGPT, Gemini,
 * Claude, Notion, Google Docs, Word, or Telegram Web) into clean Markdown.
 *
 * Security: Parses HTML into an inert detached Document using DOMParser and walks only
 * an explicit allowlist of harmless structural tags — never writes `innerHTML`, never
 * executes scripts, and drops all unsafe attributes, `<script>`, `<style>`, `<iframe>`,
 * `<svg>`, `<object>`, and non-HTTPS links.
 */

const BLOCK_SKIP_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'IFRAME',
  'OBJECT',
  'EMBED',
  'TEMPLATE',
  'META',
  'LINK',
  'TITLE',
  'SVG',
  'HEAD',
]);

const RICH_HTML_TAG_PATTERN =
  /<(h[1-6]|strong|b|em|i|s|del|strike|hr|ul|ol|li|table|thead|tbody|tr|th|td|blockquote|pre|code|a\s+href=|annotation)\b|font-weight\s*:\s*(600|700|800|900|bold|bolder)|font-style\s*:\s*italic/i;

/** Returns true when a clipboard `text/html` string contains meaningful formatting worth converting. */
export function hasRichClipboardFormatting(html: string): boolean {
  if (!html || typeof html !== 'string') return false;
  return RICH_HTML_TAG_PATTERN.test(html);
}

/** Returns true when plain text looks like Markdown copied from ChatGPT/Gemini/Claude's Copy button. */
export function looksLikeMarkdown(text: string): boolean {
  if (!text) return false;
  return (
    /(^|\n)\s{0,3}#{1,6}\s+\S/.test(text) ||
    /\*\*[^*\n]+\*\*/.test(text) ||
    /(^|\n)\s*[-*•]\s+\S/.test(text) ||
    /(^|\n)\s*---\s*(\n|$)/.test(text) ||
    /\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$\$[\s\S]+?\$\$/.test(text) ||
    /\|.+\|\s*\n\s*\|[\s:|-]+\|/.test(text)
  );
}

function getSafeHttpsHref(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!/^https:\/\//i.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function parseStyleWeightIsBold(styleAttr: string | null): boolean {
  if (!styleAttr) return false;
  const match = styleAttr.match(/font-weight\s*:\s*([a-z0-9]+)/i);
  if (!match) return false;
  const val = match[1].toLowerCase();
  if (val === 'bold' || val === 'bolder') return true;
  const num = Number(val);
  return Number.isFinite(num) && num >= 600;
}

function parseStyleIsItalic(styleAttr: string | null): boolean {
  if (!styleAttr) return false;
  return /font-style\s*:\s*italic/i.test(styleAttr);
}

function parseStyleIsStrike(styleAttr: string | null): boolean {
  if (!styleAttr) return false;
  return /text-decoration[^;]*line-through/i.test(styleAttr);
}

function wrapInline(text: string, marker: string): string {
  if (!text) return '';
  const lead = text.match(/^\s*/)?.[0] ?? '';
  const trail = text.match(/\s*$/)?.[0] ?? '';
  const core = text.slice(lead.length, text.length - trail.length);
  if (!core) return text;
  // Avoid wrapping markers redundantly
  if (core.startsWith(marker) && core.endsWith(marker) && core.length > marker.length * 2) {
    return text;
  }
  return `${lead}${marker}${core}${marker}${trail}`;
}

function cleanTextChunk(raw: string): string {
  // Replace NBSP with normal space while keeping Khmer ZWSP (\u200B), Emoji ZWJ (\u200D) & VS16 (\uFE0F)
  return raw.replace(/\u00A0/g, ' ').replace(/\uFEFF|\u00AD/g, '');
}

function escapeTableCell(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\n+/g, ' ').trim();
}

function walkNodeToMarkdown(node: Node, listDepth = 0, inPre = false): string {
  if (node.nodeType === 3 /* TEXT_NODE */) {
    const val = cleanTextChunk(node.nodeValue ?? '');
    if (inPre) return val;
    return val.replace(/[ \t\r\n]+/g, ' ');
  }
  if (node.nodeType !== 1 /* ELEMENT_NODE */) {
    return '';
  }

  const el = node as Element;
  const tag = el.tagName.toUpperCase();
  if (BLOCK_SKIP_TAGS.has(tag)) return '';

  // Support KaTeX / MathML copied from ChatGPT, Gemini, or Claude
  if (tag === 'SPAN' && el.classList.contains('katex')) {
    const annotation = el.querySelector('annotation[encoding="application/x-tex"]');
    const tex = annotation?.textContent?.trim();
    if (tex) {
      const isDisplay =
        el.classList.contains('katex-display') ||
        Boolean(el.closest('.katex-display'));
      return isDisplay ? `\n\n$$\n${tex}\n$$\n\n` : `$$${tex}$$`;
    }
  }
  if (tag === 'MATH') {
    const annotation = el.querySelector('annotation[encoding="application/x-tex"]');
    const tex = annotation?.textContent?.trim();
    if (tex) {
      const isDisplay = el.getAttribute('display') === 'block';
      return isDisplay ? `\n\n$$\n${tex}\n$$\n\n` : `$$${tex}$$`;
    }
  }

  const childContent = () =>
    Array.from(el.childNodes)
      .map((child) => walkNodeToMarkdown(child, listDepth, inPre))
      .join('');

  if (tag === 'BR') {
    return inPre ? '\n' : '\n';
  }

  if (tag === 'HR') {
    return '\n\n---\n\n';
  }

  if (/^H[1-6]$/.test(tag)) {
    const level = Math.min(6, Math.max(1, Number(tag[1])));
    const inner = childContent().replace(/\n+/g, ' ').trim();
    // Strip redundant bold wrappers and any accidental literal hash prefixes inside a heading
    const cleanHeading = inner
      .replace(/^\*\*([\s\S]+)\*\*$/, '$1')
      .replace(/^[ \t\u200B\u200E\u200F\u2060]*#{1,6}[ \t\u200B\u200E\u200F\u2060]*/, '')
      .trim();
    return cleanHeading ? `\n\n${'#'.repeat(level)} ${cleanHeading}\n\n` : '';
  }

  if (tag === 'PRE') {
    const codeEl = el.querySelector('code');
    const langMatch = codeEl?.className?.match(/language-([a-z0-9_+-]+)/i);
    const lang = langMatch ? langMatch[1] : '';
    const rawCode = cleanTextChunk(
      (codeEl ?? el).textContent ?? '',
    ).replace(/\n+$/, '');
    return rawCode ? `\n\n\`\`\`${lang}\n${rawCode}\n\`\`\`\n\n` : '';
  }

  if (tag === 'CODE') {
    if (inPre) return cleanTextChunk(el.textContent ?? '');
    const inner = cleanTextChunk(el.textContent ?? '').replace(/\n+/g, ' ').trim();
    if (!inner) return '';
    return inner.includes('`') ? `\`\` ${inner} \`\`` : `\`${inner}\``;
  }

  if (tag === 'STRONG' || tag === 'B') {
    return wrapInline(childContent(), '**');
  }

  if (tag === 'EM' || tag === 'I') {
    return wrapInline(childContent(), '*');
  }

  if (tag === 'S' || tag === 'DEL' || tag === 'STRIKE') {
    return wrapInline(childContent(), '~~');
  }

  if (tag === 'A') {
    const safeHref = getSafeHttpsHref(el.getAttribute('href'));
    const label = childContent().trim();
    if (!safeHref) return label;
    if (!label || label === safeHref) return safeHref;
    return `[${label}](${safeHref})`;
  }

  if (tag === 'BLOCKQUOTE') {
    const inner = childContent().trim();
    if (!inner) return '';
    const quoted = inner
      .split('\n')
      .map((line) => `> ${line}`)
      .join('\n');
    return `\n\n${quoted}\n\n`;
  }

  if (tag === 'UL' || tag === 'OL') {
    const isOrdered = tag === 'OL';
    const items = Array.from(el.children).filter((c) => c.tagName.toUpperCase() === 'LI');
    if (items.length === 0) return '';
    const indent = '  '.repeat(listDepth);
    const lines = items.map((li, idx) => {
      const prefix = isOrdered ? `${idx + 1}. ` : '- ';
      const inner = Array.from(li.childNodes)
        .map((c) => walkNodeToMarkdown(c, listDepth + 1, false))
        .join('')
        .replace(/^\n+|\n+$/g, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
      return inner ? `${indent}${prefix}${inner}` : '';
    }).filter(Boolean);
    return `\n\n${lines.join('\n')}\n\n`;
  }

  if (tag === 'LI') {
    return childContent();
  }

  if (tag === 'TABLE') {
    const rows = Array.from(el.querySelectorAll('tr')).filter(
      (tr) => tr.closest('table') === el,
    );
    if (rows.length === 0) return '';
    const matrix = rows.map((tr) =>
      Array.from(tr.children)
        .filter((cell) => {
          const ct = cell.tagName.toUpperCase();
          return ct === 'TH' || ct === 'TD';
        })
        .map((cell) => escapeTableCell(walkNodeToMarkdown(cell, listDepth, false))),
    ).filter((r) => r.length > 0);
    if (matrix.length === 0) return '';
    const cols = Math.max(...matrix.map((r) => r.length));
    const padRow = (r: string[]) =>
      `| ${Array.from({ length: cols }, (_, i) => r[i] ?? '').join(' | ')} |`;
    const header = padRow(matrix[0]);
    const sep = `| ${Array.from({ length: cols }, () => '---').join(' | ')} |`;
    const body = matrix.slice(1).map(padRow);
    return `\n\n${[header, sep, ...body].join('\n')}\n\n`;
  }

  if (tag === 'P' || tag === 'DIV' || tag === 'SECTION' || tag === 'ARTICLE') {
    // Handle Google Docs / ChatGPT inline font-weight on block wrapper rarely needed, mostly span
    const raw = childContent();
    const trimmed = raw.replace(/^[ \t]+|[ \t]+$/g, '');
    if (!trimmed) return '';
    // Keep pure nested block outputs compact without adding extra wrappers
    if (tag === 'DIV' && trimmed.startsWith('\n\n')) return trimmed;
    return `\n\n${trimmed}\n\n`;
  }

  if (tag === 'SPAN' || tag === 'FONT') {
    const style = el.getAttribute('style');
    let text = childContent();
    if (!text) return '';
    if (parseStyleWeightIsBold(style)) text = wrapInline(text, '**');
    if (parseStyleIsItalic(style)) text = wrapInline(text, '*');
    if (parseStyleIsStrike(style)) text = wrapInline(text, '~~');
    return text;
  }

  return childContent();
}

/**
 * Converts clipboard `text/html` safely into clean Markdown that preserves headings,
 * bold text, italics, dividers, lists, tables, links, code blocks, emojis, Khmer,
 * and KaTeX math formulas. Falls back cleanly when DOMParser is unavailable.
 */
export function clipboardHtmlToMarkdown(html: string): string {
  if (!html || typeof DOMParser === 'undefined') return '';
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    const raw = walkNodeToMarkdown(doc.body, 0, false);
    return raw
      .replace(/\r\n?/g, '\n')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  } catch {
    return '';
  }
}
