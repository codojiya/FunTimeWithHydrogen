import { useEffect, useState } from 'react';
import { Cpu, HardDrive, MemoryStick, CheckCircle2, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Stepper } from '@/components/ui/Stepper';
import { Chip } from '@/components/ui/Badge';
import type { AppSettings, HardwareInfo } from '@/types';
import { api, isTauri } from '@/lib/tauri';
import { useAppStore } from '@/store/useAppStore';

export function WelcomeScreen({
  hardware,
  settings,
  onComplete,
}: {
  hardware: HardwareInfo | null;
  settings: AppSettings;
  onComplete: (updated: AppSettings) => void;
}) {
  const setScreen = useAppStore((s) => s.setScreen);
  const addToast = useAppStore((s) => s.addToast);
  const [step, setStep] = useState<'scan' | 'result' | 'install' | 'sample'>('scan');
  const [sampleUrl, setSampleUrl] = useState('https://www.youtube.com/watch?v=jNQXAC9IVRw');
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if (step === 'scan' && hardware) {
      const t = setTimeout(() => setStep('result'), 700);
      return () => clearTimeout(t);
    }
  }, [step, hardware]);

  const finishOnboarding = async (goTo: 'home' | 'models') => {
    const updated: AppSettings = {
      ...settings,
      speech_model: hardware?.recommended_speech ?? settings.speech_model,
      summary_model: hardware?.recommended_summary ?? settings.summary_model,
      onboarding_done: true,
    };
    if (isTauri()) {
      await api.saveSettings(updated);
    }
    onComplete(updated);
    setScreen(goTo);
  };

  const handleInstallRecommended = async () => {
    if (!hardware) return;
    setInstalling(true);
    try {
      if (isTauri()) {
        const rt = await api.getRuntimeStatus();
        if (!rt.ffmpeg_ready) {
          addToast({ type: 'info', title: 'Provisioning FFmpeg audio engine...' });
          await api.provisionRuntime('ffmpeg-win64');
        }
        await api.downloadModel(hardware.recommended_speech);
        addToast({
          type: 'info',
          title: `Downloading ${hardware.recommended_speech}`,
          description: 'Download continues in the background.',
        });
      }
      setStep('sample');
    } catch (e) {
      addToast({ type: 'error', title: 'Setup failed', description: String(e) });
    } finally {
      setInstalling(false);
    }
  };

  const handleTestSample = async () => {
    if (isTauri()) {
      const updated = { ...settings, onboarding_done: true };
      await api.saveSettings(updated);
      onComplete(updated);
      try {
        const job = await api.startSingleLink(sampleUrl);
        useAppStore.getState().setProcessingJobId(job.id);
        setScreen('processing');
      } catch (e) {
        addToast({ type: 'error', title: 'Could not start sample', description: String(e) });
        setScreen('home');
      }
    } else {
      setScreen('home');
    }
  };

  const steps = [
    { id: 'scan', label: 'Hardware scan', icon: <Cpu className="w-4 h-4" /> },
    { id: 'result', label: 'Recommendation', icon: <CheckCircle2 className="w-4 h-4" /> },
    { id: 'install', label: 'Models', icon: <HardDrive className="w-4 h-4" /> },
    { id: 'sample', label: 'Sample', icon: <ArrowRight className="w-4 h-4" /> },
  ];

  const order = ['scan', 'result', 'install', 'sample'];
  const completedIds = order.slice(0, order.indexOf(step));

  return (
    <div className="min-h-full flex items-center justify-center p-6 bg-canvas">
      <Card className="w-full max-w-xl overflow-hidden">
        <Stepper steps={steps} activeId={step} completedIds={completedIds} />

        <div className="p-6">
          {step === 'scan' && (
            <div className="space-y-4">
              <h1 className="text-[20px] font-semibold text-primary">Scanning hardware</h1>
              <p className="text-[13px] text-secondary">
                Checking GPU, RAM, and disk space to select models that fit your system.
              </p>
              <div className="space-y-2.5 pt-2 text-[13px] tabular-nums">
                <div className="flex items-center gap-2.5">
                  <Cpu className="w-4 h-4 text-success" />
                  <span>CPU: {hardware?.cpu_name ?? 'Detecting...'}</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <MemoryStick className="w-4 h-4 text-success" />
                  <span>RAM: {hardware ? `${hardware.ram_gb} GB` : 'Detecting...'}</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <HardDrive className="w-4 h-4 text-success" />
                  <span>Free disk: {hardware ? `${hardware.disk_free_gb} GB` : 'Detecting...'}</span>
                </div>
              </div>
            </div>
          )}

          {step === 'result' && hardware && (
            <div className="space-y-4">
              <Chip tone="accent">Recommended configuration</Chip>
              <h1 className="text-[20px] font-semibold text-primary">
                {hardware.gpu_name
                  ? `${hardware.gpu_name} (${hardware.vram_gb} GB VRAM)`
                  : 'CPU Mode'}
              </h1>
              <p className="text-[13px] text-secondary">{hardware.recommendation_reason}</p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="p-3.5 rounded-lg bg-canvas border border-border">
                  <div className="text-[11px] text-muted font-medium">Speech model</div>
                  <div className="text-[14px] font-semibold text-primary mt-0.5">
                    {hardware.recommended_speech}
                  </div>
                </div>
                <div className="p-3.5 rounded-lg bg-canvas border border-border">
                  <div className="text-[11px] text-muted font-medium">Summary model</div>
                  <div className="text-[14px] font-semibold text-primary mt-0.5">
                    {hardware.recommended_summary}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-3">
                <Button variant="ghost" onClick={() => finishOnboarding('models')}>
                  Choose manually
                </Button>
                <Button onClick={() => setStep('install')}>
                  Continue
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}

          {step === 'install' && hardware && (
            <div className="space-y-4">
              <h1 className="text-[20px] font-semibold text-primary">Download speech model</h1>
              <p className="text-[13px] text-secondary">
                Models are downloaded once and run locally. You can change your models folder anytime in Settings → Storage.
              </p>
              <div className="p-3 rounded-lg bg-canvas border border-border text-[12px] text-secondary">
                Process only content you own or have permission to transcribe. Speaker labels (Person A, B) are anonymous.
              </div>
              <div className="flex items-center justify-between pt-3">
                <Button variant="secondary" onClick={() => setStep('sample')}>
                  Skip for now
                </Button>
                <Button loading={installing} onClick={handleInstallRecommended}>
                  Install recommended
                </Button>
              </div>
            </div>
          )}

          {step === 'sample' && (
            <div className="space-y-4">
              <h1 className="text-[20px] font-semibold text-primary">Ready</h1>
              <p className="text-[13px] text-secondary">
                Test with a short public clip or open the workspace.
              </p>
              <input
                type="url"
                value={sampleUrl}
                onChange={(e) => setSampleUrl(e.target.value)}
                aria-label="Sample video URL"
                className="w-full h-9 px-3 rounded-md bg-canvas border border-border text-primary text-[13px]"
              />
              <div className="flex items-center justify-between pt-3">
                <Button variant="secondary" onClick={() => finishOnboarding('home')}>
                  Open workspace
                </Button>
                <Button onClick={handleTestSample}>
                  Transcribe sample
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
