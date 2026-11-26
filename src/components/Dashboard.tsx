import { useMemo, useState } from 'react';
import { assessments } from '../assessments';
import { deleteAttempt, loadAttempts, loadDraft } from '../lib/storage';
import type { Settings } from '../types';

interface Props {
  settings: Settings;
  onOpenSettings: () => void;
  navigate: (hash: string) => void;
}

export function Dashboard({ settings, onOpenSettings, navigate }: Props) {
  const [version, setVersion] = useState(0);
  const attempts = useMemo(() => loadAttempts().sort((a, b) => b.submittedAt - a.submittedAt), [version]);
  const [filter, setFilter] = useState<'All' | 'Easy' | 'Medium' | 'Hard'>('All');

  const shown = assessments.filter((a) => filter === 'All' || a.difficulty === filter);
  const completed = new Set(attempts.map((a) => a.assessmentId)).size;
  const avg = attempts.length ? Math.round(attempts.reduce((s, a) => s + (a.grade?.score ?? 0), 0) / attempts.length) : null;

  return (
    <div className="dash">
      <header className="dash-header">
        <div className="brand">
          <span className="logo">{'</>'}</span> ReviewRank
        </div>
        <div className="spacer" />
        <span className={`key-status ${settings.apiKey ? 'ok' : ''}`}>{settings.apiKey ? '● Claude connected' : '○ Offline grading'}</span>
        <button className="btn ghost on-dark" onClick={onOpenSettings}>
          ⚙ Settings
        </button>
      </header>

      <section className="dash-hero">
        <div>
          <h1>Code Review Assessments</h1>
          <p>
            Practice the HackerRank-style <strong>Code Review</strong> question: read a pull request or a few Python classes, then leave inline
            comments on bugs, edge cases, performance, security and design problems. You get scored against an expert answer key, with feedback
            from Claude.
          </p>
        </div>
        <div className="stats">
          <div>
            <strong>{completed}</strong>
            <span>of {assessments.length} attempted</span>
          </div>
          <div>
            <strong>{attempts.length}</strong>
            <span>submissions</span>
          </div>
          <div>
            <strong>{avg ?? '–'}</strong>
            <span>avg score</span>
          </div>
        </div>
      </section>

      <div className="filters">
        {(['All', 'Easy', 'Medium', 'Hard'] as const).map((f) => (
          <button key={f} className={`chip ${filter === f ? 'active' : ''}`} onClick={() => setFilter(f)}>
            {f}
          </button>
        ))}
      </div>

      <section className="cards">
        {shown.map((a) => {
          const mine = attempts.filter((t) => t.assessmentId === a.id);
          const best = mine.length ? Math.max(...mine.map((t) => t.grade?.score ?? 0)) : null;
          const draft = loadDraft(a.id);
          return (
            <article key={a.id} className="card">
              <div className="card-top">
                <span className="num">#{a.number}</span>
                <span className={`diff-pill d-${a.difficulty.toLowerCase()}`}>{a.difficulty}</span>
                <span className="kind-pill">{a.kind === 'pr' ? 'PR diff' : 'Code review'}</span>
                <div className="spacer" />
                {best !== null && <span className={`best ${best >= 75 ? 'good' : best >= 45 ? 'warn' : 'bad'}`}>Best {best}</span>}
              </div>
              <h2>{a.title}</h2>
              <div className="topics">
                {a.topics.map((t) => (
                  <span key={t} className="topic">
                    {t}
                  </span>
                ))}
              </div>
              <div className="card-meta muted small">
                {a.files.length} files · {a.files.reduce((s, f) => s + f.content.split('\n').length, 0)} lines · {a.timeLimitMin} min
              </div>
              <div className="card-actions">
                <button className="btn primary" onClick={() => navigate(`#/a/${a.id}`)}>
                  {draft ? `Resume (${draft.comments.length} comments)` : mine.length ? 'Retake' : 'Start'}
                </button>
                {mine[0] && (
                  <button className="btn ghost" onClick={() => navigate(`#/r/${mine[0].id}`)}>
                    Last result
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </section>

      {attempts.length > 0 && (
        <section className="history">
          <h2>History</h2>
          <table>
            <thead>
              <tr>
                <th>Assessment</th>
                <th>Submitted</th>
                <th>Comments</th>
                <th>Score</th>
                <th>Graded by</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {attempts.map((t) => {
                const a = assessments.find((x) => x.id === t.assessmentId);
                return (
                  <tr key={t.id}>
                    <td>{a?.title ?? t.assessmentId}</td>
                    <td>{new Date(t.submittedAt).toLocaleString()}</td>
                    <td>{t.comments.length}</td>
                    <td>
                      <strong>{t.grade?.score ?? '–'}</strong>
                    </td>
                    <td className="muted">{t.grade?.source === 'claude' ? 'Claude' : 'Offline'}</td>
                    <td className="row gap">
                      <button className="link" onClick={() => navigate(`#/r/${t.id}`)}>
                        View
                      </button>
                      <button
                        className="link danger"
                        onClick={() => {
                          if (window.confirm('Delete this attempt?')) {
                            deleteAttempt(t.id);
                            setVersion((v) => v + 1);
                          }
                        }}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}
      <footer className="dash-foot muted small">
        Tip: real assessments usually reward finding the high-severity correctness and security bugs first, then edge cases, then design. Explain
        what breaks, give a concrete input that triggers it, and suggest a fix.
      </footer>
    </div>
  );
}
