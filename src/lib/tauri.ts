import { invoke } from '@tauri-apps/api/core';
import type {
  AppSettings,
  BrowserStatus,
  CalendarDaySummary,
  HardwareInfo,
  Job,
  JobDetail,
  LogEntry,
  ModelEntry,
  ParsedLink,
  StackItem,
} from '@/types';

export const isTauri = (): boolean =>
  typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

async function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!isTauri()) {
    throw new Error(`Tauri runtime unavailable for command: ${cmd}`);
  }
  return invoke<T>(cmd, args);
}

export const api = {
  // Hardware & onboarding
  detectHardware: () => call<HardwareInfo>('detect_hardware'),

  // Settings
  getSettings: () => call<AppSettings>('get_settings'),
  saveSettings: (settings: AppSettings) => call<void>('save_settings', { settings }),

  // Links & Stack
  parseLinksFromText: (text: string) =>
    call<ParsedLink[]>('parse_links_from_text', { text }),
  getStackItems: () => call<StackItem[]>('get_stack_items'),
  addLinksToStack: (text: string, source: StackItem['source']) =>
    call<{ added: StackItem[]; duplicates: string[]; invalid: ParsedLink[] }>(
      'add_links_to_stack',
      { text, source }
    ),
  removeStackItem: (id: string) => call<void>('remove_stack_item', { id }),
  reorderStackItem: (id: string, newPosition: number) =>
    call<void>('reorder_stack_item', { id, newPosition }),
  moveStackItemToFront: (id: string) => call<void>('move_stack_item_to_front', { id }),
  clearStack: () => call<void>('clear_stack'),

  // Jobs & Processing
  startSingleLink: (url: string) => call<Job>('start_single_link', { url }),
  processAllStack: () => call<Job[]>('process_all_stack'),
  cancelJob: (jobId: string, skipOnly: boolean) =>
    call<void>('cancel_job', { jobId, skipOnly }),
  retryJobSummary: (jobId: string) => call<void>('retry_job_summary', { jobId }),
  getJobs: (params?: { search?: string; platform?: string; language?: string; sort?: string }) =>
    call<Job[]>('get_jobs', params ?? {}),
  getJobDetail: (jobId: string) => call<JobDetail>('get_job_detail', { jobId }),
  deleteJobs: (jobIds: string[], deleteFiles = true) =>
    call<void>('delete_jobs', { jobIds, deleteFiles }),
  renameJob: (jobId: string, title: string) =>
    call<void>('rename_job', { jobId, title }),
  openJobFolder: (folderPath: string) => call<void>('open_job_folder', { folderPath }),
  getCalendarSummary: (year: number, month: number) =>
    call<CalendarDaySummary[]>('get_calendar_summary', { year, month }),

  // Speakers
  renameSpeaker: (jobId: string, speakerId: string, displayName: string) =>
    call<void>('rename_speaker', { jobId, speakerId, displayName }),
  mergeSpeakers: (jobId: string, sourceSpeakerId: string, targetSpeakerId: string) =>
    call<void>('merge_speakers', { jobId, sourceSpeakerId, targetSpeakerId }),
  reassignSegmentSpeaker: (jobId: string, segmentId: number, speakerId: string) =>
    call<void>('reassign_segment_speaker', { jobId, segmentId, speakerId }),

  // Models
  getModels: () => call<ModelEntry[]>('get_models'),
  downloadModel: (modelId: string) => call<void>('download_model', { modelId }),
  pauseModelDownload: (modelId: string) => call<void>('pause_model_download', { modelId }),
  cancelModelDownload: (modelId: string) => call<void>('cancel_model_download', { modelId }),
  setActiveModel: (modelId: string) => call<void>('set_active_model', { modelId }),
  deleteModel: (modelId: string) => call<void>('delete_model', { modelId }),
  checkOllamaStatus: () => call<{ running: boolean; models: string[] }>('check_ollama_status'),

  // Credentials
  saveHfToken: (token: string) => call<void>('save_hf_token', { token }),
  hasHfToken: () => call<boolean>('has_hf_token'),
  clearHfToken: () => call<void>('clear_hf_token'),

  // Browser native messaging
  getBrowserStatuses: () => call<BrowserStatus[]>('get_browser_statuses'),
  connectBrowser: (browser: 'chrome' | 'edge' | 'brave', extensionId: string) =>
    call<void>('connect_browser', { browser, extensionId }),
  disconnectBrowser: (browser: 'chrome' | 'edge' | 'brave') =>
    call<void>('disconnect_browser', { browser }),

  // Logs & Privacy
  getLogs: () => call<LogEntry[]>('get_logs'),
  openLogsFolder: () => call<void>('open_logs_folder'),
  deleteAllData: () => call<void>('delete_all_data'),
  openExternalUrl: (url: string) => call<void>('open_external_url', { url }),

  // Managed Runtime
  getRuntimeStatus: () =>
    call<{
      runtime_dir: string;
      engine_ready: boolean;
      ffmpeg_ready: boolean;
      engine_python_path: string | null;
      ffmpeg_path: string | null;
    }>('get_runtime_status'),
  provisionRuntime: (componentId: string) =>
    call<void>('provision_runtime', { componentId }),
};
