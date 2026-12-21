import React from 'react';
import { cn } from '@/utils/format';

interface KygonLogoProps {
  collapsed?: boolean;
  className?: string;
  subtitle?: string;
  size?: 'md' | 'lg';
}

export const KygonLogo: React.FC<KygonLogoProps> = ({
  collapsed = false,
  className,
  size = 'md',
}) => {
  const isLg = size === 'lg';

  if (collapsed) {
    return (
      <div className={cn('flex items-center justify-center select-none', className)}>
        <img
          src="/kygon-icon.png"
          alt="Kygon Groups"
          className="h-9 w-9 shrink-0 rounded-lg object-contain dark:bg-white/95 dark:p-1"
        />
      </div>
    );
  }

  return (
    <div className={cn('flex items-center select-none', className)}>
      <img
        src="/kygon-logo.png"
        alt="Kygon Groups"
        className={cn(
          'w-auto object-contain transition-all',
          isLg
            ? 'h-16 max-w-full sm:h-24 dark:rounded-2xl dark:bg-white/95 dark:px-4 dark:py-2'
            : 'h-11 max-w-[184px] dark:rounded-lg dark:bg-white/95 dark:px-2 dark:py-1'
        )}
      />
    </div>
  );
};
