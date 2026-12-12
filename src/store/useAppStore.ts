import { create } from 'zustand';
import type { ScreenId, ThemeMode, ProcessingProgressEvent, Segment } from '@/types';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}

export type TranscriptTextSize = 'sm' | 'md' | 'lg';

interface UiPrefs {
  soundEnabled: boolean;
  soundVolume: number;
  transcriptTextSize: TranscriptTextSize;
}

const PREFS_KEY = 'transcribo_ui_prefs_v1';

function loadUiPrefs(): UiPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UiPrefs>;
      return {
        soundEnabled: parsed.soundEnabled ?? true,
        soundVolume: typeof parsed.soundVolume === 'number' ? parsed.soundVolume : 0.65,
        transcriptTextSize: parsed.transcriptTextSize ?? 'md',
      };
    }
  } catch {
    // Ignore storage errors
  }
  return { soundEnabled: true, soundVolume: 0.65, transcriptTextSize: 'md' };
}

function saveUiPrefs(prefs: UiPrefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}

export function applyResolvedTheme(theme: ThemeMode): 'dark' | 'light' {
  const resolved: 'dark' | 'light' =
    theme === 'system'
      ? typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: light)').matches
        ? 'light'
        : 'dark'
      : theme;
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', resolved);
  }
  return resolved;
}

const initialPrefs = loadUiPrefs();

interface AppState {
  screen: ScreenId;
  theme: ThemeMode;
  reduceMotion: boolean;
  soundEnabled: boolean;
  soundVolume: number;
  transcriptTextSize: TranscriptTextSize;
  sidebarCollapsed: boolean;
  activeJobId: string | null;
  processingJobId: string | null;
  processingProgress: ProcessingProgressEvent | null;
  liveSegments: Segment[];
  stackOpen: boolean;
  toasts: ToastMessage[];
  activeDownloadsCount: number;

  setScreen: (screen: ScreenId) => void;
  setTheme: (theme: ThemeMode) => void;
  setReduceMotion: (reduce: boolean) => void;
  setSoundEnabled: (enabled: boolean) => void;
  setSoundVolume: (volume: number) => void;
  setTranscriptTextSize: (size: TranscriptTextSize) => void;
  toggleSidebar: () => void;
  setActiveJobId: (id: string | null) => void;
  setProcessingJobId: (id: string | null) => void;
  setProcessingProgress: (ev: ProcessingProgressEvent | null) => void;
  appendLiveSegment: (seg: Segment) => void;
  clearLiveSegments: () => void;
  setStackOpen: (open: boolean) => void;
  addToast: (toast: Omit<ToastMessage, 'id'>) => void;
  removeToast: (id: string) => void;
  setActiveDownloadsCount: (count: number) => void;
}

export const useAppStore = create<AppState>((set, get) => ({
  screen: 'home',
  theme: 'dark',
  reduceMotion: false,
  soundEnabled: initialPrefs.soundEnabled,
  soundVolume: initialPrefs.soundVolume,
  transcriptTextSize: initialPrefs.transcriptTextSize,
  sidebarCollapsed: false,
  activeJobId: null,
  processingJobId: null,
  processingProgress: null,
  liveSegments: [],
  stackOpen: false,
  toasts: [],
  activeDownloadsCount: 0,

  setScreen: (screen) => set({ screen }),
  setTheme: (theme) => {
    applyResolvedTheme(theme);
    set({ theme });
  },
  setReduceMotion: (reduceMotion) => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-reduce-motion', String(reduceMotion));
    }
    set({ reduceMotion });
  },
  setSoundEnabled: (soundEnabled) => {
    const s = get();
    saveUiPrefs({ soundEnabled, soundVolume: s.soundVolume, transcriptTextSize: s.transcriptTextSize });
    set({ soundEnabled });
  },
  setSoundVolume: (soundVolume) => {
    const clamped = Math.min(1, Math.max(0, soundVolume));
    const s = get();
    saveUiPrefs({ soundEnabled: s.soundEnabled, soundVolume: clamped, transcriptTextSize: s.transcriptTextSize });
    set({ soundVolume: clamped });
  },
  setTranscriptTextSize: (transcriptTextSize) => {
    const s = get();
    saveUiPrefs({ soundEnabled: s.soundEnabled, soundVolume: s.soundVolume, transcriptTextSize });
    set({ transcriptTextSize });
  },
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setActiveJobId: (activeJobId) => set({ activeJobId }),
  setProcessingJobId: (processingJobId) => set({ processingJobId }),
  setProcessingProgress: (processingProgress) => set({ processingProgress }),
  appendLiveSegment: (seg) =>
    set((s) => ({ liveSegments: [...s.liveSegments.slice(-200), seg] })),
  clearLiveSegments: () => set({ liveSegments: [] }),
  setStackOpen: (stackOpen) => set({ stackOpen }),
  addToast: (toast) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((s) => ({ toasts: [...s.toasts, { ...toast, id }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 3800);
  },
  removeToast: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  setActiveDownloadsCount: (activeDownloadsCount) => set({ activeDownloadsCount }),
}));
