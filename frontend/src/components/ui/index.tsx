import React, { useState } from 'react';
import { Loader2, AlertCircle, Inbox, X, Eye, EyeOff } from 'lucide-react';
import { cn } from '@/utils/format';

/* -------------------- Button -------------------- */
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  className,
  children,
  ...props
}) => {
  const variants = {
    primary: 'bg-[#DC2626] text-white hover:bg-[#B91C1C] active:bg-[#991B1B] border border-transparent shadow-sm',
    secondary:
      'bg-white text-[#252525] border border-[#E5E7EB] hover:bg-[#F9FAFB] active:bg-[#F3F4F6] dark:bg-[#23252C] dark:text-gray-100 dark:border-[#343742] dark:hover:bg-[#2C2F38]',
    danger: 'bg-[#991B1B] text-white hover:bg-[#7F1D1D] active:bg-[#7F1D1D] border border-transparent shadow-sm',
    ghost:
      'bg-transparent text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#252525] dark:text-gray-400 dark:hover:bg-[#2A2C34] dark:hover:text-white',
  };

  const sizes = {
    sm: 'h-8 px-3 text-xs',
    md: 'h-9 px-4 text-sm',
    lg: 'h-10 px-5 text-sm',
  };

  return (
    <button
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-[#DC2626]/30 disabled:opacity-50 disabled:pointer-events-none',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
};

/* -------------------- Card -------------------- */
export const Card: React.FC<{ className?: string; children: React.ReactNode }> = ({ className, children }) => (
  <div
    className={cn(
      'rounded-xl border border-[#E5E7EB] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:border-[#2E3038] dark:bg-[#1D1E22]',
      className
    )}
  >
    {children}
  </div>
);

export const CardHeader: React.FC<{
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  className?: string;
}> = ({ title, subtitle, action, className }) => (
  <div
    className={cn(
      'flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] px-5 py-4 dark:border-[#2E3038]',
      className
    )}
  >
    <div>
      <h3 className="text-sm font-semibold text-[#252525] dark:text-white">{title}</h3>
      {subtitle && <p className="text-xs text-[#6B7280] dark:text-gray-400 mt-0.5">{subtitle}</p>}
    </div>
    {action && <div>{action}</div>}
  </div>
);

/* -------------------- Form Inputs -------------------- */
export const Label: React.FC<React.LabelHTMLAttributes<HTMLLabelElement>> = ({ className, children, ...props }) => (
  <label
    className={cn('block text-xs font-medium text-[#252525] dark:text-gray-200 mb-1.5', className)}
    {...props}
  >
    {children}
  </label>
);

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'flex h-9 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-sm text-[#252525] placeholder:text-[#6B7280]/70 focus:border-[#DC2626] focus:outline-none focus:ring-2 focus:ring-[#DC2626]/15 disabled:bg-[#F3F4F6] disabled:opacity-60 dark:border-[#343742] dark:bg-[#16171B] dark:text-gray-100',
        className
      )}
      {...props}
    />
  )
);
Input.displayName = 'Input';

export const PasswordInput = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => {
    const [visible, setVisible] = useState(false);
    return (
      <div className="relative">
        <Input
          ref={ref}
          {...props}
          type={visible ? 'text' : 'password'}
          className={cn('pr-9', className)}
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          title={visible ? 'Hide password' : 'Show password'}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#6B7280] hover:text-[#DC2626] focus:outline-none"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    );
  }
);
PasswordInput.displayName = 'PasswordInput';

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, ...props }, ref) => (
    <select
      ref={ref}
      className={cn(
        'flex h-9 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-sm text-[#252525] focus:border-[#DC2626] focus:outline-none focus:ring-2 focus:ring-[#DC2626]/15 disabled:bg-[#F3F4F6] dark:border-[#343742] dark:bg-[#16171B] dark:text-gray-100',
        className
      )}
      {...props}
    >
      {children}
    </select>
  )
);
Select.displayName = 'Select';

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn(
        'flex min-h-[84px] w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#252525] placeholder:text-[#6B7280]/70 focus:border-[#DC2626] focus:outline-none focus:ring-2 focus:ring-[#DC2626]/15 dark:border-[#343742] dark:bg-[#16171B] dark:text-gray-100',
        className
      )}
      {...props}
    />
  )
);
Textarea.displayName = 'Textarea';

/* -------------------- Stat Card -------------------- */
export const StatCard: React.FC<{
  label: string;
  value: string | number;
  subtext?: string;
  icon: React.ReactNode;
  accent?: 'red' | 'green' | 'orange' | 'neutral';
}> = ({ label, value, subtext, icon, accent = 'red' }) => {
  const iconStyles = {
    red: 'bg-[#FEE2E2] text-[#DC2626] dark:bg-red-950/60 dark:text-red-400',
    green: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
    orange: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400',
    neutral: 'bg-[#F3F4F6] text-[#252525] dark:bg-gray-800 dark:text-gray-200',
  };

  return (
    <Card className="h-full p-4 hover:border-[#DC2626]/30 transition-colors">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-[#6B7280] dark:text-gray-400">{label}</p>
          <p className="mt-1.5 text-xl font-bold tracking-tight text-[#252525] dark:text-white tabular-nums leading-tight sm:text-2xl break-words">
            {value}
          </p>
          {subtext && <p className="mt-1 text-xs text-[#6B7280] dark:text-gray-400">{subtext}</p>}
        </div>
        <div className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-lg', iconStyles[accent])}>
          {icon}
        </div>
      </div>
    </Card>
  );
};

/* -------------------- Modal -------------------- */
export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, maxWidth = 'max-w-xl', children }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]">
      <div
        className={cn(
          'w-full rounded-xl border border-[#E5E7EB] bg-white shadow-xl dark:border-[#2E3038] dark:bg-[#1D1E22] max-h-[90vh] flex flex-col',
          maxWidth
        )}
      >
        <div className="flex items-start justify-between border-b border-[#E5E7EB] px-5 py-4 dark:border-[#2E3038]">
          <div>
            <h2 className="text-base font-semibold text-[#252525] dark:text-white">{title}</h2>
            {subtitle && <p className="text-xs text-[#6B7280] dark:text-gray-400 mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#252525] dark:hover:bg-gray-800"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
};

/* -------------------- Loading / Error / Empty States -------------------- */
export const LoadingState: React.FC<{ label?: string }> = ({ label = 'Loading data...' }) => (
  <div className="flex flex-col items-center justify-center py-14 text-[#6B7280] dark:text-gray-400">
    <Loader2 className="h-7 w-7 animate-spin text-[#DC2626]" />
    <p className="mt-2.5 text-sm font-medium">{label}</p>
  </div>
);

export const ErrorState: React.FC<{ message: string; onRetry?: () => void }> = ({ message, onRetry }) => (
  <div className="flex flex-col items-center justify-center rounded-xl border border-red-300 bg-red-50/70 px-6 py-10 text-center dark:border-red-900 dark:bg-red-950/30">
    <AlertCircle className="h-8 w-8 text-[#991B1B] dark:text-red-400" />
    <p className="mt-2 max-w-full break-words text-sm font-semibold text-[#991B1B] dark:text-red-300">{message}</p>
    {onRetry && (
      <Button variant="secondary" size="sm" onClick={onRetry} className="mt-4">
        Retry
      </Button>
    )}
  </div>
);

export const EmptyState: React.FC<{
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#E5E7EB] bg-white px-6 py-12 text-center dark:border-[#2E3038] dark:bg-[#1D1E22]">
    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#FEE2E2] text-[#DC2626]">
      <Inbox className="h-5 w-5" />
    </div>
    <h4 className="mt-3 text-sm font-semibold text-[#252525] dark:text-white">{title}</h4>
    <p className="mt-1 max-w-sm text-xs text-[#6B7280] dark:text-gray-400">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const PageHeader: React.FC<{
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}> = ({ title, subtitle, actions }) => (
  <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
    <div>
      <h1 className="text-xl font-bold tracking-tight text-[#252525] dark:text-white sm:text-2xl">{title}</h1>
      {subtitle && <p className="mt-0.5 text-sm text-[#6B7280] dark:text-gray-400">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
  </div>
);

