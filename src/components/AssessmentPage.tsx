import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Assessment, Attempt, ReviewComment, Settings } from '../types';
import { clearDraft, loadDraft, saveAttempt, saveDraft, uid } from '../lib/storage';
import { gradeWithClaude, friendlyError } from '../lib/claude';
import { gradeOffline } from '../lib/grading';
import { renderMarkdown } from '../lib/markdown';
import { diffStats } from '../lib/diff';
import { CodeView, type Pending } from './CodeView';
import { Timer } from './Timer';
import { ExportMenu } from './ExportMenu';
import { ChatPanel } from './ChatPanel';

interface Props {
  assessment: Assessment;
  settings: Settings;
  onOpenSettings: () => void;
  navigate: (hash: string) => void;
}

export function AssessmentPage({ assessment, settings, onOpenSettings, navigate }: Props) {
  const draft = useMemo(() => loadDraft(assessment.id), [assessment.id]);
  const [startedAt] = useState(() => draft?.startedAt ?? Date.now());
  const [comments, setComments] = useState<ReviewComment[]>(draft?.comments ?? []);
  const [activeFile, setActiveFile] = useState(assessment.files[0].name);
  const [viewMode, setViewMode] = useState<'unified' | 'split'>('unified');
  const [leftTab, setLeftTab] = useState<'problem' | 'comments' | 'hint'>('problem');
  const [pending, setPendingState] = useState<(Pending & { file: string }) | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [grading, setGrading] = useState(false);
  const [leftWidth, setLeftWidth] = useState(34);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const submittedRef = useRef(false);

  useEffect(() => {
    saveDraft(assessment.id, { startedAt, comments });
    setSavedAt(Date.now());
  }, [assessment.id, startedAt, comments]);

  // Warn before leaving mid-test
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => {
      if (!submittedRef.current && comments.length) e.preventDefault();
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [comments.length]);

  const file = assessment.files.find((f) => f.name === activeFile)!;
  const isPr = assessment.kind === 'pr';

  const addComment = (start: number, end: number, body: string) =>
    setComments((cs) => [...cs, { id: uid(), file: activeFile, startLine: start, endLine: end, body, createdAt: Date.now() }]);
  const updateComment = (id: string, body: string) =>
    setComments((cs) => cs.map((c) => (c.id === id ? { ...c, body, updatedAt: Date.now() } : c)));
  const deleteComment = (id: string) => {
    if (window.confirm('Delete this comment?')) setComments((cs) => cs.filter((c) => c.id !== id));
  };

  const jumpTo = (c: ReviewComment) => {
    setActiveFile(c.file);
    setTimeout(() => {
      const el = document.getElementById(`comment-${c.id}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el?.classList.add('flash');
      setTimeout(() => el?.classList.remove('flash'), 1200);
    }, 50);
  };

  const submit = useCallback(async () => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    setConfirm(false);
    const attempt: Attempt = {
      id: uid(),
      assessmentId: assessment.id,
      startedAt,
      submittedAt: Date.now(),
      comments,
    };
    if (settings.apiKey && comments.length) {
      setGrading(true);
      try {
        attempt.grade = await gradeWithClaude(settings, assessment, comments);
      } catch (e) {
        attempt.gradeError = friendlyError(e);
        attempt.grade = gradeOffline(assessment, comments);
      }
    } else {
      attempt.grade = gradeOffline(assessment, comments);
    }
    saveAttempt(attempt);
    clearDraft(assessment.id);
    setGrading(false);
    navigate(`#/r/${attempt.id}`);
  }, [assessment, comments, navigate, settings, startedAt]);

  const sortedComments = [...comments].sort((a, b) => a.file.localeCompare(b.file) || a.startLine - b.startLine);

  const startDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    const move = (ev: MouseEvent) => setLeftWidth(Math.min(60, Math.max(20, (ev.clientX / window.innerWidth) * 100)));
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  return (
    <div className="test-shell">
      <header className="test-header">
        <button
          className="brand link"
          onClick={() => {
            if (!comments.length || window.confirm('Leave the assessment? Your comments are saved and you can resume later.')) navigate('#/');
          }}
        >
          <span className="logo">{'</>'}</span> ReviewRank
        </button>
        <div className="test-title">
          <span className="muted">Question 1 of 1 ·</span> {assessment.title}
        </div>
        <div className="spacer" />
        <Timer startedAt={startedAt} limitMin={assessment.timeLimitMin} enforce={settings.enforceTimer} onExpire={submit} />
        <button className="btn ghost on-dark" onClick={onOpenSettings} title="Settings">
          ⚙
        </button>
        <button className="btn submit" onClick={() => setConfirm(true)}>
          Submit
        </button>
      </header>

      <div className="test-body">
        <aside className="left-pane" style={{ width: `${leftWidth}%` }}>
          <div className="pane-tabs">
            <button className={leftTab === 'problem' ? 'active' : ''} onClick={() => setLeftTab('problem')}>
              Problem
            </button>
            <button className={leftTab === 'comments' ? 'active' : ''} onClick={() => setLeftTab('comments')}>
              Comments <span className="count">{comments.length}</span>
            </button>
            {settings.allowHints && (
              <button className={leftTab === 'hint' ? 'active' : ''} onClick={() => setLeftTab('hint')}>
                Hint
              </button>
            )}
          </div>
          <div className="pane-content">
            {leftTab === 'problem' && (
              <div className="problem">
                <div className="problem-meta">
                  <span className={`diff-pill d-${assessment.difficulty.toLowerCase()}`}>{assessment.difficulty}</span>
                  <span className="kind-pill">{isPr ? 'Pull request review' : 'Code review'}</span>
                  <span className="muted small">{assessment.timeLimitMin} min</span>
                </div>
                <div className="md" dangerouslySetInnerHTML={{ __html: renderMarkdown(assessment.description) }} />
                <div className="callout">
                  <strong>How to answer:</strong> hover a line and click <span className="kbd">+</span> to comment. Shift-click a second{' '}
                  <span className="kbd">+</span> to select a range. Use <span className="kbd">± Suggest</span> in the comment box to propose replacement code.
                  Your comments are graded against an expert answer key.
                </div>
              </div>
            )}
            {leftTab === 'comments' && (
              <div className="comment-list">
                {!sortedComments.length && <p className="muted">No comments yet. Click the + next to a line number to add one.</p>}
                {sortedComments.map((c) => (
                  <button key={c.id} className="comment-item" onClick={() => jumpTo(c)}>
                    <div className="ci-loc">
                      {c.file}:{c.startLine}
                      {c.endLine !== c.startLine ? `-${c.endLine}` : ''}
                    </div>
                    <div className="ci-body">{c.body.replace(/```[\s\S]*?```/g, '[code]').slice(0, 140)}</div>
                  </button>
                ))}
              </div>
            )}
            {leftTab === 'hint' && (
              <ChatPanel
                settings={settings}
                assessment={assessment}
                comments={comments}
                mode="hint"
                suggestions={['Give me a hint.', `Where should I look in ${activeFile}?`]}
                onOpenSettings={onOpenSettings}
              />
            )}
          </div>
        </aside>
        <div className="divider" onMouseDown={startDrag} />
        <main className="right-pane">
          <div className="file-bar">
            <div className="file-tabs" role="tablist">
              {assessment.files.map((f) => {
                const st = diffStats(f);
                const n = comments.filter((c) => c.file === f.name).length;
                return (
                  <button
                    key={f.name}
                    role="tab"
                    className={f.name === activeFile ? 'active' : ''}
                    onClick={() => setActiveFile(f.name)}
                  >
                    <span className="py-icon">py</span>
                    {f.name}
                    {isPr && (
                      <span className="stats">
                        {f.base === '' && <span className="new-file">new</span>}
                        <span className="plus-s">+{st.added}</span> <span className="minus-s">−{st.removed}</span>
                      </span>
                    )}
                    {n > 0 && <span className="count">{n}</span>}
                  </button>
                );
              })}
            </div>
            <div className="spacer" />
            {isPr && (
              <select value={viewMode} onChange={(e) => setViewMode(e.target.value as 'unified' | 'split')} aria-label="Diff view">
                <option value="unified">Unified view</option>
                <option value="split">Split view</option>
              </select>
            )}
            <ExportMenu assessment={assessment} comments={comments} submitted={false} />
          </div>
          <div className="code-scroll">
            <CodeView
              key={file.name}
              file={file}
              viewMode={viewMode}
              comments={comments.filter((c) => c.file === file.name)}
              readOnly={false}
              pending={pending && pending.file === file.name ? pending : null}
              setPending={(p) => setPendingState(p ? { ...p, file: file.name } : null)}
              onAdd={addComment}
              onUpdate={updateComment}
              onDelete={deleteComment}
            />
          </div>
          <footer className="status-bar">
            <span>Python 3</span>
            <span>{file.content.split('\n').length} lines</span>
            <span>
              {comments.length} comment{comments.length === 1 ? '' : 's'}
            </span>
            <div className="spacer" />
            {savedAt && <span className="muted">✓ Autosaved</span>}
          </footer>
        </main>
      </div>

      {confirm && (
        <div className="modal-backdrop" onClick={() => setConfirm(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Submit your review?</h2>
            <p>
              You've left <strong>{comments.length}</strong> comment{comments.length === 1 ? '' : 's'} across{' '}
              {new Set(comments.map((c) => c.file)).size} of {assessment.files.length} files. You can't change your answer after submitting.
            </p>
            {!settings.apiKey && (
              <p className="muted small">
                No API key set, so your review will be scored offline (location matching only).{' '}
                <button className="link" onClick={onOpenSettings}>
                  Add a key
                </button>{' '}
                for full Claude grading.
              </p>
            )}
            <div className="modal-foot">
              <button className="btn ghost" onClick={() => setConfirm(false)}>
                Keep reviewing
              </button>
              <button className="btn submit" onClick={submit}>
                Submit
              </button>
            </div>
          </div>
        </div>
      )}
      {grading && (
        <div className="modal-backdrop">
          <div className="modal center">
            <div className="spinner" />
            <h2>Grading your review…</h2>
            <p className="muted">Claude is comparing your comments with the expert answer key. This can take up to a minute.</p>
          </div>
        </div>
      )}
    </div>
  );
}
