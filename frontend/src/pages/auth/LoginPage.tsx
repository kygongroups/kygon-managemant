import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Users,
  Layers,
  BarChart3,
  ShieldCheck,
  Lock,
  Mail,
  ArrowRight,
  Eye,
  EyeOff,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { KygonLogo } from '@/components/common/KygonLogo';
import { Button, Input, Label } from '@/components/ui';
import { getErrorMessage } from '@/utils/format';

const REMEMBERED_EMAIL_KEY = 'kygon_remembered_email';

const loginSchema = z.object({
  email: z.string().email('Enter a valid work email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

const FEATURES = [
  {
    icon: Users,
    title: 'Role-Enforced RBAC',
    desc: 'Super Admin, Manager, Employee & Client portals',
  },
  {
    icon: Layers,
    title: 'Decimal-Safe Finance',
    desc: 'Invoicing, payments, expenses & receipts',
  },
  {
    icon: BarChart3,
    title: 'Real-Time Operations',
    desc: 'Kanban boards, attendance & daily work logs',
  },
  {
    icon: ShieldCheck,
    title: 'Audit & Compliance',
    desc: 'Encrypted JWT sessions & full audit trail',
  },
];

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const savedEmail =
    typeof window !== 'undefined' ? window.localStorage.getItem(REMEMBERED_EMAIL_KEY) || '' : '';

  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(Boolean(savedEmail));
  const [forgotOpen, setForgotOpen] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: savedEmail, password: '' },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      await login(values.email, values.password);
      if (rememberMe) {
        window.localStorage.setItem(REMEMBERED_EMAIL_KEY, values.email);
      } else {
        window.localStorage.removeItem(REMEMBERED_EMAIL_KEY);
      }
      showToast('Signed in to Kygon Management System', 'success');
      navigate('/dashboard');
    } catch (err) {
      setServerError(getErrorMessage(err, 'Invalid credentials'));
    }
  };

  const handleGoogleSignIn = () => {
    showToast(
      'Google Sign-In is not configured yet. Please sign in with your work email and password.',
      'warning'
    );
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-br from-[#FAFAFC] via-[#FFFFFF] to-[#FFF2F4] text-[#18181B]">
      {/* Top-right sweeping red geometric ribbons */}
      <svg
        aria-hidden="true"
        viewBox="0 0 600 260"
        preserveAspectRatio="none"
        className="pointer-events-none fixed right-0 top-0 z-0 h-44 w-[420px] sm:h-52 sm:w-[540px]"
      >
        <defs>
          <linearGradient id="kygon-ribbon-tr-1" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#EF4444" stopOpacity="0.92" />
            <stop offset="55%" stopColor="#DC2626" stopOpacity="0.96" />
            <stop offset="100%" stopColor="#991B1B" />
          </linearGradient>
          <linearGradient id="kygon-ribbon-tr-2" x1="0" y1="0" x2="1" y2="0.8">
            <stop offset="0%" stopColor="#DC2626" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#B91C1C" stopOpacity="0.72" />
          </linearGradient>
        </defs>
        <path d="M120,0 C240,68 410,92 600,190 L600,0 Z" fill="url(#kygon-ribbon-tr-2)" />
        <path d="M235,0 C340,62 470,95 600,152 L600,0 Z" fill="url(#kygon-ribbon-tr-1)" />
      </svg>

      {/* Bottom-left sweeping red geometric ribbons */}
      <svg
        aria-hidden="true"
        viewBox="0 0 640 220"
        preserveAspectRatio="none"
        className="pointer-events-none fixed bottom-0 left-0 z-0 h-32 w-[360px] sm:h-40 sm:w-[560px]"
      >
        <defs>
          <linearGradient id="kygon-ribbon-bl-1" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="#991B1B" />
            <stop offset="55%" stopColor="#DC2626" />
            <stop offset="100%" stopColor="#EF4444" stopOpacity="0.85" />
          </linearGradient>
          <linearGradient id="kygon-ribbon-bl-2" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="#B91C1C" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#FCA5A5" stopOpacity="0.18" />
          </linearGradient>
        </defs>
        <path d="M0,78 C170,130 340,175 610,220 L0,220 Z" fill="url(#kygon-ribbon-bl-2)" />
        <path d="M0,122 C135,160 285,192 490,220 L0,220 Z" fill="url(#kygon-ribbon-bl-1)" />
      </svg>

      {/* Subtle architectural Kygon HQ building backdrop behind left edge of login card */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-y-0 right-0 z-0 hidden w-[78%] lg:block"
      >
        <img
          src="/kygon-hq-bg.jpg"
          alt=""
          className="h-full w-full object-cover object-[35%_42%] opacity-60 mix-blend-multiply"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#FAFAFC] via-transparent to-[#FFF4F5]/70" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#FFF4F5] via-transparent to-[#FAFAFC]/60" />
      </div>

      {/* Main Content Container */}
      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-[1280px] flex-col justify-center px-6 py-10 sm:px-10 lg:flex-row lg:items-center lg:justify-between lg:gap-12 lg:px-14">
        {/* Left Brand & Feature Section */}
        <div className="mb-10 flex flex-col lg:mb-0 lg:max-w-[540px]">
          <KygonLogo size="lg" subtitle="Management System" />

          <div className="mt-8 sm:mt-10">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#FECDD3] bg-[#FEECEE]/90 px-3.5 py-1.5 text-xs font-semibold text-[#B91C1C] shadow-sm backdrop-blur-sm">
              <Layers className="h-3.5 w-3.5 text-[#DC2626]" />
              Enterprise Operations Suite
            </span>

            <h1 className="mt-6 text-3xl font-extrabold leading-[1.14] tracking-tight text-[#111827] sm:text-[42px]">
              Centralized control for every{' '}
              <span className="text-[#DC2626]">Kygon</span> team, project, and client.
            </h1>

            <p className="mt-5 max-w-[490px] text-[15px] leading-relaxed text-[#4B5563]">
              Manage workforce operations, CRM pipelines, project delivery, invoicing, attendance,
              and executive analytics from a single role-secured platform.
            </p>
          </div>

          <div className="mt-9 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {FEATURES.map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="flex items-start gap-3.5 rounded-2xl border border-[#F1E8EA] bg-white/90 p-4 shadow-[0_10px_30px_-14px_rgba(17,24,39,0.12)] backdrop-blur-sm transition-transform hover:-translate-y-0.5"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEECEE] text-[#DC2626]">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[13.5px] font-bold text-[#111827] leading-snug">{title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#6B7280]">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right Elevated Sign-In Card */}
        <div className="w-full max-w-[460px] self-center lg:self-auto">
          <div className="rounded-[28px] border border-[#F3E6E8] bg-white/95 p-7 shadow-[0_24px_70px_-18px_rgba(17,24,39,0.18)] backdrop-blur-md sm:p-10">
            <h2 className="text-[28px] font-extrabold tracking-tight text-[#111827] leading-tight">
              Sign in to your <span className="text-[#DC2626]">account</span>
            </h2>
            <p className="mt-2 text-sm text-[#6B7280]">
              Enter your Kygon corporate or client portal credentials.
            </p>

            {serverError && (
              <div
                role="alert"
                className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-[#991B1B]"
              >
                {serverError}
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
              <div>
                <Label htmlFor="email" className="mb-1.5 text-[13px] font-semibold text-[#111827]">
                  Work Email
                </Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="name@kygon.com"
                    className="h-11 rounded-xl border-[#D1D5DB] bg-white pl-10 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#DC2626] focus:ring-[#DC2626]/20"
                    {...register('email')}
                  />
                </div>
                {errors.email && (
                  <p className="mt-1 text-xs text-[#991B1B]">{errors.email.message}</p>
                )}
              </div>

              <div>
                <Label htmlFor="password" className="mb-1.5 text-[13px] font-semibold text-[#111827]">
                  Password
                </Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    className="h-11 rounded-xl border-[#D1D5DB] bg-white pl-10 pr-11 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#DC2626] focus:ring-[#DC2626]/20"
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    title={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#6B7280] transition-colors hover:text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#DC2626]/25"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.password && (
                  <p className="mt-1 text-xs text-[#991B1B]">{errors.password.message}</p>
                )}
              </div>

              <div className="pt-2">
                <Button
                  type="submit"
                  loading={isSubmitting}
                  className="h-11 w-full rounded-xl bg-gradient-to-r from-[#DC2626] via-[#CE1D1D] to-[#B91C1C] text-sm font-semibold text-white shadow-[0_10px_24px_-8px_rgba(220,38,38,0.65)] transition-all hover:from-[#B91C1C] hover:to-[#991B1B]"
                >
                  Sign In
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>

              <div className="flex items-center justify-between pt-1 text-[13px]">
                <label className="inline-flex cursor-pointer items-center gap-2 text-[#4B5563] select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-4 w-4 rounded border-[#D1D5DB] text-[#DC2626] accent-[#DC2626] focus:ring-[#DC2626]/30"
                  />
                  Remember me
                </label>
                <button
                  type="button"
                  onClick={() => setForgotOpen(true)}
                  className="font-semibold text-[#DC2626] hover:text-[#991B1B] hover:underline"
                >
                  Forgot password?
                </button>
              </div>
            </form>

            {/* Divider */}
            <div className="my-6 flex items-center gap-3">
              <div className="h-px flex-1 bg-[#E5E7EB]" />
              <span className="text-xs font-medium text-[#6B7280]">or continue with</span>
              <div className="h-px flex-1 bg-[#E5E7EB]" />
            </div>

            {/* Google Sign-In Button */}
            <button
              type="button"
              onClick={handleGoogleSignIn}
              className="flex h-11 w-full items-center justify-center gap-3 rounded-xl border border-[#E5E7EB] bg-white px-4 text-sm font-semibold text-[#1F2937] shadow-sm transition-all hover:border-[#D1D5DB] hover:bg-[#F9FAFB] focus:outline-none focus:ring-2 focus:ring-[#DC2626]/20"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14A11.995 11.995 0 0 0 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24A7.18 7.18 0 0 1 4.9 12c0-.78.14-1.53.38-2.24V6.62H1.29A11.995 11.995 0 0 0 0 12c0 1.92.46 3.74 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0A11.995 11.995 0 0 0 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              Sign in with Google
            </button>
          </div>
        </div>
      </div>

      {/* Forgot Password Info Modal */}
      {forgotOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="forgot-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
          onClick={() => setForgotOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h3 id="forgot-title" className="text-base font-bold text-[#111827]">
                Reset your password
              </h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setForgotOpen(false)}
                className="rounded-lg p-1 text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2.5 text-sm leading-relaxed text-[#4B5563]">
              Self-service password reset email is not configured yet. Please contact your Kygon
              Super Admin to reset your account password.
            </p>
            <div className="mt-5 flex justify-end">
              <Button size="sm" onClick={() => setForgotOpen(false)}>
                Got it
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
