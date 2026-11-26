import { useEffect, useState } from 'react';
import { getAssessment } from './assessments';
import { getAttempt, loadSettings, saveSettings } from './lib/storage';
import type { Settings } from './types';
import { Dashboard } from './components/Dashboard';
import { AssessmentPage } from './components/AssessmentPage';
import { ResultsPage } from './components/ResultsPage';
import { SettingsModal } from './components/SettingsModal';

function useHash(): [string, (h: string) => void] {
  const [hash, setHash] = useState(window.location.hash || '#/');
  useEffect(() => {
    const on = () => setHash(window.location.hash || '#/');
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return [hash, (h: string) => (window.location.hash = h)];
}

export default function App() {
  const [hash, navigate] = useHash();
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [showSettings, setShowSettings] = useState(false);

  const updateSettings = (s: Settings) => {
    setSettings(s);
    saveSettings(s);
  };
  const openSettings = () => setShowSettings(true);

  let page;
  const [, route, id] = hash.split('/');
  if (route === 'a' && id && getAssessment(id)) {
    page = <AssessmentPage key={id} assessment={getAssessment(id)!} settings={settings} onOpenSettings={openSettings} navigate={navigate} />;
  } else if (route === 'r' && id && getAttempt(id)) {
    const attempt = getAttempt(id)!;
    const assessment = getAssessment(attempt.assessmentId)!;
    page = <ResultsPage key={id} assessment={assessment} attempt={attempt} settings={settings} onOpenSettings={openSettings} navigate={navigate} />;
  } else {
    page = <Dashboard settings={settings} onOpenSettings={openSettings} navigate={navigate} />;
  }

  return (
    <>
      {page}
      {showSettings && <SettingsModal settings={settings} onSave={updateSettings} onClose={() => setShowSettings(false)} />}
    </>
  );
}
