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
import { humanizeError } from '@/lib/format';
import { playSound } from '@/lib/sound';
import { applyResolvedTheme, useAppStore } from '@/store/useAppStore';
import type {
  AppSettings,
  HardwareInfo,
  Job,
  ModelEntry,
  ProcessingProgressEvent,
  Segment,
  StackItem,
  ThemeMode,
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
  const setReduceMotion = useAppStore((s) => s.setReduceMotion);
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
      const nextTheme: ThemeMode =
        s.theme === 'light' || s.theme === 'system' ? s.theme : 'dark';
      setTheme(nextTheme);
      setReduceMotion(Boolean(s.reduce_motion));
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
  }, [setScreen, setTheme, setReduceMotion, setActiveDownloadsCount]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  // Keep 'system' theme synced with OS preference changes
  useEffect(() => {
    if (theme !== 'system' || typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyResolvedTheme('system');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [theme]);

  useEffect(() => {
    if (!isTauri()) return;
    let disposed = false;
    const unlisteners: Array<() => void> = [];
    const register = <T,>(event: string, handler: (ev: { payload: T }) => void) => {
      void listen<T>(event, handler).then((u) => {
        if (disposed) {
          u();
        } else {
          unlisteners.push(u);
        }
      });
    };

    register<ProcessingProgressEvent>('job-progress', (ev) => {
      setProcessingProgress(ev.payload);
    });

    register<Segment>('job-segment', (ev) => {
      appendLiveSegment(ev.payload);
    });

    register<string>('job-done', () => {
      setProcessingJobId(null);
      playSound('complete');
      void refreshAll();
      addToast({ type: 'success', title: 'Transcription ready' });
    });

    register<{ job_id: string; error: string }>('job-failed', (ev) => {
      setProcessingJobId(null);
      playSound('error');
      void refreshAll();
      addToast({
        type: 'error',
        title: "Couldn't finish transcription",
        description: humanizeError(ev.payload.error),
      });
    });

    register<string>('job-cancelled', () => {
      setProcessingJobId(null);
      void refreshAll();
      addToast({ type: 'info', title: 'Transcription stopped' });
    });

    register<{ job_id: string; message: string }>('job-warning', (ev) => {
      addToast({
        type: 'info',
        title: 'Processing notice',
        description: ev.payload.message,
      });
    });

    register<{
      model_id: string;
      percent: number;
      speed_mbps: number;
      eta_seconds: number | null;
    }>('model-download-progress', (ev) => {
      const p = ev.payload;
      setModels((prev) =>
        prev.map((m) =>
          m.id === p.model_id
            ? {
                ...m,
                status: 'downloading',
                progress_percent: p.percent,
                speed_mbps: p.speed_mbps,
                eta_seconds: p.eta_seconds,
              }
            : m
        )
      );
    });

    register<string>('model-download-done', () => {
      playSound('download');
      void refreshAll();
      addToast({ type: 'success', title: 'Model ready' });
    });

    register<{ model_id: string; error: string }>('model-download-error', (ev) => {
      playSound('error');
      void refreshAll();
      addToast({
        type: 'error',
        title: 'Download interrupted',
        description: ev.payload.error,
      });
    });

    register<string>('external-link', () => {
      playSound('link-accepted');
      void refreshAll();
      addToast({ type: 'info', title: 'Link added from browser' });
    });

    register<string>('clipboard-link', (ev) => {
      void api
        .addLinksToStack(ev.payload, 'clipboard')
        .then((res) => {
          if (res.added.length > 0) {
            playSound('link-accepted');
            void refreshAll();
            addToast({ type: 'info', title: 'Link added from clipboard' });
          }
        })
        .catch(() => {});
    });

    return () => {
      disposed = true;
      for (const u of unlisteners) u();
    };
  }, [
    refreshAll,
    setProcessingJobId,
    setProcessingProgress,
    appendLiveSegment,
    addToast,
  ]);

  if (screen === 'welcome') {
    return (
      <>
        <WelcomeScreen
          hardware={hardware}
          models={models}
          settings={settings}
          onComplete={() => void refreshAll()}
        />
        <ToastContainer />
      </>
    );
  }

  return (
    <>
      <AppShell jobs={jobs}>
        {screen === 'home' && (
          <HomeScreen jobs={jobs} stackItems={stackItems} onRefresh={() => void refreshAll()} />
        )}
        {screen === 'processing' && (
          <ProcessingScreen
            jobs={jobs}
            stackItems={stackItems}
            settings={settings}
            onRefresh={() => void refreshAll()}
          />
        )}
        {screen === 'job' && <JobViewScreen onRefresh={() => void refreshAll()} />}
        {screen === 'library' && (
          <LibraryScreen jobs={jobs} onRefresh={() => void refreshAll()} />
        )}
        {screen === 'calendar' && (
          <CalendarScreen jobs={jobs} onRefresh={() => void refreshAll()} />
        )}
        {screen === 'models' && (
          <ModelHubScreen
            models={models}
            hardware={hardware}
            onRefresh={() => void refreshAll()}
          />
        )}
        {screen === 'settings' && (
          <SettingsScreen
            settings={settings}
            hardware={hardware}
            onSettingsSaved={(next) => setSettings(next)}
          />
        )}
        {screen === 'help' && <HelpScreen hardware={hardware} />}
      </AppShell>
      <ToastContainer />
    </>
  );
}

export default function App() {
  return <AppContent />;
}
