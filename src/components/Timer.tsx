import { useEffect, useState } from 'react';

interface Props {
  startedAt: number;
  limitMin: number;
  onExpire: () => void;
  enforce: boolean;
}

function fmt(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function Timer({ startedAt, limitMin, onExpire, enforce }: Props) {
  const [now, setNow] = useState(Date.now());
  const remaining = startedAt + limitMin * 60_000 - now;

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (enforce && remaining <= 0) onExpire();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enforce, remaining <= 0]);

  const low = remaining < 5 * 60_000;
  return (
    <div className={`timer ${low ? 'low' : ''}`} title="Time remaining">
      <span className="clock">◷</span>
      {remaining > 0 ? fmt(remaining) : enforce ? '00:00' : `+${fmt(-remaining)}`}
      <span className="muted small">{remaining > 0 ? ' left' : ' overtime'}</span>
    </div>
  );
}
