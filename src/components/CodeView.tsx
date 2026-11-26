import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { highlightLines } from '../lib/highlight';
import { splitRows, unifiedRows, type DiffRow } from '../lib/diff';
import type { GradeResult, Issue, IssueStatus, ReviewComment, ReviewFile } from '../types';
import { CommentComposer, CommentThread } from './CommentBox';
import { renderMarkdown } from '../lib/markdown';

export interface Pending {
  startLine: number;
  endLine: number;
  anchor: number;
}

interface Props {
  file: ReviewFile;
  viewMode: 'unified' | 'split';
  comments: ReviewComment[];
  readOnly: boolean;
  pending: Pending | null;
  setPending: (p: Pending | null) => void;
  onAdd: (start: number, end: number, body: string) => void;
  onUpdate: (id: string, body: string) => void;
  onDelete: (id: string) => void;
  /** Results mode: expert issues to overlay. */
  issues?: (Issue & { status?: IssueStatus })[];
  grade?: GradeResult;
}

const STATUS_LABEL: Record<IssueStatus, string> = { found: 'Found', partial: 'Partially found', missed: 'Missed' };

export function CodeView(props: Props) {
  const { file, viewMode, comments, readOnly, pending, setPending, onAdd, onUpdate, onDelete, issues = [], grade } = props;
  const [hover, setHover] = useState<ReviewComment | null>(null);
  const [hoverLine, setHoverLine] = useState<number | null>(null);

  const newLines = useMemo(() => highlightLines(file.content), [file.content]);
  const oldLines = useMemo(() => (file.base ? highlightLines(file.base) : []), [file.base]);
  const rows = useMemo(() => unifiedRows(file), [file]);
  const pairs = useMemo(() => splitRows(rows), [rows]);
  const isDiff = file.base !== undefined;
  const rawLines = useMemo(() => file.content.split('\n'), [file.content]);

  const commentsEndingAt = useMemo(() => {
    const m = new Map<number, ReviewComment[]>();
    for (const c of comments) m.set(c.endLine, [...(m.get(c.endLine) ?? []), c]);
    return m;
  }, [comments]);
  const issuesEndingAt = useMemo(() => {
    const m = new Map<number, typeof issues>();
    for (const i of issues) m.set(i.endLine, [...(m.get(i.endLine) ?? []), i]);
    return m;
  }, [issues]);
  const commentedLines = useMemo(() => {
    const s = new Set<number>();
    comments.forEach((c) => {
      for (let l = c.startLine; l <= c.endLine; l++) s.add(l);
    });
    return s;
  }, [comments]);
  const issueLineStatus = useMemo(() => {
    const m = new Map<number, IssueStatus | 'none'>();
    issues.forEach((i) => {
      for (let l = i.startLine; l <= i.endLine; l++) m.set(l, i.status ?? 'none');
    });
    return m;
  }, [issues]);

  const code = (start: number, end: number) => rawLines.slice(start - 1, end).join('\n');

  const clickPlus = (line: number, shift: boolean) => {
    if (readOnly) return;
    if (shift && pending) {
      const a = pending.anchor;
      setPending({ anchor: a, startLine: Math.min(a, line), endLine: Math.max(a, line) });
    } else {
      setPending({ anchor: line, startLine: line, endLine: line });
    }
  };

  const inRange = (n: number | undefined) => {
    if (n === undefined) return false;
    if (pending && n >= pending.startLine && n <= pending.endLine) return true;
    if (hover && n >= hover.startLine && n <= hover.endLine) return true;
    return false;
  };

  const gutterPlus = (n: number | undefined) =>
    n !== undefined && !readOnly ? (
      <button
        className="plus"
        title="Add a comment (Shift+click to select a range)"
        aria-label={`Add comment on line ${n}`}
        onClick={(e) => {
          e.stopPropagation();
          clickPlus(n, e.shiftKey);
        }}
      >
        +
      </button>
    ) : null;

  const lineClass = (r: DiffRow | undefined, side: 'old' | 'new') => {
    if (!r) return 'line empty';
    const n = side === 'new' ? r.newNo : undefined;
    const cls = ['line', r.type];
    if (inRange(n)) cls.push('selected');
    if (n !== undefined && commentedLines.has(n)) cls.push('has-comment');
    const st = n !== undefined ? issueLineStatus.get(n) : undefined;
    if (st) cls.push(`issue issue-${st}`);
    return cls.join(' ');
  };

  const after = (n: number | undefined): ReactNode => {
    if (n === undefined) return null;
    const cs = commentsEndingAt.get(n) ?? [];
    const is = issuesEndingAt.get(n) ?? [];
    const showComposer = pending && pending.endLine === n;
    if (!cs.length && !is.length && !showComposer) return null;
    return (
      <div className="after-block">
        {cs.map((c) => (
          <CommentThread
            key={c.id}
            comment={c}
            readOnly={readOnly}
            selectedCode={code(c.startLine, c.endLine)}
            verdict={grade?.comments.find((g) => g.comment_id === c.id)}
            onUpdate={onUpdate}
            onDelete={onDelete}
            onHover={setHover}
          />
        ))}
        {showComposer && (
          <CommentComposer
            key={`${pending.startLine}-${pending.endLine}`}
            startLine={pending.startLine}
            endLine={pending.endLine}
            selectedCode={code(pending.startLine, pending.endLine)}
            submitLabel="Add comment"
            onSubmit={(body) => {
              onAdd(pending.startLine, pending.endLine, body);
              setPending(null);
            }}
            onCancel={() => setPending(null)}
          />
        )}
        {is.map((i) => (
          <div key={i.id} className={`expert-note status-${i.status ?? 'none'}`} id={`issue-${i.id}`}>
            <div className="expert-head">
              <span className={`sev sev-${i.severity}`}>{i.severity}</span>
              <span className="cat">{i.category}</span>
              {i.status && <span className={`status-pill st-${i.status}`}>{STATUS_LABEL[i.status]}</span>}
              <span className="muted small">
                Answer key · {i.startLine === i.endLine ? `line ${i.startLine}` : `lines ${i.startLine}–${i.endLine}`}
              </span>
            </div>
            <div className="expert-title md" dangerouslySetInnerHTML={{ __html: renderMarkdown(i.title) }} />
            <div className="md" dangerouslySetInnerHTML={{ __html: renderMarkdown(`**Why:** ${i.explanation}\n\n**Fix:** ${i.fix}`) }} />
            {grade?.issues.find((g) => g.issue_id === i.id)?.feedback && (
              <div className="grader-note">
                <strong>Grader:</strong> {grade.issues.find((g) => g.issue_id === i.id)!.feedback}
              </div>
            )}
          </div>
        ))}
      </div>
    );
  };

  const codeInner = (r: DiffRow, side: 'old' | 'new') => {
    const html = side === 'old' || r.type === 'del' ? oldLines[(r.oldNo ?? 1) - 1] : newLines[(r.newNo ?? 1) - 1];
    const marker = r.type === 'add' ? '+' : r.type === 'del' ? '-' : ' ';
    return (
      <>
        {isDiff && <span className="marker">{marker}</span>}
        <span dangerouslySetInnerHTML={{ __html: html || ' ' }} />
      </>
    );
  };

  if (viewMode === 'split' && isDiff) {
    return (
      <div className="codeview split" onMouseLeave={() => setHoverLine(null)}>
        <table>
          <colgroup>
            <col className="c-num" />
            <col className="c-code" />
            <col className="c-num" />
            <col className="c-plus" />
            <col className="c-code" />
          </colgroup>
          <tbody>
            {pairs.map((p, idx) => {
              const n = p.right?.type !== 'del' ? p.right?.newNo : undefined;
              const block = after(n);
              return (
                <Fragment key={idx}>
                  <tr
                    id={n ? `${file.name}-L${n}` : undefined}
                    onMouseEnter={() => setHoverLine(n ?? null)}
                    className={hoverLine === n && n ? 'hovered' : ''}
                  >
                    <td className={`num ${lineClass(p.left, 'old')}`}>{p.left?.oldNo ?? ''}</td>
                    <td className={`code ${lineClass(p.left, 'old')}`}>{p.left ? codeInner(p.left, 'old') : null}</td>
                    <td className={`num ${lineClass(p.right, 'new')}`}>{p.right?.newNo ?? ''}</td>
                    <td className={`plus-cell ${lineClass(p.right, 'new')}`}>{gutterPlus(n)}</td>
                    <td className={`code ${lineClass(p.right, 'new')}`}>{p.right ? codeInner(p.right, 'new') : null}</td>
                  </tr>
                  {block && (
                    <tr className="block-row">
                      <td colSpan={2} />
                      <td colSpan={3}>{block}</td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="codeview unified">
      <table>
        <colgroup>
          {isDiff && <col className="c-num" />}
          <col className="c-num" />
          <col className="c-plus" />
          <col className="c-code" />
        </colgroup>
        <tbody>
          {rows.map((r, idx) => {
            const n = r.type !== 'del' ? r.newNo : undefined;
            const block = after(n);
            return (
              <Fragment key={idx}>
                <tr className={lineClass(r, 'new')} id={n ? `${file.name}-L${n}` : undefined}>
                  {isDiff && <td className="num">{r.oldNo ?? ''}</td>}
                  <td className="num">{r.newNo ?? ''}</td>
                  <td className="plus-cell">{gutterPlus(n)}</td>
                  <td className="code">{codeInner(r, 'new')}</td>
                </tr>
                {block && (
                  <tr className="block-row">
                    <td colSpan={isDiff ? 4 : 3}>{block}</td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
