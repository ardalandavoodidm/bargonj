import React, { useEffect, useState } from 'react';

export interface UserAvatarProps {
  src?: string | null;
  name?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  rounded?: 'full' | '2xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'h-7 w-7 text-[11px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-14 w-14 text-lg',
  xl: 'h-20 w-20 text-2xl',
};

function getInitials(name?: string | null): string {
  const cleaned = (name ?? '').trim();
  if (!cleaned) return 'ک';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 1);
  }
  return `${parts[0].slice(0, 1)}${parts[1].slice(0, 1)}`;
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  src,
  name,
  size = 'sm',
  rounded = 'full',
  className = '',
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const trimmedSrc = typeof src === 'string' ? src.trim() : '';
  const showImage = Boolean(trimmedSrc) && !failed;
  const initials = getInitials(name);
  const sizeClass = SIZE_CLASSES[size];
  const radiusClass = rounded === '2xl' ? 'rounded-2xl' : 'rounded-full';

  if (showImage) {
    return (
      <img
        src={trimmedSrc}
        alt={name ? `تصویر ${name}` : 'تصویر کاربر'}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${sizeClass} ${radiusClass} shrink-0 object-cover bg-surface-subtle ring-1 ring-border-hairline ${className}`}
      />
    );
  }

  return (
    <span
      role="img"
      aria-label={name ? `نمایه ${name}` : 'نمایه کاربر'}
      className={`${sizeClass} ${radiusClass} inline-flex shrink-0 items-center justify-center bg-crimson-50 text-crimson-700 font-bold ring-1 ring-crimson-200/70 select-none ${className}`}
    >
      {initials}
    </span>
  );
};
