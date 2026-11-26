import { useEffect, useRef, useState } from 'react';
import { renderMarkdown } from '../lib/markdown';
import type { ReviewComment } from '../types';

interface ComposerProps {
  initial?: string;
  startLine: number;
  endLine: number;
  selectedCode: string;
  submitLabel: string;
  onSubmit: (body: string) => void;
  onCancel: () => void;
}

export function CommentComposer({ initial = '', startLine, endLine, selectedCode, submitLabel, onSubmit, onCancel }: ComposerProps) {
  const [body, setBody] = useState(initial);
  const [tab, setTab] = useState<'write' | 'preview'>('write');
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    ref.current?.focus();
  }, []);

  const wrap = (before: string, after = before, placeholder = '') => {
    const ta = ref.current;
    if (!ta) return;
    const { selectionStart: s, selectionEnd: e } = ta;
    const sel = body.slice(s, e) || placeholder;
    const next = body.slice(0, s) + before + sel + after + body.slice(e);
    setBody(next);
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(s + before.length, s + before.length + sel.length);
    });
  };

  const insertSuggestion = () => {
    const block = `${body && !body.endsWith('\n') ? '\n' : ''}\`\`\`suggestion\n${selectedCode}\n\`\`\`\n`;
    setBody(body + block);
    setTab('write');
    requestAnimationFrame(() => ref.current?.focus());
  };

  const submit = () => {
    if (body.trim()) onSubmit(body.trim());
  };

  return (
    <div className="composer" onClick={(e) => e.stopPropagation()}>
      <div className="composer-head">
        <div className="tabs">
          <button className={tab === 'write' ? 'active' : ''} onClick={() => setTab('write')}>
            Write
          </button>
          <button className={tab === 'preview' ? 'active' : ''} onClick={() => setTab('preview')}>
            Preview
          </button>
        </div>
        <span className="composer-lines">
          {startLine === endLine ? `Line ${startLine}` : `Lines ${startLine}–${endLine}`}
        </span>
        {tab === 'write' && (
          <div className="md-toolbar">
            <button title="Bold" onClick={() => wrap('**')}>
              <b>B</b>
            </button>
            <button title="Italic" onClick={() => wrap('_')}>
              <i>I</i>
            </button>
            <button title="Inline code" onClick={() => wrap('`')}>
              {'</>'}
            </button>
            <button title="Code block" onClick={() => wrap('\n```python\n', '\n```\n', 'code')}>
              {'{ }'}
            </button>
            <button title="Suggest a change (shows as before/after in the export)" onClick={insertSuggestion}>
              ± Suggest
            </button>
          </div>
        )}
      </div>
      {tab === 'write' ? (
        <textarea
          ref={ref}
          value={body}
          placeholder="Leave a comment. Markdown supported. Ctrl/⌘+Enter to submit."
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit();
            if (e.key === 'Escape') onCancel();
          }}
          rows={Math.min(14, Math.max(4, body.split('\n').length + 1))}
        />
      ) : (
        <div className="md preview" dangerouslySetInnerHTML={{ __html: body.trim() ? renderMarkdown(body) : '<p class="muted">Nothing to preview</p>' }} />
      )}
      <div className="composer-foot">
        <span className="muted small">Markdown supported</span>
        <div className="spacer" />
        <button className="btn ghost" onClick={onCancel}>
          Cancel
        </button>
        <button className="btn primary" disabled={!body.trim()} onClick={submit}>
          {submitLabel}
        </button>
      </div>
    </div>
  );
}

interface ThreadProps {
  comment: ReviewComment;
  readOnly: boolean;
  selectedCode: string;
  verdict?: { verdict: string; feedback: string };
  onUpdate: (id: string, body: string) => void;
  onDelete: (id: string) => void;
  onHover: (c: ReviewComment | null) => void;
}

const VERDICT_LABEL: Record<string, string> = {
  rubric_issue: 'Matches answer key',
  valid_extra: 'Valid extra point',
  nitpick: 'Nitpick',
  incorrect: 'Incorrect',
};

export function CommentThread({ comment, readOnly, selectedCode, verdict, onUpdate, onDelete, onHover }: ThreadProps) {
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <CommentComposer
        initial={comment.body}
        startLine={comment.startLine}
        endLine={comment.endLine}
        selectedCode={selectedCode}
        submitLabel="Update comment"
        onSubmit={(b) => {
          onUpdate(comment.id, b);
          setEditing(false);
        }}
        onCancel={() => setEditing(false)}
      />
    );
  }
  return (
    <div
      className="thread"
      id={`comment-${comment.id}`}
      onMouseEnter={() => onHover(comment)}
      onMouseLeave={() => onHover(null)}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="thread-head">
        <span className="avatar">You</span>
        <span className="muted small">
          {comment.startLine === comment.endLine ? `Line ${comment.startLine}` : `Lines ${comment.startLine}–${comment.endLine}`} ·{' '}
          {new Date(comment.updatedAt ?? comment.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          {comment.updatedAt ? ' (edited)' : ''}
        </span>
        {verdict && <span className={`verdict v-${verdict.verdict}`}>{VERDICT_LABEL[verdict.verdict] ?? verdict.verdict}</span>}
        <div className="spacer" />
        {!readOnly && (
          <>
            <button className="link" onClick={() => setEditing(true)}>
              Edit
            </button>
            <button className="link danger" onClick={() => onDelete(comment.id)}>
              Delete
            </button>
          </>
        )}
      </div>
      <div className="md" dangerouslySetInnerHTML={{ __html: renderMarkdown(comment.body) }} />
      {verdict?.feedback && (
        <div className="grader-note">
          <strong>Grader:</strong> {verdict.feedback}
        </div>
      )}
    </div>
  );
}
