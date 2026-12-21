import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { ShieldCheck, Lock, Mail, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { KygonLogo } from '@/components/common/KygonLogo';
import { Button, Input, Label } from '@/components/ui';
import { getErrorMessage } from '@/utils/format';

const loginSchema = z.object({
  email: z.string().email('Enter a valid work email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      await login(values.email, values.password);
      showToast('Signed in to Kygon Management System', 'success');
      navigate('/dashboard');
    } catch (err) {
      setServerError(getErrorMessage(err, 'Invalid credentials'));
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-white dark:bg-[#141416]">
      {/* Left Enterprise Brand Panel */}
      <div className="hidden lg:flex flex-col justify-between border-r border-[#E5E7EB] bg-[#F9FAFB] p-12 dark:border-[#2E3038] dark:bg-[#1A1B20]">
        <div>
          <KygonLogo />
          <div className="mt-16 max-w-md">
            <span className="inline-flex items-center gap-2 rounded-full border border-red-200 bg-[#FEE2E2] px-3 py-1 text-xs font-semibold text-[#DC2626]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Enterprise Operations Suite
            </span>
            <h1 className="mt-5 text-3xl font-bold tracking-tight text-[#252525] dark:text-white leading-tight">
              Centralized control for every Kygon team, project, and client.
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-[#6B7280] dark:text-gray-400">
              Manage workforce operations, CRM pipelines, project delivery, invoicing, attendance,
              and executive analytics from a single role-secured platform.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 max-w-md">
          {[
            { title: 'Role-Enforced RBAC', desc: 'Super Admin, Manager, Employee & Client portals' },
            { title: 'Decimal-Safe Finance', desc: 'Invoicing, payments, expenses & receipts' },
            { title: 'Real-Time Operations', desc: 'Kanban boards, attendance & daily work logs' },
            { title: 'Audit & Compliance', desc: 'Encrypted JWT sessions & full audit trail' },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-xl border border-[#E5E7EB] bg-white p-4 dark:border-[#2E3038] dark:bg-[#1D1E22]"
            >
              <p className="text-xs font-semibold text-[#DC2626]">{item.title}</p>
              <p className="mt-1 text-xs text-[#6B7280] dark:text-gray-400">{item.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Right Sign-In Form */}
      <div className="flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-16">
        <div className="mx-auto w-full max-w-md">
          <div className="lg:hidden mb-8">
            <KygonLogo />
          </div>

          <h2 className="text-2xl font-bold text-[#252525] dark:text-white">Sign in to your account</h2>
          <p className="mt-1.5 text-sm text-[#6B7280] dark:text-gray-400">
            Enter your Kygon corporate or client portal credentials.
          </p>

          {serverError && (
            <div
              role="alert"
              className="mt-5 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-xs font-medium text-[#991B1B]"
            >
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
            <div>
              <Label htmlFor="email">Work Email</Label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#6B7280]" />
                <Input
                  id="email"
                  type="email"
                  placeholder="name@kygon.com"
                  className="pl-9"
                  {...register('email')}
                />
              </div>
              {errors.email && (
                <p className="mt-1 text-xs text-[#991B1B]">{errors.email.message}</p>
              )}
            </div>

            <div>
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#6B7280]" />
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter your password"
                  className="pl-9 pr-10"
                  {...register('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  title={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#6B7280] hover:text-[#252525] focus:outline-none focus:ring-2 focus:ring-[#DC2626]/30 dark:text-gray-400 dark:hover:text-white"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && (
                <p className="mt-1 text-xs text-[#991B1B]">{errors.password.message}</p>
              )}
            </div>

            <Button type="submit" loading={isSubmitting} className="w-full h-10">
              Sign In
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
};

