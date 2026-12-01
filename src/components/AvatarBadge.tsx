import { useState } from 'react';

interface AvatarBadgeProps {
  name: string;
  avatarUrl?: string;
  size?: 'sm' | 'md' | 'lg';
}

const PRESET_COLORS: Record<string, string> = {
  'preset:blue': 'bg-blue-600 text-white',
  'preset:indigo': 'bg-indigo-600 text-white',
  'preset:sky': 'bg-sky-600 text-white',
  'preset:slate': 'bg-slate-700 text-white',
};

export function AvatarBadge({ name, avatarUrl = '', size = 'md' }: AvatarBadgeProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const initials = name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('') || 'SV';

  const sizeClass =
    size === 'sm'
      ? 'w-8 h-8 text-xs'
      : size === 'lg'
        ? 'w-16 h-16 text-lg'
        : 'w-9 h-9 text-xs';

  const isImageUrl = avatarUrl.startsWith('/api/uploads/avatars/') && !imgFailed;
  const presetClass = PRESET_COLORS[avatarUrl] || 'bg-blue-600 text-white';

  if (isImageUrl) {
    return (
      <img
        src={avatarUrl}
        alt={`Ảnh đại diện của ${name}`}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} ${presetClass} rounded-full flex items-center justify-center font-semibold tracking-tight shrink-0 select-none`}
      aria-label={`Ảnh đại diện của ${name}`}
    >
      {initials}
    </div>
  );
}
