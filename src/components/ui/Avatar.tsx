import { SpeakerCharacterAvatar } from '@/components/illustrations/Characters';

export function SpeakerAvatar({
  label,
  index = 0,
  size = 36,
}: {
  label: string;
  index?: number;
  size?: number;
}) {
  return <SpeakerCharacterAvatar index={index} name={label} size={size} />;
}
