import { create } from 'zustand';
import type { ScreenId, ThemeMode, ProcessingProgressEvent, Segment } from '@/types';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}

interface AppState {
  screen: ScreenId;
  theme: ThemeMode;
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

export const useAppStore = create<AppState>((set) => ({
  screen: 'home',
  theme: 'dark',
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
    document.documentElement.setAttribute('data-theme', theme);
    set({ theme });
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
