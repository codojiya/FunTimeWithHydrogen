import { useEffect, useMemo, useState } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import {
  Copy,
  Check,
  ExternalLink,
  FolderOpen,
  Search,
  RefreshCw,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PlatformChip, Chip } from '@/components/ui/Badge';
import { AvatarStack, SpeakerAvatar } from '@/components/ui/Avatar';
import { Skeleton } from '@/components/ui/EmptyState';
import { api, isTauri } from '@/lib/tauri';
import { useAppStore } from '@/store/useAppStore';
import type { JobDetail } from '@/types';

export function JobViewScreen() {
  const activeJobId = useAppStore((s) => s.activeJobId);
  const addToast = useAppStore((s) => s.addToast);

  const [detail, setDetail] = useState<JobDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [copied, setCopied] = useState(false);
  const [editingSpeakerId, setEditingSpeakerId] = useState<string | null>(null);
  const [speakerDraft, setSpeakerDraft] = useState('');

  const loadDetail = async () => {
    if (!activeJobId || !isTauri()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await api.getJobDetail(activeJobId);
      setDetail(data);
    } catch (e) {
      addToast({ type: 'error', title: 'Failed to load job', description: String(e) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDetail();
  }, [activeJobId]);

  const filteredSegments = useMemo(() => {
    if (!detail) return [];
    const q = search.trim().toLowerCase();
    if (!q) return detail.segments;
    return detail.segments.filter(
      (s) =>
        s.text.toLowerCase().includes(q) ||
        s.speaker_label.toLowerCase().includes(q)
    );
  }, [detail, search]);

  const handleCopyAiReady = async () => {
    if (!detail) return;
    await navigator.clipboard.writeText(detail.ai_ready_txt);
    setCopied(true);
    addToast({ type: 'success', title: 'Copied AI-Ready text to clipboard' });
    setTimeout(() => setCopied(false), 2000);
  };

  const handleRenameSpeaker = async (speakerId: string) => {
    if (!detail || !speakerDraft.trim()) return;
    await api.renameSpeaker(detail.job.id, speakerId, speakerDraft.trim());
    setEditingSpeakerId(null);
    await loadDetail();
    addToast({ type: 'success', title: 'Speaker renamed and outputs updated' });
  };

  if (loading) {
    return (
      <div className="p-6 max-w-5xl mx-auto space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="p-6 max-w-5xl mx-auto text-secondary">
        Select a transcript from Home or Library.
      </div>
    );
  }

  const totalTalk = detail.speakers.reduce((acc, s) => acc + s.talk_seconds, 0) || 1;

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <PlatformChip
              platform={detail.job.platform === 'instagram' ? 'instagram' : 'youtube'}
            />
            <Chip>{detail.job.language.toUpperCase()}</Chip>
            <Chip>{detail.speakers.length} speaker(s)</Chip>
            <Chip>{Math.round(detail.job.duration_seconds / 60)} min</Chip>
          </div>
          <h1 className="text-[20px] font-bold text-primary devanagari">
            {detail.job.title}
          </h1>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => api.openJobFolder(detail.job.folder_path)}
        >
          <FolderOpen className="w-4 h-4" />
          Open folder
        </Button>
      </Card>

      {/* Understated Segmented Tabs */}
      <Tabs.Root defaultValue="transcript" className="space-y-4">
        <Tabs.List className="inline-flex items-center gap-1 p-1 rounded-lg bg-sidebar border border-border">
          {['transcript', 'summary', 'speakers', 'ai-ready'].map((tab) => (
            <Tabs.Trigger
              key={tab}
              value={tab}
              className="px-3.5 py-1.5 rounded-md text-[13px] font-medium capitalize text-secondary data-[state=active]:bg-selected data-[state=active]:text-primary transition-colors"
            >
              {tab.replace('-', ' ')}
            </Tabs.Trigger>
          ))}
        </Tabs.List>

        {/* Transcript Tab */}
        <Tabs.Content value="transcript" className="space-y-3">
          <div className="flex items-center gap-2 bg-card border border-border rounded-lg px-3 h-10">
            <Search className="w-4 h-4 text-muted" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search inside transcript..."
              aria-label="Search inside transcript"
              className="flex-1 bg-transparent border-0 text-[13px] text-primary focus:outline-none"
            />
          </div>

          <Card className="p-4 max-h-[540px] overflow-y-auto space-y-3">
            {filteredSegments.length === 0 ? (
              <p className="text-[13px] text-muted text-center py-6">
                No matching segments.
              </p>
            ) : (
              filteredSegments.map((seg) => (
                <div
                  key={seg.id}
                  className="flex items-start gap-3 p-2.5 rounded-lg hover:bg-elevated/50 transition-colors"
                >
                  <SpeakerAvatar name={seg.speaker_label} size="sm" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 text-[12px]">
                      <span className="font-semibold text-primary">
                        {seg.speaker_label}
                      </span>
                      <span className="text-muted">
                        {new Date(seg.start_seconds * 1000).toISOString().slice(11, 19)}
                      </span>
                    </div>
                    <p className="text-[14px] text-secondary mt-0.5 devanagari max-w-[72ch]">
                      {seg.text}
                    </p>
                  </div>
                </div>
              ))
            )}
          </Card>
        </Tabs.Content>

        {/* Summary Tab */}
        <Tabs.Content value="summary" className="space-y-3">
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-primary">Local AI Summary</h2>
              {detail.job.summary_status === 'pending' && (
                <Button
                  size="sm"
                  onClick={async () => {
                    try {
                      await api.retryJobSummary(detail.job.id);
                      await loadDetail();
                      addToast({ type: 'success', title: 'Summary generated' });
                    } catch (e) {
                      addToast({ type: 'error', title: 'Ollama error', description: String(e) });
                    }
                  }}
                >
                  <RefreshCw className="w-4 h-4" />
                  Retry summary
                </Button>
              )}
            </div>
            <div className="whitespace-pre-wrap text-[14px] text-secondary leading-relaxed devanagari">
              {detail.summary_md || 'Summary is pending. Make sure Ollama is running and click Retry summary.'}
            </div>
          </Card>
        </Tabs.Content>

        {/* Speakers Tab */}
        <Tabs.Content value="speakers" className="space-y-4">
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Users className="w-5 h-5 text-accent" />
                <span className="text-[15px] font-semibold text-primary">
                  Detected speakers
                </span>
              </div>
              <AvatarStack names={detail.speakers.map((s) => s.display_name)} />
            </div>

            <div className="space-y-3">
              {detail.speakers.map((sp, idx) => {
                const pct = Math.round((sp.talk_seconds / totalTalk) * 100);
                return (
                  <div
                    key={sp.id}
                    className="p-3 rounded-xl bg-elevated/50 border border-border flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <SpeakerAvatar name={sp.display_name} index={idx} />
                      {editingSpeakerId === sp.id ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={speakerDraft}
                            onChange={(e) => setSpeakerDraft(e.target.value)}
                            className="h-8 px-2.5 rounded-lg bg-main border border-border text-[13px] text-primary"
                          />
                          <Button size="sm" onClick={() => handleRenameSpeaker(sp.id)}>
                            Save
                          </Button>
                        </div>
                      ) : (
                        <div>
                          <div className="text-[14px] font-semibold text-primary">
                            {sp.display_name}
                          </div>
                          <div className="text-[12px] text-muted">
                            {sp.segment_count} segments · {pct}% talk time
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setEditingSpeakerId(sp.id);
                          setSpeakerDraft(sp.display_name);
                        }}
                      >
                        Rename
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </Tabs.Content>

        {/* AI-Ready Tab */}
        <Tabs.Content value="ai-ready" className="space-y-4">
          <Card className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Button size="lg" onClick={handleCopyAiReady}>
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copied!' : 'Copy AI-Ready text'}
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => api.openExternalUrl('https://chatgpt.com')}
                >
                  Open ChatGPT <ExternalLink className="w-3.5 h-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => api.openExternalUrl('https://claude.ai')}
                >
                  Open Claude <ExternalLink className="w-3.5 h-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => api.openExternalUrl('https://grok.com')}
                >
                  Open Grok <ExternalLink className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>

            <pre className="p-4 rounded-xl bg-main border border-border text-[12px] text-secondary max-h-[420px] overflow-y-auto whitespace-pre-wrap devanagari">
              {detail.ai_ready_txt}
            </pre>
          </Card>
        </Tabs.Content>
      </Tabs.Root>
    </div>
  );
}
