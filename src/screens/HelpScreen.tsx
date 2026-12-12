import { useCallback, useEffect, useState } from 'react';
import { Copy, FolderOpen, RefreshCw } from 'lucide-react';
import { api, isTauri } from '@/lib/tauri';
import { playSound } from '@/lib/sound';
import { useAppStore } from '@/store/useAppStore';
import { Button } from '@/components/ui/Button';
import type { HardwareInfo, LogEntry } from '@/types';

export function HelpScreen({ hardware }: { hardware: HardwareInfo | null }) {
  const addToast = useAppStore((s) => s.addToast);
  const [logs, setLogs] = useState<LogEntry[]>([]);

  const loadLogs = useCallback(async () => {
    if (!isTauri()) return;
    try {
      const entries = await api.getLogs();
      setLogs(entries.slice(-80).reverse());
    } catch {
      setLogs([]);
    }
  }, []);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const handleCopyDiagnostics = async () => {
    const lines = [
      `System: ${hardware?.cpu_name ?? 'Unknown'} | RAM ${hardware?.ram_gb ?? 0} GB`,
      `GPU: ${hardware?.gpu_name ?? 'None'}`,
      '--- Recent Logs ---',
      ...logs.slice(0, 30).map((l) => `[${l.timestamp}] ${l.level} (${l.stage}): ${l.message}`),
    ];
    await navigator.clipboard.writeText(lines.join('\n'));
    playSound('activate');
    addToast({ type: 'success', title: 'Diagnostics copied' });
  };

  return (
    <div className="mx-auto max-w-[860px] px-8 py-9 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[29px] font-semibold tracking-[-0.015em] text-primary">
          Help &amp; Diagnostics
        </h1>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => void handleCopyDiagnostics()}>
            <Copy className="h-3.5 w-3.5" />
            <span>Copy diagnostics</span>
          </Button>
          <Button variant="secondary" size="sm" onClick={() => void api.openLogsFolder()}>
            <FolderOpen className="h-3.5 w-3.5" />
            <span>Open logs folder</span>
          </Button>
        </div>
      </div>

      {/* System Summary */}
      {hardware && (
        <section className="rounded-[10px] border border-border bg-surface px-5 py-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-[13.5px]">
          <div>
            <div className="text-muted">Processor</div>
            <div className="mt-0.5 font-medium text-primary truncate">{hardware.cpu_name}</div>
          </div>
          <div>
            <div className="text-muted">Graphics</div>
            <div className="mt-0.5 font-medium text-primary truncate">
              {hardware.gpu_name
                ? `${hardware.gpu_name} (${hardware.vram_gb.toFixed(1)} GB)`
                : 'CPU mode'}
            </div>
          </div>
          <div>
            <div className="text-muted">Memory &amp; Storage</div>
            <div className="mt-0.5 font-medium text-primary tabular-nums">
              {hardware.ram_gb.toFixed(0)} GB RAM · {hardware.disk_free_gb.toFixed(1)} GB free
            </div>
          </div>
        </section>
      )}

      {/* Technical Logs */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[18px] font-semibold text-primary">Diagnostic logs</h2>
          <Button variant="ghost" size="sm" onClick={() => void loadLogs()}>
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </Button>
        </div>

        <div className="max-h-[420px] overflow-y-auto rounded-[10px] border border-border bg-surface divide-y divide-border font-mono text-[12.5px]">
          {logs.length === 0 ? (
            <div className="p-5 font-sans text-[14px] text-secondary">No log entries yet.</div>
          ) : (
            logs.map((entry, idx) => (
              <div key={`${entry.timestamp}-${idx}`} className="px-4 py-2.5 flex gap-3">
                <span
                  className={`shrink-0 font-semibold ${
                    entry.level === 'ERROR'
                      ? 'text-danger'
                      : entry.level === 'WARN'
                        ? 'text-warning'
                        : 'text-muted'
                  }`}
                >
                  {entry.level}
                </span>
                <span className="shrink-0 text-secondary">[{entry.stage}]</span>
                <span className="flex-1 break-all text-primary">{entry.message}</span>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
