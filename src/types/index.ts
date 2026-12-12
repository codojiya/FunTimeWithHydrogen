export type ThemeMode = 'dark' | 'light' | 'system';

export type ScreenId =
  | 'welcome'
  | 'home'
  | 'processing'
  | 'job'
  | 'library'
  | 'calendar'
  | 'models'
  | 'settings'
  | 'help';

export type Platform = 'youtube' | 'instagram';

export type JobStatus = 'queued' | 'running' | 'done' | 'failed' | 'cancelled';

export type ProcessingStage =
  | 'download'
  | 'audio'
  | 'transcribe'
  | 'speakers'
  | 'summary'
  | 'save';

export interface ParsedLink {
  original: string;
  normalized: string | null;
  platform: Platform | null;
  canonical_id: string | null;
  valid: boolean;
  error: string | null;
}

export interface StackItem {
  id: string;
  url: string;
  canonical_id: string;
  platform: Platform;
  title: string | null;
  position: number;
  status: 'waiting' | 'ready' | 'duplicate' | 'invalid' | 'failed';
  source: 'paste' | 'clipboard' | 'extension' | 'drop';
  error_message: string | null;
  created_at: string;
}

export interface Job {
  id: string;
  canonical_id: string;
  url: string;
  platform: Platform;
  title: string;
  created_at: string;
  duration_seconds: number;
  language: string;
  speaker_count: number;
  status: JobStatus;
  stage: ProcessingStage;
  error_message: string | null;
  folder_path: string;
  models_used: string;
  summary_status: 'done' | 'pending' | 'skipped';
}

export interface Speaker {
  id: string;
  job_id: string;
  label: string;
  display_name: string;
  segment_count: number;
  talk_seconds: number;
}

export interface Segment {
  id: number;
  job_id: string;
  start_seconds: number;
  end_seconds: number;
  speaker_id: string | null;
  speaker_label: string;
  text: string;
}

export interface JobDetail {
  job: Job;
  speakers: Speaker[];
  segments: Segment[];
  summary_md: string;
  ai_ready_txt: string;
}

export interface HardwareInfo {
  cpu_name: string;
  ram_gb: number;
  disk_free_gb: number;
  gpu_name: string | null;
  vram_gb: number;
  tier: 'cpu-low' | 'gpu-4gb' | 'gpu-8gb';
  recommended_speech: string;
  recommended_summary: string;
  recommendation_reason: string;
}

export interface ModelFile {
  name: string;
  url: string;
  bytes: number;
  sha256: string;
  verify?: boolean;
}

export interface ModelEntry {
  id: string;
  category: 'speech' | 'diarization' | 'summary';
  display_name: string;
  description: string;
  source: {
    type: 'huggingface' | 'ollama';
    repo?: string;
    model?: string;
  };
  files: ModelFile[];
  requires_hf_token?: boolean;
  disk_size_mb: number;
  min_ram_gb: number;
  min_vram_gb: number;
  languages: string[];
  speed_rating: number;
  accuracy_rating: number;
  tier: string;
  // Runtime state populated by backend
  status: 'not_installed' | 'downloading' | 'installed' | 'failed';
  bytes_downloaded: number;
  progress_percent: number;
  speed_mbps: number;
  eta_seconds: number | null;
  error_message: string | null;
  recommended?: boolean;
  active?: boolean;
}

export interface AppSettings {
  speech_model: string;
  speed_profile: 'fast' | 'balanced' | 'accurate';
  compute_device: 'auto' | 'cuda' | 'cpu';
  language: 'auto' | 'en' | 'hi';
  diarization_enabled: boolean;
  summary_enabled: boolean;
  summary_model: string;
  summary_prompt: string;
  output_folder: string;
  models_folder: string;
  instagram_cookie_source: 'none' | 'chrome' | 'edge' | 'brave' | 'firefox';
  instagram_cookies_file: string;
  theme: ThemeMode;
  reduce_motion: boolean;
  keep_originals: boolean;
  clipboard_watcher: boolean;
  check_updates: boolean;
  onboarding_done: boolean;
}

export interface LogEntry {
  timestamp: string;
  level: 'INFO' | 'WARN' | 'ERROR';
  stage: string;
  message: string;
}

export interface CalendarDaySummary {
  date: string; // YYYY-MM-DD
  youtube_count: number;
  instagram_count: number;
}

export interface BrowserStatus {
  browser: 'chrome' | 'edge' | 'brave';
  connected: boolean;
  registry_path: string;
}

export interface ProcessingProgressEvent {
  job_id: string;
  stage: ProcessingStage;
  percent: number;
  eta_s: number | null;
  message?: string;
}
