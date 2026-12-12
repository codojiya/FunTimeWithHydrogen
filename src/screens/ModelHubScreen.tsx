import { useEffect, useState } from 'react';
import {
  Download,
  Pause,
  X,
  Check,
  KeyRound,
  AlertCircle,
} from 'lucide-react';
import * as Tooltip from '@radix-ui/react-tooltip';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Badge';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { api, isTauri } from '@/lib/tauri';
import { useAppStore } from '@/store/useAppStore';
import type { HardwareInfo, ModelEntry } from '@/types';

export function ModelHubScreen({
  models,
  hardware,
  onRefresh,
}: {
  models: ModelEntry[];
  hardware: HardwareInfo | null;
  onRefresh: () => void;
}) {
  const addToast = useAppStore((s) => s.addToast);
  const setScreen = useAppStore((s) => s.setScreen);
  const [hfToken, setHfToken] = useState('');
  const [hasToken, setHasToken] = useState(false);

  useEffect(() => {
    if (isTauri()) {
      api.hasHfToken().then(setHasToken).catch(() => {});
    }
  }, []);

  const sections: { key: ModelEntry['category']; title: string }[] = [
    { key: 'speech', title: 'Speech to text (Whisper)' },
    { key: 'diarization', title: 'Speaker detection (Pyannote)' },
    { key: 'summary', title: 'Summary LLM (Optional — requires Ollama)' },
  ];

  const handleSaveToken = async () => {
    if (!hfToken.trim()) return;
    await api.saveHfToken(hfToken);
    setHasToken(true);
    setHfToken('');
    addToast({ type: 'success', title: 'Hugging Face token saved in Credential Manager' });
  };

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="text-[24px] font-semibold text-primary">Models</h1>
          <p className="text-[13px] text-secondary mt-0.5">
            Download once and run locally. Change your download drive in{' '}
            <button
              type="button"
              onClick={() => setScreen('settings')}
              className="text-accent hover:underline"
            >
              Settings → Storage
            </button>
            .
          </p>
        </div>
        {hardware && (
          <Chip tone="neutral">
            {hardware.tier} · {hardware.gpu_name ?? 'CPU'}
          </Chip>
        )}
      </header>

      {sections.map((sec) => {
        const list = models.filter((m) => m.category === sec.key);
        return (
          <section key={sec.key} className="space-y-3">
            <h2 className="text-[15px] font-semibold text-primary">{sec.title}</h2>

            {sec.key === 'diarization' && (
              <div className="p-3.5 rounded-lg bg-surface border border-border flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-[13px] text-secondary">
                  <KeyRound className="w-4 h-4 text-muted shrink-0" />
                  <span>
                    {hasToken
                      ? 'Hugging Face token stored in Windows Credential Manager.'
                      : 'Optional: Pyannote 3.1 requires a free Hugging Face token with license accepted.'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="password"
                    value={hfToken}
                    onChange={(e) => setHfToken(e.target.value)}
                    placeholder="hf_..."
                    aria-label="Hugging Face token"
                    className="h-8 px-3 rounded-md bg-canvas border border-border-strong text-[13px] text-primary w-48 font-mono"
                  />
                  <Button size="sm" variant="secondary" onClick={handleSaveToken}>
                    Save token
                  </Button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {list.map((model) => (
                <Card
                  key={model.id}
                  className={`p-4 flex flex-col justify-between gap-4 ${
                    model.active ? 'border-l-2 border-l-accent' : ''
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-[14px] font-semibold text-primary">
                        {model.display_name}
                      </h3>
                      {model.recommended && (
                        <Tooltip.Root>
                          <Tooltip.Trigger asChild>
                            <span>
                              <Chip tone="accent">Recommended</Chip>
                            </span>
                          </Tooltip.Trigger>
                          <Tooltip.Portal>
                            <Tooltip.Content className="z-50 rounded-md bg-elevated border border-border px-3 py-1.5 text-[12px] text-primary shadow-md max-w-xs">
                              {hardware?.recommendation_reason ?? 'Recommended for your PC hardware.'}
                            </Tooltip.Content>
                          </Tooltip.Portal>
                        </Tooltip.Root>
                      )}
                    </div>

                    <p className="text-[12.5px] text-secondary leading-relaxed">
                      {model.description}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[11.5px] text-muted tabular-nums">
                      <span>{model.disk_size_mb} MB</span>
                      <span>RAM {model.min_ram_gb} GB+</span>
                      {model.min_vram_gb > 0 && <span>VRAM {model.min_vram_gb} GB+</span>}
                      <span>EN / HI</span>
                    </div>
                  </div>

                  <div>
                    {model.status === 'downloading' ? (
                      <div className="space-y-2">
                        <ProgressBar
                          percent={model.progress_percent}
                          label={`${model.progress_percent.toFixed(0)}% · ${model.speed_mbps.toFixed(1)} Mbps`}
                          eta={
                            model.eta_seconds != null
                              ? `${model.eta_seconds}s`
                              : null
                          }
                        />
                        <div className="flex justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={async () => {
                              await api.pauseModelDownload(model.id);
                              onRefresh();
                            }}
                          >
                            <Pause className="w-3.5 h-3.5" />
                            Pause
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={async () => {
                              await api.cancelModelDownload(model.id);
                              onRefresh();
                            }}
                          >
                            <X className="w-3.5 h-3.5" />
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : model.status === 'installed' ? (
                      <div className="flex items-center justify-between">
                        <Chip tone="success">
                          <Check className="w-3 h-3" />
                          Installed
                        </Chip>
                        {model.active ? (
                          <Chip tone="accent">Active</Chip>
                        ) : (
                          model.category !== 'diarization' && (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={async () => {
                                await api.setActiveModel(model.id);
                                onRefresh();
                                addToast({ type: 'success', title: `Active model set to ${model.display_name}` });
                              }}
                            >
                              Use this
                            </Button>
                          )
                        )}
                      </div>
                    ) : model.status === 'failed' ? (
                      <Button
                        size="sm"
                        variant="danger"
                        className="w-full"
                        onClick={() => api.downloadModel(model.id)}
                      >
                        <AlertCircle className="w-4 h-4" />
                        Retry download
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="secondary"
                        className="w-full"
                        onClick={async () => {
                          if (!isTauri()) return;
                          await api.downloadModel(model.id);
                          onRefresh();
                        }}
                      >
                        <Download className="w-4 h-4" />
                        Download
                      </Button>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
