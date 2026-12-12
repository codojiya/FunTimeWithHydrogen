import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { DropdownMenu } from '@/components/ui/DropdownMenu';
import { Switch } from '@/components/ui/Switch';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { SpeakerAvatar } from '@/components/ui/Avatar';
import { PlatformIcon } from '@/components/ui/PlatformIcon';
import { formatCleanTitle, formatDuration, humanizeError } from '@/lib/format';

describe('Transcribo Design System & Formatters', () => {
  it('renders Button and handles click', () => {
    const onClick = vi.fn();
    render(
      <Button variant="primary" onClick={onClick}>
        Transcribe
      </Button>
    );
    const btn = screen.getByRole('button', { name: /transcribe/i });
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('toggles accessible Switch', () => {
    const onChange = vi.fn();
    render(<Switch checked={false} onCheckedChange={onChange} ariaLabel="Interface sounds" />);
    const sw = screen.getByRole('switch', { name: /interface sounds/i });
    expect(sw).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(sw);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('renders ProgressBar with determinate value', () => {
    render(<ProgressBar value={65} />);
    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveAttribute('aria-valuenow', '65');
  });

  it('renders SpeakerAvatar character SVG and PlatformIcons', () => {
    render(
      <div>
        <SpeakerAvatar label="Person A" index={0} size={32} />
        <PlatformIcon platform="youtube" />
        <PlatformIcon platform="instagram" />
      </div>
    );
    expect(screen.getByRole('img', { name: 'Person A' })).toBeInTheDocument();
    expect(screen.getByLabelText('YouTube')).toBeInTheDocument();
    expect(screen.getByLabelText('Instagram')).toBeInTheDocument();
  });

  it('formats durations, clean titles, and human-readable errors', () => {
    expect(formatDuration(24)).toBe('24 sec');
    expect(formatDuration(222)).toBe('3:42');
    expect(formatDuration(4320)).toBe('1 hr 12 min');

    expect(formatCleanTitle({ title: 'INSTAGRAM (DgxaZ2nyFFf)', platform: 'instagram' })).toBe(
      'Instagram reel'
    );
    expect(formatCleanTitle({ title: 'How to learn #ai #ml', platform: 'youtube' })).toBe(
      'How to learn'
    );

    expect(humanizeError('ERROR: Failed to decrypt with DPAPI')).toBe(
      'Browser access could not be completed.'
    );
    expect(humanizeError('Library cublas64_12.dll is not found')).toBe(
      'GPU acceleration is unavailable.'
    );
    expect(humanizeError('HTTP Error 403: Forbidden')).toBe(
      'Download was blocked temporarily. Please retry.'
    );
  });

  it('dismisses Dialog on Escape and triggers DropdownMenu action', () => {
    const onClose = vi.fn();
    const onAction = vi.fn();
    render(
      <div>
        <Dialog open onOpenChange={onClose} title="Delete item">
          <p>Confirm</p>
        </Dialog>
        <DropdownMenu
          ariaLabel="Item actions"
          actions={[{ label: 'Rename', onClick: onAction }]}
        />
      </div>
    );
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledWith(false);

    fireEvent.click(screen.getByRole('button', { name: 'Item actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Rename' }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});
