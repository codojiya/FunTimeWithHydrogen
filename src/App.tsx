import { useCallback, useEffect, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import { AppShell } from '@/components/ui/AppShell';
import { ToastContainer } from '@/components/ui/Toast';
import { WelcomeScreen } from '@/screens/WelcomeScreen';
import { HomeScreen } from '@/screens/HomeScreen';
import { ProcessingScreen } from '@/screens/ProcessingScreen';
import { JobViewScreen } from '@/screens/JobViewScreen';
import { LibraryScreen } from '@/screens/LibraryScreen';
import { CalendarScreen } from '@/screens/CalendarScreen';
import { ModelHubScreen } from '@/screens/ModelHubScreen';
import { SettingsScreen } from '@/screens/SettingsScreen';
import { HelpScreen } from '@/screens/HelpScreen';
import { api, isTauri } from '@/lib/tauri';
import { useAppStore } from '@/store/useAppStore';
import type {
  AppSettings,
  HardwareInfo,
  Job,
  ModelEntry,
  ProcessingProgressEvent,
  Segment,
  StackItem,
} from '@/types';

const DEFAULT_SETTINGS: AppSettings = {
  speech_model: 'whisper-small',
  speed_profile: 'balanced',
  compute_device: 'auto',
  language: 'auto',
  diarization_enabled: true,
  summary_enabled: false,
  summary_model: 'qwen2.5:3b',
  summary_prompt: '',
  output_folder: '',
  models_folder: '',
  instagram_cookie_source: 'none',
  instagram_cookies_file: '',
  theme: 'dark',
  reduce_motion: false,
  keep_originals: false,
  clipboard_watcher: false,
  check_updates: true,
  onboarding_done: false,
};

function AppContent() {
  const screen = useAppStore((s) => s.screen);
  const setScreen = useAppStore((s) => s.setScreen);
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const setProcessingJobId = useAppStore((s) => s.setProcessingJobId);
  const setProcessingProgress = useAppStore((s) => s.setProcessingProgress);
  const appendLiveSegment = useAppStore((s) => s.appendLiveSegment);
  const setActiveDownloadsCount = useAppStore((s) => s.setActiveDownloadsCount);
  const addToast = useAppStore((s) => s.addToast);

  const [hardware, setHardware] = useState<HardwareInfo | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [stackItems, setStackItems] = useState<StackItem[]>([]);
  const [models, setModels] = useState<ModelEntry[]>([]);

  const refreshAll = useCallback(async () => {
    if (!isTauri()) return;
    try {
      const [hw, s, j, st, m] = await Promise.all([
        api.detectHardware(),
        api.getSettings(),
        api.getJobs(),
        api.getStackItems(),
        api.getModels(),
      ]);
      setHardware(hw);
      setSettings(s);
      setTheme(s.theme === 'light' ? 'light' : 'dark');
      setJobs(j);
      setStackItems(st);
      setModels(m);
      setActiveDownloadsCount(m.filter((x) => x.status === 'downloading').length);
      if (!s.onboarding_done) {
        setScreen('welcome');
      }
    } catch {
      // Ignore during initial mount
    }
  }, [setScreen, setTheme, setActiveDownloadsCount]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    if (!isTauri()) return;
    const unlisteners: Array<() => void> = [];

    listen<ProcessingProgressEvent>('job-progress', (ev) => {
      setProcessingProgress(ev.payload);
    }).then((u) => unlisteners.push(u));

    listen<Segment>('job-segment', (ev) => {
      appendLiveSegment(ev.payload);
    }).then((u) => unlisteners.push(u));

    listen<string>('job-done', () => {
      setProcessingJobId(null);
      refreshAll();
      addToast({ type: 'success', title: 'Transcription complete!' });
    }).then((u) => unlisteners.push(u));

    listen<{ job_id: string; error: string }>('job-failed', (ev) => {
      setProcessingJobId(null);
      refreshAll();
      addToast({
        type: 'error',
        title: 'Job failed',
        description: ev.payload.error,
      });
    }).then((u) => unlisteners.push(u));

    listen<string>('job-cancelled', () => {
      setProcessingJobId(null);
      refreshAll();
    }).then((u) => unlisteners.push(u));

    listen<{ job_id: string; message: string }>('job-warning', (ev) => {
      addToast({
        type: 'info',
        title: 'Processing notice',
        description: ev.payload.message,
      });
    }).then((u) => unlisteners.push(u));

    listen<string>('external-link', async (ev) => {
      await api.addLinksToStack(ev.payload, 'extension');
      refreshAll();
      setScreen('home');
      addToast({ type: 'info', title: 'Link received from browser' });
    }).then((u) => unlisteners.push(u));

    listen<string>('clipboard-link', async (ev) => {
      const res = await api.addLinksToStack(ev.payload, 'clipboard');
      refreshAll();
      if (res.added.length > 0) {
        addToast({ type: 'info', title: 'Added to stack from clipboard' });
      }
    }).then((u) => unlisteners.push(u));

    listen<{
      model_id: string;
      percent: number;
      speed_mbps: number;
      eta_seconds: number | null;
    }>('model-download-progress', (ev) => {
      const p = ev.payload;
      setModels((prev) => {
        const next = prev.map((m) =>
          m.id === p.model_id
            ? {
                ...m,
                status: 'downloading' as const,
                progress_percent: p.percent,
                speed_mbps: p.speed_mbps,
                eta_seconds: p.eta_seconds,
              }
            : m
        );
        setActiveDownloadsCount(next.filter((x) => x.status === 'downloading').length);
        return next;
      });
    }).then((u) => unlisteners.push(u));

    listen('model-download-done', () => {
      refreshAll();
      addToast({ type: 'success', title: 'Model installed' });
    }).then((u) => unlisteners.push(u));

    listen<{ model_id: string; error: string }>('model-download-error', (ev) => {
      refreshAll();
      addToast({
        type: 'error',
        title: `Download failed: ${ev.payload.model_id}`,
        description: ev.payload.error,
      });
    }).then((u) => unlisteners.push(u));

    return () => {
      unlisteners.forEach((u) => u());
    };
  }, [refreshAll, setProcessingProgress, appendLiveSegment, setActiveDownloadsCount, addToast, setScreen]);

  const handleToggleTheme = async () => {
    const next: 'dark' | 'light' = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    const updated: AppSettings = { ...settings, theme: next };
    setSettings(updated);
    if (isTauri()) {
      await api.saveSettings(updated);
    }
  };

  if (screen === 'welcome') {
    return (
      <>
        <WelcomeScreen
          hardware={hardware}
          settings={settings}
          onComplete={(updated) => setSettings(updated)}
        />
        <ToastContainer />
      </>
    );
  }

  return (
    <>
      <AppShell
        hardware={hardware}
        settings={settings}
        recentJobs={jobs}
        onToggleTheme={handleToggleTheme}
      >
        {screen === 'home' && (
          <HomeScreen
            recentJobs={jobs}
            stackItems={stackItems}
            onRefresh={refreshAll}
          />
        )}
        {screen === 'processing' && <ProcessingScreen jobs={jobs} />}
        {screen === 'job' && <JobViewScreen />}
        {screen === 'library' && <LibraryScreen jobs={jobs} onRefresh={refreshAll} />}
        {screen === 'calendar' && <CalendarScreen jobs={jobs} />}
        {screen === 'models' && (
          <ModelHubScreen
            models={models}
            hardware={hardware}
            onRefresh={refreshAll}
          />
        )}
        {screen === 'settings' && (
          <SettingsScreen
            settings={settings}
            onSave={async (updated) => {
              setSettings(updated);
              if (isTauri()) await api.saveSettings(updated);
            }}
          />
        )}
        {screen === 'help' && <HelpScreen />}
      </AppShell>
      <ToastContainer />
    </>
  );
}

export default function App() {
  return <AppContent />;
}
