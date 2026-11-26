import { useEffect, useRef, useState } from 'react';
import { chat, friendlyError, type ChatMessage } from '../lib/claude';
import { renderMarkdown } from '../lib/markdown';
import type { Assessment, GradeResult, ReviewComment, Settings } from '../types';

interface Props {
  settings: Settings;
  assessment: Assessment;
  comments: ReviewComment[];
  grade?: GradeResult;
  mode: 'coach' | 'hint';
  suggestions?: string[];
  onOpenSettings: () => void;
}

export function ChatPanel({ settings, assessment, comments, grade, mode, suggestions = [], onOpenSettings }: Props) {
  const [history, setHistory] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' });
  }, [history]);

  const send = async (text: string) => {
    if (!text.trim() || busy) return;
    setError('');
    const next: ChatMessage[] = [...history, { role: 'user', content: text.trim() }];
    setHistory([...next, { role: 'assistant', content: '' }]);
    setInput('');
    setBusy(true);
    try {
      let acc = '';
      await chat(settings, assessment, comments, grade, next, mode, (delta) => {
        acc += delta;
        setHistory([...next, { role: 'assistant', content: acc }]);
      });
    } catch (e) {
      setError(friendlyError(e));
      setHistory(next.slice(0, -1));
      setInput(text);
    } finally {
      setBusy(false);
    }
  };

  if (!settings.apiKey) {
    return (
      <div className="chat empty-chat">
        <p>{mode === 'coach' ? 'Ask Claude to explain issues, concepts, or how to improve.' : 'Get a small nudge from Claude.'}</p>
        <button className="btn primary" onClick={onOpenSettings}>
          Add API key
        </button>
      </div>
    );
  }

  return (
    <div className="chat">
      <div className="chat-log">
        {history.length === 0 && (
          <div className="chat-suggestions">
            {suggestions.map((s) => (
              <button key={s} className="chip" onClick={() => send(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
        {history.map((m, i) => (
          <div key={i} className={`msg ${m.role}`}>
            {m.role === 'assistant' ? (
              m.content ? (
                <div className="md" dangerouslySetInnerHTML={{ __html: renderMarkdown(m.content) }} />
              ) : (
                <span className="typing">Claude is thinking…</span>
              )
            ) : (
              <div>{m.content}</div>
            )}
          </div>
        ))}
        {error && <div className="error">{error}</div>}
        <div ref={endRef} />
      </div>
      <div className="chat-input">
        <textarea
          value={input}
          rows={2}
          placeholder={mode === 'coach' ? 'Ask about any issue, concept or your comments…' : 'Optional: what are you stuck on?'}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              send(input || (mode === 'hint' ? 'Give me a hint.' : ''));
            }
          }}
        />
        <button className="btn primary" disabled={busy} onClick={() => send(input || (mode === 'hint' ? 'Give me a hint.' : ''))}>
          {busy ? '…' : mode === 'hint' ? 'Hint' : 'Send'}
        </button>
      </div>
    </div>
  );
}
