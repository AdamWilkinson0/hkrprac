import { useMemo, useState } from 'react';
import type { Assessment, Attempt, IssueStatus, Settings } from '../types';
import { saveAttempt } from '../lib/storage';
import { friendlyError, gradeWithClaude } from '../lib/claude';
import { renderMarkdown } from '../lib/markdown';
import { CodeView } from './CodeView';
import { ExportMenu } from './ExportMenu';
import { ChatPanel } from './ChatPanel';

interface Props {
  assessment: Assessment;
  attempt: Attempt;
  settings: Settings;
  onOpenSettings: () => void;
  navigate: (hash: string) => void;
}

const SEV_ORDER = { critical: 0, major: 1, minor: 2 } as const;

function ScoreRing({ score }: { score: number }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const color = score >= 75 ? 'var(--good)' : score >= 45 ? 'var(--warn)' : 'var(--bad)';
  return (
    <svg width="132" height="132" viewBox="0 0 132 132" className="ring" role="img" aria-label={`Score ${score} out of 100`}>
      <circle cx="66" cy="66" r={r} fill="none" stroke="var(--border)" strokeWidth="12" />
      <circle
        cx="66"
        cy="66"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="12"
        strokeLinecap="round"
        strokeDasharray={`${(score / 100) * c} ${c}`}
        transform="rotate(-90 66 66)"
      />
      <text x="66" y="64" textAnchor="middle" className="ring-score">
        {score}
      </text>
      <text x="66" y="86" textAnchor="middle" className="ring-label">
        / 100
      </text>
    </svg>
  );
}

export function ResultsPage({ assessment, attempt: initial, settings, onOpenSettings, navigate }: Props) {
  const [attempt, setAttempt] = useState(initial);
  const [activeFile, setActiveFile] = useState(assessment.files[0].name);
  const [showKey, setShowKey] = useState(true);
  const [tab, setTab] = useState<'feedback' | 'model' | 'coach'>('feedback');
  const [viewMode, setViewMode] = useState<'unified' | 'split'>('unified');
  const [regrading, setRegrading] = useState(false);
  const [regradeError, setRegradeError] = useState('');
  const grade = attempt.grade;

  const statusOf = useMemo(() => {
    const m: Record<string, IssueStatus> = {};
    grade?.issues.forEach((i) => (m[i.issue_id] = i.status));
    return m;
  }, [grade]);

  const sortedIssues = [...assessment.issues].sort(
    (a, b) => SEV_ORDER[a.severity] - SEV_ORDER[b.severity] || a.file.localeCompare(b.file) || a.startLine - b.startLine,
  );
  const counts = {
    found: assessment.issues.filter((i) => statusOf[i.id] === 'found').length,
    partial: assessment.issues.filter((i) => statusOf[i.id] === 'partial').length,
    missed: assessment.issues.filter((i) => (statusOf[i.id] ?? 'missed') === 'missed').length,
  };
  const minutes = Math.max(1, Math.round((attempt.submittedAt - attempt.startedAt) / 60000));
  const file = assessment.files.find((f) => f.name === activeFile)!;

  const regrade = async () => {
    setRegrading(true);
    setRegradeError('');
    try {
      const g = await gradeWithClaude(settings, assessment, attempt.comments);
      const next = { ...attempt, grade: g, gradeError: undefined };
      saveAttempt(next);
      setAttempt(next);
    } catch (e) {
      setRegradeError(friendlyError(e));
    } finally {
      setRegrading(false);
    }
  };

  const jumpToIssue = (id: string) => {
    const issue = assessment.issues.find((i) => i.id === id)!;
    setShowKey(true);
    setActiveFile(issue.file);
    setTimeout(() => {
      const el = document.getElementById(`issue-${id}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el?.classList.add('flash');
      setTimeout(() => el?.classList.remove('flash'), 1200);
    }, 60);
  };

  return (
    <div className="test-shell">
      <header className="test-header">
        <button className="brand link" onClick={() => navigate('#/')}>
          <span className="logo">{'</>'}</span> ReviewRank
        </button>
        <div className="test-title">
          <span className="muted">Results ·</span> {assessment.title}
        </div>
        <div className="spacer" />
        <button className="btn ghost on-dark" onClick={onOpenSettings} title="Settings">
          ⚙
        </button>
        <button className="btn ghost on-dark" onClick={() => navigate(`#/a/${assessment.id}`)}>
          Retake
        </button>
        <button className="btn ghost on-dark" onClick={() => navigate('#/')}>
          All assessments
        </button>
      </header>

      <div className="test-body">
        <aside className="left-pane results-left" style={{ width: '40%' }}>
          <div className="score-card">
            <ScoreRing score={grade?.score ?? 0} />
            <div className="score-meta">
              <div className="score-line">
                <span className="st-dot found" /> {counts.found} found
                <span className="st-dot partial" /> {counts.partial} partial
                <span className="st-dot missed" /> {counts.missed} missed
              </div>
              <div className="muted small">
                {attempt.comments.length} comments · {minutes} min of {assessment.timeLimitMin} ·{' '}
                {grade?.source === 'claude' ? `graded by ${grade.model ?? 'Claude'}` : 'offline estimate'}
              </div>
              <div className="row gap">
                {grade?.source !== 'claude' && attempt.comments.length > 0 && (
                  <button className="btn primary sm" disabled={regrading} onClick={settings.apiKey ? regrade : onOpenSettings}>
                    {regrading ? 'Grading…' : settings.apiKey ? 'Grade with Claude' : 'Add API key to grade with Claude'}
                  </button>
                )}
                <ExportMenu assessment={assessment} comments={attempt.comments} grade={grade} submitted />
              </div>
            </div>
          </div>
          {(attempt.gradeError || regradeError) && (
            <div className="error">Claude grading failed: {regradeError || attempt.gradeError}. Showing the offline estimate.</div>
          )}

          <div className="pane-tabs">
            <button className={tab === 'feedback' ? 'active' : ''} onClick={() => setTab('feedback')}>
              Feedback
            </button>
            <button className={tab === 'model' ? 'active' : ''} onClick={() => setTab('model')}>
              Model answer
            </button>
            <button className={tab === 'coach' ? 'active' : ''} onClick={() => setTab('coach')}>
              Ask Claude
            </button>
          </div>
          <div className="pane-content">
            {tab === 'feedback' && (
              <div className="feedback">
                {grade?.summary && <div className="md summary" dangerouslySetInnerHTML={{ __html: renderMarkdown(grade.summary) }} />}
                {!!grade?.strengths.length && (
                  <>
                    <h3>What you did well</h3>
                    <ul>{grade.strengths.map((s, i) => <li key={i}>{s}</li>)}</ul>
                  </>
                )}
                {!!grade?.improvements.length && (
                  <>
                    <h3>How to improve</h3>
                    <ul>{grade.improvements.map((s, i) => <li key={i}>{s}</li>)}</ul>
                  </>
                )}
                <h3>Answer key ({assessment.issues.length} issues)</h3>
                <div className="issue-list">
                  {sortedIssues.map((i) => {
                    const st = statusOf[i.id] ?? 'missed';
                    return (
                      <button key={i.id} className={`issue-item st-${st}`} onClick={() => jumpToIssue(i.id)}>
                        <span className={`status-pill st-${st}`}>{st}</span>
                        <span className="issue-text">
                          <span className="md inline" dangerouslySetInnerHTML={{ __html: renderMarkdown(i.title) }} />
                          <span className="muted small">
                            {i.file}:{i.startLine} · <span className={`sev-text sev-${i.severity}`}>{i.severity}</span> · {i.category}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
                {!!assessment.redHerrings?.length && (
                  <>
                    <h3>Looks suspicious, but is fine</h3>
                    <ul className="muted">{assessment.redHerrings.map((r, i) => <li key={i} dangerouslySetInnerHTML={{ __html: renderMarkdown(r).replace(/^<p>|<\/p>\s*$/g, '') }} />)}</ul>
                  </>
                )}
              </div>
            )}
            {tab === 'model' &&
              (grade?.model_review ? (
                <div className="md" dangerouslySetInnerHTML={{ __html: renderMarkdown(grade.model_review) }} />
              ) : (
                <div className="muted">
                  <p>A model answer is written by Claude during grading.</p>
                  <p>Meanwhile, the full answer key (why each issue matters and how to fix it) is shown inline in the code on the right.</p>
                </div>
              ))}
            {tab === 'coach' && (
              <ChatPanel
                settings={settings}
                assessment={assessment}
                comments={attempt.comments}
                grade={grade}
                mode="coach"
                suggestions={[
                  'Which important issues did I miss, and what clues should have tipped me off?',
                  'How could I have worded my comments better?',
                  'Explain the system design issue in this question as if I were asked about it in an interview.',
                  'Give me a checklist for this type of code review.',
                ]}
                onOpenSettings={onOpenSettings}
              />
            )}
          </div>
        </aside>
        <div className="divider static" />
        <main className="right-pane">
          <div className="file-bar">
            <div className="file-tabs" role="tablist">
              {assessment.files.map((f) => {
                const missed = assessment.issues.filter((i) => i.file === f.name && (statusOf[i.id] ?? 'missed') === 'missed').length;
                return (
                  <button key={f.name} role="tab" className={f.name === activeFile ? 'active' : ''} onClick={() => setActiveFile(f.name)}>
                    <span className="py-icon">py</span>
                    {f.name}
                    {missed > 0 && showKey && <span className="count bad">{missed} missed</span>}
                  </button>
                );
              })}
            </div>
            <div className="spacer" />
            {assessment.kind === 'pr' && (
              <select value={viewMode} onChange={(e) => setViewMode(e.target.value as 'unified' | 'split')} aria-label="Diff view">
                <option value="unified">Unified view</option>
                <option value="split">Split view</option>
              </select>
            )}
            <label className="check inline">
              <input type="checkbox" checked={showKey} onChange={(e) => setShowKey(e.target.checked)} />
              <span>Show answer key</span>
            </label>
          </div>
          <div className="code-scroll">
            <CodeView
              key={file.name}
              file={file}
              viewMode={viewMode}
              comments={attempt.comments.filter((c) => c.file === file.name)}
              readOnly
              pending={null}
              setPending={() => undefined}
              onAdd={() => undefined}
              onUpdate={() => undefined}
              onDelete={() => undefined}
              issues={showKey ? assessment.issues.filter((i) => i.file === file.name).map((i) => ({ ...i, status: statusOf[i.id] ?? 'missed' })) : []}
              grade={grade}
            />
          </div>
        </main>
      </div>
    </div>
  );
}
