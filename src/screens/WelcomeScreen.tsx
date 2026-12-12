import { useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { api, isTauri } from '@/lib/tauri';
import { playSound } from '@/lib/sound';
import { useAppStore } from '@/store/useAppStore';
import { CharacterPortrait } from '@/components/illustrations/Characters';
import { Button } from '@/components/ui/Button';
import type { AppSettings, HardwareInfo, ModelEntry } from '@/types';

export function WelcomeScreen({
  hardware,
  models,
  settings,
  onComplete,
}: {
  hardware: HardwareInfo | null;
  models: ModelEntry[];
  settings: AppSettings;
  onComplete: () => void;
}) {
  const setScreen = useAppStore((s) => s.setScreen);
  const addToast = useAppStore((s) => s.addToast);

  const [ffmpegReady, setFfmpegReady] = useState(true);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if (!isTauri()) return;
    void api
      .getRuntimeStatus()
      .then((rt) => setFfmpegReady(rt.ffmpeg_ready))
      .catch(() => {});
  }, []);

  const recId = hardware?.recommended_speech ?? 'whisper-small';
  const recModel = models.find((m) => m.id === recId) ?? models.find((m) => m.category === 'speech');
  const modelReady = recModel?.status === 'installed';

  const handleGetStarted = async () => {
    setInstalling(true);
    try {
      if (!ffmpegReady) {
        await api.provisionRuntime('ffmpeg-win64');
        setFfmpegReady(true);
      }
      if (recModel && recModel.status !== 'installed') {
        await api.downloadModel(recModel.id);
      }
      await api.saveSettings({
        ...settings,
        speech_model: recModel?.id ?? settings.speech_model,
        onboarding_done: true,
      });
      playSound('complete');
      onComplete();
      setScreen('home');
    } catch (err) {
      playSound('error');
      addToast({ type: 'error', title: 'Setup could not finish', description: String(err) });
    } finally {
      setInstalling(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-6 py-12">
      <div className="w-full max-w-[480px] rounded-[12px] border border-border bg-surface p-8 space-y-6">
        <div className="flex items-center gap-4">
          <CharacterPortrait variant={0} mood="happy" size={84} />
          <div>
            <p className="font-hand text-[24px] text-accent leading-none">Hey there!</p>
            <h1 className="mt-1 text-[28px] font-semibold tracking-[-0.015em] text-primary">
              Welcome to Transcribo
            </h1>
            <p className="mt-1 text-[14.5px] text-secondary">
              Everything runs privately on your computer.
            </p>
          </div>
        </div>

        <div className="divide-y divide-border rounded-[10px] border border-border bg-canvas px-4">
          <div className="flex items-center justify-between py-3 text-[14px]">
            <span className="text-primary">Audio tools</span>
            <span className={ffmpegReady ? 'text-success font-medium' : 'text-secondary'}>
              {ffmpegReady ? 'Ready' : 'Will be installed'}
            </span>
          </div>
          <div className="flex items-center justify-between py-3 text-[14px]">
            <span className="text-primary">
              {recModel?.display_name ?? 'Speech model'}
            </span>
            <span className={modelReady ? 'text-success font-medium' : 'text-secondary'}>
              {modelReady ? 'Installed' : 'Ready to download'}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={async () => {
              await api.saveSettings({ ...settings, onboarding_done: true });
              onComplete();
              setScreen('home');
            }}
            className="text-[13.5px] font-medium text-secondary hover:text-primary transition-colors"
          >
            Skip for now
          </button>
          <Button variant="primary" size="md" disabled={installing} onClick={() => void handleGetStarted()}>
            {installing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Setting up...</span>
              </>
            ) : (
              <>
                <Check className="h-4 w-4" />
                <span>Get started</span>
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
