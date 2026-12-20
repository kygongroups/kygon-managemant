import React from 'react';
import { cn } from '@/utils/format';

interface KygonLogoProps {
  collapsed?: boolean;
  className?: string;
}

export const KygonLogo: React.FC<KygonLogoProps> = ({ collapsed = false, className }) => {
  return (
    <div className={cn('flex items-center gap-2.5 select-none', className)}>
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#DC2626] text-white shadow-sm">
        <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
          <path
            d="M5 4H9V11L15.5 4H20L12.8 11.8L20.5 20H15.8L9 12.6V20H5V4Z"
            fill="currentColor"
          />
        </svg>
      </div>
      {!collapsed && (
        <div className="flex flex-col leading-none">
          <span className="text-base font-bold tracking-tight text-[#252525] dark:text-white">
            KYGON
          </span>
          <span className="text-[10px] font-semibold uppercase tracking-widest text-[#DC2626]">
            Enterprise ERP
          </span>
        </div>
      )}
    </div>
  );
};

