import hljs from 'highlight.js/lib/core';
import python from 'highlight.js/lib/languages/python';

hljs.registerLanguage('python', python);

const cache = new Map<string, string[]>();

/**
 * Highlight a whole file (so multi-line strings/docstrings are tokenised correctly)
 * and split the resulting HTML into per-line fragments, closing and re-opening
 * any <span> that crosses a newline.
 */
export function highlightLines(code: string): string[] {
  const hit = cache.get(code);
  if (hit) return hit;
  const html = hljs.highlight(code, { language: 'python', ignoreIllegals: true }).value;
  const out: string[] = [];
  const open: string[] = [];
  let current = '';
  const re = /(<span[^>]*>)|(<\/span>)|(\n)|([^<\n]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    if (m[1]) {
      open.push(m[1]);
      current += m[1];
    } else if (m[2]) {
      open.pop();
      current += m[2];
    } else if (m[3]) {
      current += '</span>'.repeat(open.length);
      out.push(current);
      current = open.join('');
    } else {
      current += m[4];
    }
  }
  out.push(current);
  cache.set(code, out);
  return out;
}
