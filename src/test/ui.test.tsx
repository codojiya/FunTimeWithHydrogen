import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Button } from '@/components/ui/Button';
import { PlatformChip, FilterPill } from '@/components/ui/Badge';
import { AvatarStack } from '@/components/ui/Avatar';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Stepper } from '@/components/ui/Stepper';

describe('Design System Components', () => {
  it('renders Button with loading state and disabled attribute', () => {
    render(<Button loading>Processing</Button>);
    const btn = screen.getByRole('button', { name: /processing/i });
    expect(btn).toBeDisabled();
  });

  it('renders YouTube and Instagram PlatformChips', () => {
    render(
      <div>
        <PlatformChip platform="youtube" />
        <PlatformChip platform="instagram" />
      </div>
    );
    expect(screen.getByText('YouTube')).toBeInTheDocument();
    expect(screen.getByText('Instagram')).toBeInTheDocument();
  });

  it('handles FilterPill click', () => {
    const onClick = vi.fn();
    render(<FilterPill active onClick={onClick}>YouTube</FilterPill>);
    fireEvent.click(screen.getByText('YouTube'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('renders AvatarStack with +N overflow chip', () => {
    render(<AvatarStack names={['Person A', 'Person B', 'Person C', 'Person D']} maxVisible={3} />);
    expect(screen.getByText('+1')).toBeInTheDocument();
  });

  it('renders ProgressBar with label and ETA', () => {
    render(<ProgressBar percent={65} label="Transcribing" eta="12s" />);
    expect(screen.getByText('Transcribing')).toBeInTheDocument();
    expect(screen.getByText('12s')).toBeInTheDocument();
  });

  it('renders Stepper with active and completed steps', () => {
    render(
      <Stepper
        steps={[
          { id: 'download', label: 'Download', icon: <span>1</span> },
          { id: 'transcribe', label: 'Transcribe', icon: <span>2</span> },
        ]}
        activeId="transcribe"
        completedIds={['download']}
      />
    );
    expect(screen.getByText('Download')).toBeInTheDocument();
    expect(screen.getByText('Transcribe')).toBeInTheDocument();
  });
});
