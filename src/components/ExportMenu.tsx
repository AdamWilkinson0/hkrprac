import { useEffect, useRef, useState } from 'react';
import { buildJson, buildMarkdown, copyToClipboard, download } from '../lib/exportReview';
import type { Assessment, GradeResult, ReviewComment } from '../types';

interface Props {
  assessment: Assessment;
  comments: ReviewComment[];
  grade?: GradeResult;
  /** The answer key may only be exported after submission. */
  submitted: boolean;
}

export function ExportMenu({ assessment, comments, grade, submitted }: Props) {
  const [open, setOpen] = useState(false);
  const [includeRubric, setIncludeRubric] = useState(submitted);
  const [toast, setToast] = useState('');
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const opts = { includeRubric: submitted && includeRubric };
  const base = `${assessment.id}-review`;
  const flash = (t: string) => {
    setToast(t);
    setTimeout(() => setToast(''), 2000);
  };

  return (
    <div className="dropdown" ref={ref}>
      <button className="btn ghost" onClick={() => setOpen(!open)} aria-haspopup="menu">
        ⤓ Export
      </button>
      {open && (
        <div className="menu" role="menu">
          <div className="menu-note">Exports the code, the before/after of any suggested changes, and all your comments, ready to paste into Claude or ChatGPT.</div>
          <button
            role="menuitem"
            onClick={async () => {
              const ok = await copyToClipboard(buildMarkdown(assessment, comments, grade, opts));
              flash(ok ? 'Copied Markdown to clipboard' : 'Copy failed');
            }}
          >
            Copy as Markdown (for AI chat)
          </button>
          <button role="menuitem" onClick={() => download(`${base}.md`, buildMarkdown(assessment, comments, grade, opts), 'text/markdown')}>
            Download .md
          </button>
          <button role="menuitem" onClick={() => download(`${base}.json`, buildJson(assessment, comments, grade, opts), 'application/json')}>
            Download .json
          </button>
          <label className={`check ${submitted ? '' : 'disabled'}`}>
            <input type="checkbox" disabled={!submitted} checked={opts.includeRubric} onChange={(e) => setIncludeRubric(e.target.checked)} />
            <span>Include answer key {submitted ? '' : '(after submitting)'}</span>
          </label>
        </div>
      )}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
