import { useEffect, useState } from 'react';
import { FolderOpen, Copy, RefreshCw, HelpCircle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Badge';
import { api, isTauri } from '@/lib/tauri';
import { useAppStore } from '@/store/useAppStore';
import type { LogEntry } from '@/types';

export function HelpScreen() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const addToast = useAppStore((s) => s.addToast);

  const loadLogs = () => {
    if (isTauri()) {
      api.getLogs().then(setLogs).catch(() => {});
    }
  };

  useEffect(() => {
    loadLogs();
  }, []);

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <HelpCircle className="w-6 h-6 text-accent" />
          <h1 className="text-[24px] font-bold text-primary">Help &amp; Logs</h1>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={loadLogs}>
            <RefreshCw className="w-4 h-4" />
            Refresh
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => isTauri() && api.openLogsFolder()}
          >
            <FolderOpen className="w-4 h-4" />
            Open logs folder
          </Button>
        </div>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-4 space-y-1.5">
          <h2 className="text-[15px] font-semibold text-primary">1. Download Models</h2>
          <p className="text-[13px] text-secondary">
            Open Model Hub and download your recommended Whisper model. Start Ollama for AI summaries.
          </p>
        </Card>
        <Card className="p-4 space-y-1.5">
          <h2 className="text-[15px] font-semibold text-primary">2. Paste Links</h2>
          <p className="text-[13px] text-secondary">
            Copy any YouTube or Instagram link and press Ctrl+V on Home, or use the browser extension.
          </p>
        </Card>
        <Card className="p-4 space-y-1.5">
          <h2 className="text-[15px] font-semibold text-primary">3. Copy AI-Ready</h2>
          <p className="text-[13px] text-secondary">
            Open the finished job and click Copy AI-Ready text to paste into ChatGPT, Claude, or Grok.
          </p>
        </Card>
      </div>

      <Card className="p-5 space-y-3">
        <h2 className="text-[16px] font-semibold text-primary">Recent Logs</h2>
        {logs.length === 0 ? (
          <p className="text-[13px] text-muted py-4">No log entries recorded yet.</p>
        ) : (
          <div className="space-y-2 max-h-[420px] overflow-y-auto">
            {logs.map((log, i) => (
              <div
                key={`${log.timestamp}-${i}`}
                className="p-3 rounded-xl bg-elevated/50 border border-border flex items-start justify-between gap-3 text-[12px]"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <Chip
                      tone={
                        log.level === 'ERROR'
                          ? 'danger'
                          : log.level === 'WARN'
                          ? 'warning'
                          : 'neutral'
                      }
                    >
                      {log.level}
                    </Chip>
                    <span className="font-semibold text-primary">{log.stage}</span>
                    <span className="text-muted">{log.timestamp}</span>
                  </div>
                  <p className="text-secondary break-all">{log.message}</p>
                </div>
                <button
                  type="button"
                  aria-label="Copy error details"
                  onClick={() => {
                    navigator.clipboard.writeText(JSON.stringify(log, null, 2));
                    addToast({ type: 'success', title: 'Copied log entry' });
                  }}
                  className="p-1.5 rounded-lg text-muted hover:text-primary hover:bg-elevated shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
