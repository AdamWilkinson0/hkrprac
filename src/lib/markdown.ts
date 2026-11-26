import { marked } from 'marked';
import DOMPurify from 'dompurify';
import hljs from 'highlight.js/lib/core';

marked.setOptions({ gfm: true, breaks: true });

/** Render Markdown to sanitised HTML. ```suggestion blocks are shown as "Suggested change". */
export function renderMarkdown(md: string): string {
  const raw = marked.parse(md, { async: false }) as string;
  const clean = DOMPurify.sanitize(raw);
  // Highlight python code blocks after sanitising
  const div = document.createElement('div');
  div.innerHTML = clean;
  div.querySelectorAll('pre code').forEach((el) => {
    const isSuggestion = el.className.includes('language-suggestion');
    if (el.className.includes('language-python') || isSuggestion) {
      el.innerHTML = hljs.highlight(el.textContent ?? '', { language: 'python', ignoreIllegals: true }).value;
    }
    if (isSuggestion) {
      const pre = el.parentElement!;
      pre.classList.add('suggestion');
      const label = document.createElement('div');
      label.className = 'suggestion-label';
      label.textContent = 'Suggested change';
      pre.parentElement!.insertBefore(label, pre);
    }
  });
  return div.innerHTML;
}

/** Extract ```suggestion blocks from a comment body. */
export function extractSuggestions(body: string): string[] {
  const out: string[] = [];
  const re = /```suggestion\n([\s\S]*?)```/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body))) out.push(m[1].replace(/\n$/, ''));
  return out;
}
