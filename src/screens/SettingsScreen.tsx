import { useEffect, useState, type ReactNode } from 'react';
import { open } from '@tauri-apps/plugin-dialog';
import { FolderOpen, Trash2, Volume2 } from 'lucide-react';
import { api, isTauri } from '@/lib/tauri';
import { playSound } from '@/lib/sound';
import { useAppStore, type TranscriptTextSize } from '@/store/useAppStore';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/Dialog';
import { Switch } from '@/components/ui/Switch';
import type { AppSettings, BrowserStatus, HardwareInfo, ThemeMode } from '@/types';

type SettingsSection =
  | 'general'
  | 'transcription'
  | 'speakers'
  | 'summaries'
  | 'storage'
  | 'browser'
  | 'appearance'
  | 'privacy'
  | 'advanced'
  | 'about';

const SECTIONS: Array<{ id: SettingsSection; label: string }> = [
  { id: 'general', label: 'General' },
  { id: 'transcription', label: 'Transcription' },
  { id: 'speakers', label: 'Speakers' },
  { id: 'summaries', label: 'Summaries' },
  { id: 'storage', label: 'Storage' },
  { id: 'browser', label: 'Browser integration' },
  { id: 'appearance', label: 'Appearance' },
  { id: 'privacy', label: 'Privacy' },
  { id: 'advanced', label: 'Advanced' },
  { id: 'about', label: 'About' },
];

function SettingRow({
  label,
  description,
  control,
}: {
  label: string;
  description?: string;
  control: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-6 py-3.5">
      <div className="min-w-0 flex-1">
        <div className="text-[15.5px] font-medium text-primary">{label}</div>
        {description && (
          <div className="mt-0.5 text-[13.5px] text-secondary leading-snug">{description}</div>
        )}
      </div>
      <div className="shrink-0">{control}</div>
    </div>
  );
}

export function SettingsScreen({
  settings,
  hardware,
  onSettingsSaved,
}: {
  settings: AppSettings;
  hardware: HardwareInfo | null;
  onSettingsSaved: (next: AppSettings) => void;
}) {
  const setScreen = useAppStore((s) => s.setScreen);
  const setTheme = useAppStore((s) => s.setTheme);
  const setReduceMotion = useAppStore((s) => s.setReduceMotion);
  const soundEnabled = useAppStore((s) => s.soundEnabled);
  const setSoundEnabled = useAppStore((s) => s.setSoundEnabled);
  const soundVolume = useAppStore((s) => s.soundVolume);
  const setSoundVolume = useAppStore((s) => s.setSoundVolume);
  const transcriptTextSize = useAppStore((s) => s.transcriptTextSize);
  const setTranscriptTextSize = useAppStore((s) => s.setTranscriptTextSize);
  const addToast = useAppStore((s) => s.addToast);

  const [section, setSection] = useState<SettingsSection>('general');
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [browsers, setBrowsers] = useState<BrowserStatus[]>([]);
  const [extIds, setExtIds] = useState<Record<string, string>>({
    chrome: '',
    edge: '',
    brave: '',
  });
  const [runtimeInfo, setRuntimeInfo] = useState<{
    runtime_dir: string;
    ffmpeg_path: string | null;
  } | null>(null);
  const [deleteAllOpen, setDeleteAllOpen] = useState(false);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  useEffect(() => {
    if (!isTauri()) return;
    void api.getBrowserStatuses().then(setBrowsers).catch(() => {});
    void api
      .getRuntimeStatus()
      .then((rt) => setRuntimeInfo({ runtime_dir: rt.runtime_dir, ffmpeg_path: rt.ffmpeg_path }))
      .catch(() => {});
  }, []);

  const updateSetting = async <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    const next = { ...draft, [key]: value };
    setDraft(next);
    if (key === 'theme') setTheme(value as ThemeMode);
    if (key === 'reduce_motion') setReduceMotion(Boolean(value));

    try {
      await api.saveSettings(next);
      onSettingsSaved(next);
    } catch (err) {
      addToast({ type: 'error', title: 'Could not save setting', description: String(err) });
    }
  };

  const pickFolder = async (key: 'output_folder' | 'models_folder') => {
    try {
      const selected = await open({ directory: true, multiple: false });
      if (typeof selected === 'string' && selected) {
        await updateSetting(key, selected);
        playSound('activate');
      }
    } catch {
      // Cancelled
    }
  };

  const pickCookiesFile = async () => {
    try {
      const selected = await open({
        multiple: false,
        filters: [{ name: 'Cookies file', extensions: ['txt'] }],
      });
      if (typeof selected === 'string' && selected) {
        await updateSetting('instagram_cookies_file', selected);
        playSound('activate');
      }
    } catch {
      // Cancelled
    }
  };

  return (
    <div className="mx-auto max-w-[960px] px-8 py-9 space-y-6">
      <h1 className="text-[29px] font-semibold tracking-[-0.015em] text-primary">Settings</h1>

      <div className="grid grid-cols-1 md:grid-cols-[210px_1fr] gap-8 items-start">
        {/* Category Navigation */}
        <nav aria-label="Settings categories" className="space-y-0.5">
          {SECTIONS.map((s) => {
            const active = section === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setSection(s.id)}
                className={`flex h-9 w-full items-center rounded-[8px] px-3 text-left text-[14px] font-medium transition-colors duration-100 ${
                  active
                    ? 'bg-selected text-primary'
                    : 'text-secondary hover:bg-hover hover:text-primary'
                }`}
              >
                {s.label}
              </button>
            );
          })}
        </nav>

        {/* Preferences Workspace */}
        <div className="min-w-0 rounded-[10px] border border-border bg-surface px-6 py-2 divide-y divide-border">
          {section === 'general' && (
            <>
              <SettingRow
                label="Watch clipboard for links"
                description="Offer to queue YouTube or Instagram links when copied."
                control={
                  <Switch
                    checked={draft.clipboard_watcher}
                    onCheckedChange={(v) => void updateSetting('clipboard_watcher', v)}
                    ariaLabel="Watch clipboard for links"
                  />
                }
              />
              <SettingRow
                label="Keep downloaded videos"
                description="Save the original video alongside your transcript."
                control={
                  <Switch
                    checked={draft.keep_originals}
                    onCheckedChange={(v) => void updateSetting('keep_originals', v)}
                    ariaLabel="Keep downloaded videos"
                  />
                }
              />
              <SettingRow
                label="Check for updates"
                description="Notify when a newer version is available."
                control={
                  <Switch
                    checked={draft.check_updates}
                    onCheckedChange={(v) => void updateSetting('check_updates', v)}
                    ariaLabel="Check for updates"
                  />
                }
              />
            </>
          )}

          {section === 'transcription' && (
            <>
              <SettingRow
                label="Speech language"
                description="Choose auto-detect or lock transcription to English or Hindi."
                control={
                  <select
                    value={draft.language}
                    onChange={(e) =>
                      void updateSetting('language', e.target.value as AppSettings['language'])
                    }
                    className="h-9 w-44 rounded-[8px] border border-border bg-canvas px-3 text-[13.5px] text-primary focus:border-accent focus:outline-none"
                  >
                    <option value="auto">Auto-detect</option>
                    <option value="en">English</option>
                    <option value="hi">Hindi</option>
                  </select>
                }
              />
              <SettingRow
                label="Quality vs. speed"
                description="Balanced works best for most videos."
                control={
                  <div className="inline-flex rounded-[8px] border border-border bg-canvas p-0.5">
                    {(['fast', 'balanced', 'accurate'] as const).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => void updateSetting('speed_profile', p)}
                        className={`rounded-[6px] px-3 py-1 text-[13px] font-medium capitalize transition-colors ${
                          draft.speed_profile === p
                            ? 'bg-selected text-primary'
                            : 'text-secondary hover:text-primary'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                }
              />
            </>
          )}

          {section === 'speakers' && (
            <SettingRow
              label="Identify speakers"
              description="Separate different voices into labeled speakers when available."
              control={
                <Switch
                  checked={draft.diarization_enabled}
                  onCheckedChange={(v) => void updateSetting('diarization_enabled', v)}
                  ariaLabel="Identify speakers"
                />
              }
            />
          )}

          {section === 'summaries' && (
            <>
              <SettingRow
                label="Generate local summaries"
                description="Create a structured summary after each transcription using Ollama."
                control={
                  <Switch
                    checked={draft.summary_enabled}
                    onCheckedChange={(v) => void updateSetting('summary_enabled', v)}
                    ariaLabel="Generate local summaries"
                  />
                }
              />
              <div className="py-4 space-y-2">
                <div className="text-[14.5px] font-medium text-primary">Custom summary prompt</div>
                <textarea
                  rows={3}
                  value={draft.summary_prompt}
                  onChange={(e) => setDraft({ ...draft, summary_prompt: e.target.value })}
                  onBlur={() => void updateSetting('summary_prompt', draft.summary_prompt)}
                  placeholder="Optional instructions for how summaries should be written..."
                  className="w-full rounded-[8px] border border-border bg-canvas p-3 text-[13.5px] text-primary placeholder:text-muted focus:border-accent focus:outline-none"
                />
              </div>
            </>
          )}

          {section === 'storage' && (
            <>
              <SettingRow
                label="Transcripts folder"
                description={draft.output_folder || 'Default Documents folder'}
                control={
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void pickFolder('output_folder')}
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    <span>Choose</span>
                  </Button>
                }
              />
              <SettingRow
                label="Models folder"
                description={draft.models_folder || 'Default application data folder'}
                control={
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void pickFolder('models_folder')}
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    <span>Choose</span>
                  </Button>
                }
              />
              <SettingRow
                label="Instagram browser cookies"
                description="Used only if an Instagram video requires login."
                control={
                  <select
                    value={draft.instagram_cookie_source}
                    onChange={(e) =>
                      void updateSetting(
                        'instagram_cookie_source',
                        e.target.value as AppSettings['instagram_cookie_source']
                      )
                    }
                    className="h-9 w-40 rounded-[8px] border border-border bg-canvas px-3 text-[13.5px] text-primary focus:border-accent focus:outline-none"
                  >
                    <option value="none">None</option>
                    <option value="chrome">Chrome</option>
                    <option value="edge">Edge</option>
                    <option value="brave">Brave</option>
                    <option value="firefox">Firefox</option>
                  </select>
                }
              />
              <SettingRow
                label="Instagram cookies file"
                description={draft.instagram_cookies_file || 'Optional exported cookies.txt file'}
                control={
                  <Button variant="secondary" size="sm" onClick={() => void pickCookiesFile()}>
                    Select file
                  </Button>
                }
              />
            </>
          )}

          {section === 'browser' && (
            <div className="py-4 space-y-4">
              <div className="text-[13.5px] text-secondary">
                Connect your browser extension to send YouTube and Instagram links directly to Transcribo.
              </div>
              {(['chrome', 'edge', 'brave'] as const).map((b) => {
                const status = browsers.find((x) => x.browser === b);
                const connected = status?.connected ?? false;
                return (
                  <div
                    key={b}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-border bg-canvas px-3.5 py-3"
                  >
                    <span className="text-[14.5px] font-medium capitalize text-primary">{b}</span>
                    <div className="flex items-center gap-2">
                      {!connected ? (
                        <>
                          <input
                            type="text"
                            value={extIds[b] ?? ''}
                            onChange={(e) =>
                              setExtIds((prev) => ({ ...prev, [b]: e.target.value }))
                            }
                            placeholder="Extension ID"
                            className="h-8 w-48 rounded-[6px] border border-border bg-surface px-2.5 text-[13px] text-primary focus:border-accent focus:outline-none"
                          />
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              const id = (extIds[b] ?? '').trim();
                              if (!id) return;
                              void api
                                .connectBrowser(b, id)
                                .then(() => api.getBrowserStatuses().then(setBrowsers))
                                .catch((err) =>
                                  addToast({ type: 'error', title: String(err) })
                                );
                            }}
                          >
                            Connect
                          </Button>
                        </>
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            void api
                              .disconnectBrowser(b)
                              .then(() => api.getBrowserStatuses().then(setBrowsers));
                          }}
                        >
                          Disconnect
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {section === 'appearance' && (
            <>
              <div className="py-4 space-y-3">
                <div className="text-[14.5px] font-medium text-primary">Theme</div>
                <div className="grid grid-cols-3 gap-3">
                  {(
                    [
                      { id: 'system', label: 'System', bg: 'linear-gradient(135deg, #FAF9F7 50%, #17181A 50%)' },
                      { id: 'light', label: 'Light', bg: '#FAF9F7' },
                      { id: 'dark', label: 'Dark', bg: '#17181A' },
                    ] as const
                  ).map((opt) => {
                    const active = draft.theme === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => void updateSetting('theme', opt.id)}
                        className={`rounded-[10px] border p-2.5 text-left transition-colors ${
                          active
                            ? 'border-accent bg-accent-subtle'
                            : 'border-border bg-canvas hover:bg-hover'
                        }`}
                      >
                        <div
                          className="h-12 w-full rounded-[6px] border border-border"
                          style={{ background: opt.bg }}
                        />
                        <div className="mt-2 text-[13.5px] font-medium text-primary">
                          {opt.label}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <SettingRow
                label="Transcript text size"
                description="Adjust reading size inside the transcript workspace."
                control={
                  <div className="inline-flex rounded-[8px] border border-border bg-canvas p-0.5">
                    {(
                      [
                        ['sm', 'Small'],
                        ['md', 'Medium'],
                        ['lg', 'Large'],
                      ] as Array<[TranscriptTextSize, string]>
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setTranscriptTextSize(id);
                          playSound('activate');
                        }}
                        className={`rounded-[6px] px-3 py-1 text-[13px] font-medium transition-colors ${
                          transcriptTextSize === id
                            ? 'bg-selected text-primary'
                            : 'text-secondary hover:text-primary'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                }
              />

              <SettingRow
                label="Interface sounds"
                description="Subtle audio feedback when transcriptions start or finish."
                control={
                  <Switch
                    checked={soundEnabled}
                    onCheckedChange={(v) => {
                      setSoundEnabled(v);
                      if (v) setTimeout(() => playSound('activate'), 20);
                    }}
                    ariaLabel="Interface sounds"
                  />
                }
              />

              {soundEnabled && (
                <SettingRow
                  label="Sound volume"
                  control={
                    <div className="flex items-center gap-2.5">
                      <div className="flex items-center gap-2 w-40">
                        <Volume2 className="h-4 w-4 text-muted shrink-0" />
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={soundVolume}
                          aria-label="Sound volume"
                          onChange={(e) => setSoundVolume(Number(e.target.value))}
                          onMouseUp={() => playSound('complete')}
                          className="w-full accent-[var(--accent)]"
                        />
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => playSound('complete')}
                      >
                        Preview
                      </Button>
                    </div>
                  }
                />
              )}

              <SettingRow
                label="Reduce motion"
                description="Minimize interface transitions and character movement."
                control={
                  <Switch
                    checked={draft.reduce_motion}
                    onCheckedChange={(v) => void updateSetting('reduce_motion', v)}
                    ariaLabel="Reduce motion"
                  />
                }
              />
            </>
          )}

          {section === 'privacy' && (
            <>
              <SettingRow
                label="Local processing"
                description="All speech recognition and speaker separation run locally on your computer."
                control={<span className="text-[13px] text-success font-medium">Active</span>}
              />
              <SettingRow
                label="Delete all application data"
                description="Remove all saved transcription history and settings from this computer."
                control={
                  <Button variant="danger" size="sm" onClick={() => setDeleteAllOpen(true)}>
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Clear all data</span>
                  </Button>
                }
              />
            </>
          )}

          {section === 'advanced' && (
            <>
              <SettingRow
                label="Processing device"
                description={
                  hardware?.gpu_name
                    ? `${hardware.gpu_name} (${hardware.vram_gb.toFixed(1)} GB VRAM)`
                    : hardware?.cpu_name || 'CPU'
                }
                control={
                  <select
                    value={draft.compute_device}
                    onChange={(e) =>
                      void updateSetting(
                        'compute_device',
                        e.target.value as AppSettings['compute_device']
                      )
                    }
                    className="h-9 w-40 rounded-[8px] border border-border bg-canvas px-3 text-[13.5px] text-primary focus:border-accent focus:outline-none"
                  >
                    <option value="auto">Automatic</option>
                    <option value="cuda">GPU (CUDA)</option>
                    <option value="cpu">CPU only</option>
                  </select>
                }
              />
              <SettingRow
                label="Runtime directory"
                description={runtimeInfo?.runtime_dir || 'Local application runtime'}
                control={
                  <Button variant="secondary" size="sm" onClick={() => setScreen('help')}>
                    Diagnostics
                  </Button>
                }
              />
              <SettingRow
                label="FFmpeg binary"
                description={runtimeInfo?.ffmpeg_path || 'Not detected'}
                control={
                  <Button variant="ghost" size="sm" onClick={() => void api.openLogsFolder()}>
                    Open logs
                  </Button>
                }
              />
            </>
          )}

          {section === 'about' && (
            <div className="py-5 space-y-2">
              <div className="text-[16px] font-semibold text-primary">Transcribo</div>
              <div className="text-[13.5px] text-secondary">Version 0.1.0</div>
              <p className="text-[13.5px] text-muted leading-relaxed">
                Local-first desktop transcription for YouTube and Instagram videos.
              </p>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={deleteAllOpen}
        onOpenChange={setDeleteAllOpen}
        title="Delete all data?"
        description="This removes all transcription history and resets your preferences. Downloaded models are kept."
        confirmLabel="Delete all"
        destructive
        onConfirm={() => {
          void api.deleteAllData().then(() => {
            playSound('delete');
            addToast({ type: 'success', title: 'Application data cleared' });
          });
        }}
      />
    </div>
  );
}
