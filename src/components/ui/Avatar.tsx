const SPEAKER_COLORS = [
  '#F0325A',
  '#3B82F6',
  '#23A55A',
  '#F0B232',
  '#A855F7',
  '#06B6D4',
];

export function getSpeakerColor(index: number): string {
  return SPEAKER_COLORS[Math.abs(index) % SPEAKER_COLORS.length];
}

export function SpeakerAvatar({
  name,
  index = 0,
  size = 'md',
}: {
  name: string;
  index?: number;
  size?: 'sm' | 'md';
}) {
  const initials = name
    .replace(/^Person\s+/i, '')
    .slice(0, 2)
    .toUpperCase();
  const dim = size === 'sm' ? 'w-6 h-6 text-[11px]' : 'w-8 h-8 text-[12px]';
  return (
    <div
      className={`${dim} rounded-full flex items-center justify-center font-semibold text-white shrink-0 border-2 border-card`}
      style={{ backgroundColor: getSpeakerColor(index) }}
      title={name}
    >
      {initials || '?'}
    </div>
  );
}

export function AvatarStack({
  names,
  maxVisible = 3,
}: {
  names: string[];
  maxVisible?: number;
}) {
  const visible = names.slice(0, maxVisible);
  const overflow = Math.max(0, names.length - maxVisible);

  if (names.length === 0) return null;

  return (
    <div className="flex items-center -space-x-2">
      {visible.map((name, i) => (
        <SpeakerAvatar key={`${name}-${i}`} name={name} index={i} size="sm" />
      ))}
      {overflow > 0 && (
        <div className="w-6 h-6 rounded-full bg-elevated border-2 border-card flex items-center justify-center text-[10px] font-semibold text-secondary">
          +{overflow}
        </div>
      )}
    </div>
  );
}
