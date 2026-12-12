import { useEffect, useState } from 'react';
import * as Switch from '@radix-ui/react-switch';
import { open } from '@tauri-apps/plugin-dialog';
import { ShieldCheck, Trash2, Globe, Check, FolderOpen } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Badge';
import { ConfirmDeleteAllModal } from '@/components/ui/Dialog';
import { api, isTauri } from '@/lib/tauri';
import { useAppStore } from '@/store/useAppStore';
import type { AppSettings, BrowserStatus } from '@/types';

type SectionId =
  | 'transcription'
  | 'summary'
  | 'speakers'
  | 'storage'
  | 'browser'
  | 'privacy'
  | 'appearance'
  | 'about';

const SECTIONS: { id: SectionId; label: string }[] = [
  { id: 'transcription', label: 'Transcription' },
  { id: 'summary', label: 'Summary' },
  { id: 'speakers', label: 'Speakers' },
  { id: 'storage', label: 'Storage' },
  { id: 'browser', label: 'Browser' },
  { id: 'privacy', label: 'Privacy' },
  { id: 'appearance', label: 'Appearance' },
  { id: 'about', label: 'About' },
];

export function SettingsScreen({
  settings,
  onSave,
}: {
  settings: AppSettings;
  onSave: (updated: AppSettings) => Promise<void>;
}) {
  const [section, setSection] = useState<SectionId>('transcription');
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [browsers, setBrowsers] = useState<BrowserStatus[]>([]);
  const [extensionId, setExtensionId] = useState('');
  const [deleteModal, setDeleteModal] = useState(false);

  const addToast = useAppStore((s) => s.addToast);
  const setTheme = useAppStore((s) => s.setTheme);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  useEffect(() => {
    if (section === 'browser' && isTauri()) {
      api.getBrowserStatuses().then(setBrowsers).catch(() => {});
    }
  }, [section]);

  const update = async (patch: Partial<AppSettings>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    if (patch.theme) {
      setTheme(patch.theme);
    }
    await onSave(next);
    addToast({ type: 'success', title: 'Settings saved' });
  };

  const pickFolder = async (field: 'output_folder' | 'models_folder') => {
    if (!isTauri()) return;
    const chosen = await open({
      directory: true,
      multiple: false,
      defaultPath: draft[field] || undefined,
      title: field === 'models_folder' ? 'Select Models Folder' : 'Select Transcripts Output Folder',
    });
    if (typeof chosen === 'string' && chosen.trim()) {
      await update({ [field]: chosen.trim() });
    }
  };

  const pickCookiesFile = async () => {
    if (!isTauri()) return;
    const chosen = await open({
      directory: false,
      multiple: false,
      filters: [{ name: 'Cookies file', extensions: ['txt'] }],
      title: 'Select Instagram cookies.txt file',
    });
    if (typeof chosen === 'string' && chosen.trim()) {
      await update({ instagram_cookies_file: chosen.trim() });
    }
  };

  return (
    <div className="flex h-full">
      <aside className="w-52 shrink-0 bg-sidebar border-r border-border p-3 space-y-0.5">
        <h1 className="text-[14px] font-semibold text-primary px-2.5 pb-2">Settings</h1>
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSection(s.id)}
            className={`w-full text-left px-2.5 h-8 rounded-md text-[13px] font-medium transition-colors ${
              section === s.id
                ? 'bg-selected text-primary'
                : 'text-secondary hover:text-primary hover:bg-hover'
            }`}
          >
            {s.label}
          </button>
        ))}
      </aside>

      <div className="flex-1 overflow-y-auto p-6 max-w-3xl space-y-6">
        {section === 'transcription' && (
          <Card className="p-5 space-y-5">
            <h2 className="text-[16px] font-semibold text-primary">Transcription</h2>

            <SettingRow
              title="Default language"
              desc="Auto detects English, Hindi, and Hinglish automatically."
            >
              <select
                value={draft.language}
                onChange={(e) =>
                  update({ language: e.target.value as AppSettings['language'] })
                }
                className="h-9 px-3 rounded-md bg-canvas border border-border-strong text-[13px] text-primary"
              >
                <option value="auto">Auto (English / Hindi / Hinglish)</option>
                <option value="en">English</option>
                <option value="hi">Hindi</option>
              </select>
            </SettingRow>

            <SettingRow
              title="Compute device"
              desc="Use NVIDIA CUDA GPU when available or force CPU."
            >
              <select
                value={draft.compute_device}
                onChange={(e) =>
                  update({ compute_device: e.target.value as AppSettings['compute_device'] })
                }
                className="h-9 px-3 rounded-md bg-canvas border border-border-strong text-[13px] text-primary"
              >
                <option value="auto">Auto (Recommended)</option>
                <option value="cuda">NVIDIA CUDA</option>
                <option value="cpu">CPU Only</option>
              </select>
            </SettingRow>

            <SettingRow
              title="Clipboard watcher"
              desc="Reads text only when enabled. Never sends clipboard contents anywhere."
            >
              <ToggleSwitch
                checked={draft.clipboard_watcher}
                onCheckedChange={(v) => update({ clipboard_watcher: v })}
                label="Toggle clipboard watcher"
              />
            </SettingRow>
          </Card>
        )}

        {section === 'summary' && (
          <Card className="p-5 space-y-5">
            <h2 className="text-[16px] font-semibold text-primary">Summary (Ollama)</h2>

            <SettingRow
              title="Enable local summary"
              desc="Optional. Turn off if you only want transcripts to paste into ChatGPT/Claude."
            >
              <ToggleSwitch
                checked={draft.summary_enabled}
                onCheckedChange={(v) => update({ summary_enabled: v })}
                label="Toggle local summary"
              />
            </SettingRow>

            <div className="space-y-2">
              <div className="text-[13px] font-medium text-primary">Summary prompt</div>
              <textarea
                rows={4}
                value={draft.summary_prompt}
                onChange={(e) => setDraft({ ...draft, summary_prompt: e.target.value })}
                onBlur={() => update({ summary_prompt: draft.summary_prompt })}
                className="w-full p-3 rounded-md bg-canvas border border-border-strong text-[13px] text-primary"
              />
            </div>
          </Card>
        )}

        {section === 'speakers' && (
          <Card className="p-5 space-y-5">
            <h2 className="text-[16px] font-semibold text-primary">Speaker Diarization</h2>
            <SettingRow
              title="Enable speaker detection"
              desc="Label speakers as Person A, Person B, Person C using Pyannote 3.1."
            >
              <ToggleSwitch
                checked={draft.diarization_enabled}
                onCheckedChange={(v) => update({ diarization_enabled: v })}
                label="Toggle speaker detection"
              />
            </SettingRow>
          </Card>
        )}

        {section === 'storage' && (
          <Card className="p-5 space-y-5">
            <h2 className="text-[16px] font-semibold text-primary">Storage &amp; Drives</h2>

            <div className="space-y-1.5">
              <div className="text-[13px] font-medium text-primary">Models download folder</div>
              <p className="text-[12px] text-muted">
                Choose any drive (e.g., D: or E:) for Whisper models so C: drive stays free.
              </p>
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={draft.models_folder}
                  onChange={(e) => setDraft({ ...draft, models_folder: e.target.value })}
                  onBlur={() => update({ models_folder: draft.models_folder })}
                  className="flex-1 h-9 px-3 rounded-md bg-canvas border border-border-strong text-[13px] text-primary font-mono"
                />
                <Button variant="secondary" onClick={() => pickFolder('models_folder')}>
                  <FolderOpen className="w-4 h-4" />
                  Browse...
                </Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[13px] font-medium text-primary">Transcripts output folder</div>
              <p className="text-[12px] text-muted">
                Where finished transcripts, summaries, and subtitles are saved.
              </p>
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={draft.output_folder}
                  onChange={(e) => setDraft({ ...draft, output_folder: e.target.value })}
                  onBlur={() => update({ output_folder: draft.output_folder })}
                  className="flex-1 h-9 px-3 rounded-md bg-canvas border border-border-strong text-[13px] text-primary font-mono"
                />
                <Button variant="secondary" onClick={() => pickFolder('output_folder')}>
                  <FolderOpen className="w-4 h-4" />
                  Browse...
                </Button>
              </div>
            </div>

            <SettingRow
              title="Keep original downloaded media"
              desc="Off by default to save disk space after audio normalization."
            >
              <ToggleSwitch
                checked={draft.keep_originals}
                onCheckedChange={(v) => update({ keep_originals: v })}
                label="Keep original media"
              />
            </SettingRow>

            <SettingRow
              title="Instagram cookie source"
              desc="Firefox works directly. Chrome/Edge/Brave on Windows require cookies.txt below due to DPAPI encryption."
            >
              <select
                value={draft.instagram_cookie_source}
                onChange={(e) =>
                  update({
                    instagram_cookie_source: e.target.value as AppSettings['instagram_cookie_source'],
                  })
                }
                className="h-9 px-3 rounded-md bg-canvas border border-border-strong text-[13px] text-primary"
              >
                <option value="none">None (Public only)</option>
                <option value="firefox">Firefox (Recommended)</option>
                <option value="chrome">Chrome</option>
                <option value="edge">Edge</option>
                <option value="brave">Brave</option>
              </select>
            </SettingRow>

            <div className="space-y-1.5">
              <div className="text-[13px] font-medium text-primary">
                Instagram cookies.txt file (Recommended for Chrome/Edge/Brave)
              </div>
              <p className="text-[12px] text-muted">
                Export once using a browser extension like &ldquo;Get cookies.txt LOCALLY&rdquo;. Never locks while browser is open.
              </p>
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={draft.instagram_cookies_file}
                  onChange={(e) => setDraft({ ...draft, instagram_cookies_file: e.target.value })}
                  onBlur={() => update({ instagram_cookies_file: draft.instagram_cookies_file })}
                  placeholder="Optional: E:\path\to\cookies.txt"
                  className="flex-1 h-9 px-3 rounded-md bg-canvas border border-border-strong text-[13px] text-primary font-mono"
                />
                <Button variant="secondary" onClick={pickCookiesFile}>
                  <FolderOpen className="w-4 h-4" />
                  Browse...
                </Button>
              </div>
            </div>
          </Card>
        )}

        {section === 'browser' && (
          <Card className="p-5 space-y-4">
            <h2 className="text-[16px] font-semibold text-primary">Connect Browsers</h2>
            <p className="text-[13px] text-secondary">
              Load the unpacked extension from the <code className="text-primary">extension/</code> folder in Developer Mode, paste its Extension ID below, and connect your browser.
            </p>
            <input
              type="text"
              value={extensionId}
              onChange={(e) => setExtensionId(e.target.value)}
              placeholder="Extension ID (32 characters from chrome://extensions)"
              className="w-full h-9 px-3 rounded-md bg-canvas border border-border-strong text-[13px] text-primary font-mono"
            />
            <div className="space-y-2">
              {browsers.map((b) => (
                <div
                  key={b.browser}
                  className="flex items-center justify-between p-3 rounded-lg bg-canvas border border-border"
                >
                  <div className="flex items-center gap-2.5">
                    <Globe className="w-4 h-4 text-accent" />
                    <span className="capitalize font-medium text-primary text-[13px]">
                      {b.browser}
                    </span>
                    {b.connected && (
                      <Chip tone="success">
                        <Check className="w-3 h-3" /> Connected
                      </Chip>
                    )}
                  </div>
                  {b.connected ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={async () => {
                        await api.disconnectBrowser(b.browser);
                        setBrowsers(await api.getBrowserStatuses());
                      }}
                    >
                      Disconnect
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      onClick={async () => {
                        await api.connectBrowser(b.browser, extensionId);
                        setBrowsers(await api.getBrowserStatuses());
                      }}
                    >
                      Connect
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </Card>
        )}

        {section === 'privacy' && (
          <div className="space-y-5">
            <Card className="p-5 space-y-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-success" />
                <h2 className="text-[16px] font-semibold text-primary">Network Activity</h2>
              </div>
              <p className="text-[13px] text-secondary">
                Zero telemetry, zero cloud AI, zero analytics. Only the connections below are ever made:
              </p>
              <div className="divide-y divide-border border border-border rounded-lg bg-canvas">
                {[
                  ['YouTube & Instagram', 'Media download via yt-dlp when you submit a link'],
                  ['Hugging Face', 'One-time model downloads in Model Hub'],
                  ['Ollama (127.0.0.1:11434)', 'Local only — AI summarization on your PC'],
                  ['GitHub Releases', 'Optional update check (can be disabled)'],
                ].map(([name, desc]) => (
                  <div key={name} className="flex items-center justify-between p-3 gap-4">
                    <div>
                      <div className="text-[13px] font-medium text-primary">{name}</div>
                      <div className="text-[12px] text-muted">{desc}</div>
                    </div>
                    <Chip tone="success">Local / User-initiated</Chip>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="p-5 border-danger/40 space-y-3">
              <h3 className="text-[15px] font-semibold text-danger">Danger Zone</h3>
              <p className="text-[13px] text-secondary">
                Delete your local database, all transcripts, and downloaded models.
              </p>
              <Button variant="danger" onClick={() => setDeleteModal(true)}>
                <Trash2 className="w-4 h-4" />
                Delete all data
              </Button>
            </Card>
          </div>
        )}

        {section === 'appearance' && (
          <Card className="p-5 space-y-5">
            <h2 className="text-[16px] font-semibold text-primary">Appearance</h2>
            <SettingRow title="Theme" desc="Switch between Dark and Light mode.">
              <select
                value={draft.theme}
                onChange={(e) =>
                  update({ theme: e.target.value as AppSettings['theme'] })
                }
                className="h-9 px-3 rounded-md bg-canvas border border-border-strong text-[13px] text-primary"
              >
                <option value="dark">Dark</option>
                <option value="light">Light</option>
              </select>
            </SettingRow>
            <SettingRow
              title="Reduce motion"
              desc="Minimize animations across all screens."
            >
              <ToggleSwitch
                checked={draft.reduce_motion}
                onCheckedChange={(v) => update({ reduce_motion: v })}
                label="Reduce motion"
              />
            </SettingRow>
          </Card>
        )}

        {section === 'about' && (
          <Card className="p-5 space-y-3">
            <h2 className="text-[16px] font-semibold text-primary">Video Transcriber v0.1.0</h2>
            <p className="text-[13px] text-secondary">
              Built with Tauri 2, React, Rust, faster-whisper, pyannote.audio, and Ollama.
            </p>
            <p className="text-[12px] text-muted">
              Process only content you own or have permission to use. Speaker labels are not identity.
            </p>
          </Card>
        )}
      </div>

      <ConfirmDeleteAllModal
        open={deleteModal}
        onOpenChange={setDeleteModal}
        onConfirm={async () => {
          await api.deleteAllData();
          addToast({ type: 'info', title: 'All local data deleted' });
        }}
      />
    </div>
  );
}

function SettingRow({
  title,
  desc,
  children,
}: {
  title: string;
  desc: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <div className="text-[13.5px] font-medium text-primary">{title}</div>
        <div className="text-[12px] text-muted">{desc}</div>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function ToggleSwitch({
  checked,
  onCheckedChange,
  label,
}: {
  checked: boolean;
  onCheckedChange: (val: boolean) => void;
  label: string;
}) {
  return (
    <Switch.Root
      checked={checked}
      onCheckedChange={onCheckedChange}
      aria-label={label}
      className="w-10 h-5 rounded-full bg-canvas border border-border-strong data-[state=checked]:bg-accent data-[state=checked]:border-accent transition-colors relative"
    >
      <Switch.Thumb className="block w-3.5 h-3.5 rounded-full bg-white transition-transform translate-x-0.5 data-[state=checked]:translate-x-[21px]" />
    </Switch.Root>
  );
}
