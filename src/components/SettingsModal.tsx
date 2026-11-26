import { useState } from 'react';
import { MODELS } from '../lib/claude';
import type { Settings } from '../types';

interface Props {
  settings: Settings;
  onSave: (s: Settings) => void;
  onClose: () => void;
}

export function SettingsModal({ settings, onSave, onClose }: Props) {
  const [s, setS] = useState(settings);
  const [show, setShow] = useState(false);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Settings">
        <h2>Settings</h2>
        <label className="field">
          <span>Anthropic API key</span>
          <div className="row">
            <input
              type={show ? 'text' : 'password'}
              value={s.apiKey}
              placeholder="sk-ant-..."
              autoComplete="off"
              onChange={(e) => setS({ ...s, apiKey: e.target.value.trim() })}
            />
            <button className="btn ghost" onClick={() => setShow(!show)}>
              {show ? 'Hide' : 'Show'}
            </button>
          </div>
          <small className="muted">
            Stored only in this browser (localStorage) and sent directly to api.anthropic.com. Get a key at console.anthropic.com. Without a key,
            reviews are scored offline by matching comment locations against the answer key.
          </small>
        </label>
        <label className="field">
          <span>Model</span>
          <select value={s.model} onChange={(e) => setS({ ...s, model: e.target.value })}>
            {MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Grading effort</span>
          <select value={s.effort} onChange={(e) => setS({ ...s, effort: e.target.value as Settings['effort'] })}>
            <option value="low">Low (fastest)</option>
            <option value="medium">Medium</option>
            <option value="high">High (recommended)</option>
            <option value="xhigh">Extra high</option>
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={s.enforceTimer} onChange={(e) => setS({ ...s, enforceTimer: e.target.checked })} />
          <span>Enforce time limit (auto-submit when the timer reaches 0, like the real test)</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={s.allowHints} onChange={(e) => setS({ ...s, allowHints: e.target.checked })} />
          <span>Practice mode: allow "Ask for a hint" during an assessment (not available in a real test)</span>
        </label>
        <div className="modal-foot">
          <button className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn primary"
            onClick={() => {
              onSave(s);
              onClose();
            }}
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
