import { useMemo, useState } from 'react';
import {
  Search,
  LayoutGrid,
  List,
  Trash2,
  FolderOpen,
  Library,
  Clock,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FilterPill, PlatformChip, Chip } from '@/components/ui/Badge';
import { AvatarStack } from '@/components/ui/Avatar';
import { EmptyState } from '@/components/ui/EmptyState';
import { api } from '@/lib/tauri';
import { useAppStore } from '@/store/useAppStore';
import type { Job } from '@/types';

export function LibraryScreen({
  jobs,
  onRefresh,
}: {
  jobs: Job[];
  onRefresh: () => void;
}) {
  const setActiveJobId = useAppStore((s) => s.setActiveJobId);
  const setScreen = useAppStore((s) => s.setScreen);
  const addToast = useAppStore((s) => s.addToast);

  const [search, setSearch] = useState('');
  const [platform, setPlatform] = useState<'all' | 'youtube' | 'instagram'>('all');
  const [lang, setLang] = useState<'all' | 'en' | 'hi'>('all');
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [selected, setSelected] = useState<string[]>([]);

  const filtered = useMemo(() => {
    return jobs.filter((j) => {
      if (platform !== 'all' && j.platform !== platform) return false;
      if (lang !== 'all' && j.language !== lang) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (
          !j.title.toLowerCase().includes(q) &&
          !j.canonical_id.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [jobs, platform, lang, search]);

  const toggleSelect = (id: string) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleBulkDelete = async () => {
    await api.deleteJobs(selected);
    setSelected([]);
    onRefresh();
    addToast({ type: 'success', title: 'Deleted selected transcripts' });
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6 pb-24">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[24px] font-bold text-primary">Library</h1>
        <div className="flex items-center gap-2">
          <Button
            variant={view === 'grid' ? 'primary' : 'secondary'}
            size="sm"
            aria-label="Grid view"
            onClick={() => setView('grid')}
          >
            <LayoutGrid className="w-4 h-4" />
          </Button>
          <Button
            variant={view === 'list' ? 'primary' : 'secondary'}
            size="sm"
            aria-label="List view"
            onClick={() => setView('list')}
          >
            <List className="w-4 h-4" />
          </Button>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 bg-surface border border-border-strong rounded-md px-3 h-9 w-full sm:w-80 focus-within:border-accent">
          <Search className="w-4 h-4 text-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search transcripts..."
            aria-label="Search transcripts"
            className="flex-1 bg-transparent border-0 text-[13px] text-primary focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <FilterPill active={platform === 'all'} onClick={() => setPlatform('all')}>
            All
          </FilterPill>
          <FilterPill active={platform === 'youtube'} onClick={() => setPlatform('youtube')}>
            YouTube
          </FilterPill>
          <FilterPill active={platform === 'instagram'} onClick={() => setPlatform('instagram')}>
            Instagram
          </FilterPill>
          <FilterPill active={lang === 'en'} onClick={() => setLang(lang === 'en' ? 'all' : 'en')}>
            English
          </FilterPill>
          <FilterPill active={lang === 'hi'} onClick={() => setLang(lang === 'hi' ? 'all' : 'hi')}>
            Hindi
          </FilterPill>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Library className="w-6 h-6" />}
          title="No transcripts yet"
          body="Paste a YouTube or Instagram link on Home to start."
          action={<Button onClick={() => setScreen('home')}>Go to Home</Button>}
        />
      ) : view === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((job) => (
            <Card
              key={job.id}
              interactive
              selected={selected.includes(job.id)}
              className="p-4 flex flex-col justify-between gap-3"
              onClick={() => {
                setActiveJobId(job.id);
                setScreen('job');
              }}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={selected.includes(job.id)}
                      onChange={() => {}}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSelect(job.id);
                      }}
                      aria-label={`Select ${job.title}`}
                      className="rounded border-border accent-accent"
                    />
                    <PlatformChip
                      platform={job.platform === 'instagram' ? 'instagram' : 'youtube'}
                    />
                  </div>
                  <Chip>{job.language.toUpperCase()}</Chip>
                </div>
                <h3 className="text-[15px] font-semibold text-primary line-clamp-2 devanagari">
                  {job.title}
                </h3>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-border text-[12px] text-muted">
                <AvatarStack
                  names={Array.from({ length: Math.max(1, job.speaker_count) }, (_, i) =>
                    String.fromCharCode(65 + i)
                  )}
                />
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {new Date(job.created_at).toLocaleDateString()}
                </span>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-sidebar border-b border-border text-muted">
              <tr>
                <th className="p-3 w-8"></th>
                <th className="p-3">Title</th>
                <th className="p-3">Platform</th>
                <th className="p-3">Speakers</th>
                <th className="p-3">Date</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((job) => (
                <tr
                  key={job.id}
                  onClick={() => {
                    setActiveJobId(job.id);
                    setScreen('job');
                  }}
                  className="border-b border-border hover:bg-elevated/60 cursor-pointer"
                >
                  <td className="p-3" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={selected.includes(job.id)}
                      onChange={() => toggleSelect(job.id)}
                      aria-label={`Select ${job.title}`}
                    />
                  </td>
                  <td className="p-3 font-medium text-primary devanagari">{job.title}</td>
                  <td className="p-3">
                    <PlatformChip
                      platform={job.platform === 'instagram' ? 'instagram' : 'youtube'}
                    />
                  </td>
                  <td className="p-3 text-secondary">{job.speaker_count}</td>
                  <td className="p-3 text-muted">
                    {new Date(job.created_at).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {/* Bulk Action Bar */}
      {selected.length > 0 && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 bg-elevated border border-border rounded-xl px-5 py-3 shadow-xl flex items-center gap-4">
          <span className="text-[13px] font-semibold text-primary">
            {selected.length} selected
          </span>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              const first = jobs.find((j) => j.id === selected[0]);
              if (first) api.openJobFolder(first.folder_path);
            }}
          >
            <FolderOpen className="w-4 h-4" />
            Open folder
          </Button>
          <Button size="sm" variant="danger" onClick={handleBulkDelete}>
            <Trash2 className="w-4 h-4" />
            Delete
          </Button>
        </div>
      )}
    </div>
  );
}
