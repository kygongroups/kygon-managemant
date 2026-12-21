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
  subtitle = 'Enterprise ERP',
  size = 'md',
}) => {
  const isLg = size === 'lg';
  return (
    <div className={cn('flex items-center gap-3 select-none', className)}>
      <div
        className={cn(
          'flex shrink-0 items-center justify-center bg-[#DC2626] text-white shadow-sm',
          isLg ? 'h-12 w-12 rounded-2xl shadow-md shadow-red-600/20' : 'h-9 w-9 rounded-lg'
        )}
      >
        <svg viewBox="0 0 24 24" fill="none" className={isLg ? 'h-6 w-6' : 'h-5 w-5'} aria-hidden="true">
          <path
            d="M5 4H9V11L15.5 4H20L12.8 11.8L20.5 20H15.8L9 12.6V20H5V4Z"
            fill="currentColor"
          />
        </svg>
      </div>
      {!collapsed && (
        <div className="flex flex-col leading-none">
          <span
            className={cn(
              'font-extrabold tracking-tight text-[#18181B] dark:text-white',
              isLg ? 'text-[22px]' : 'text-base font-bold'
            )}
          >
            KYGON
          </span>
          <span
            className={cn(
              'font-bold uppercase text-[#DC2626]',
              isLg ? 'mt-1 text-[11px] tracking-[0.2em]' : 'text-[10px] tracking-widest'
            )}
          >
            {subtitle}
          </span>
        </div>
      )}
    </div>
  );
};

