import React, { useState, useEffect } from 'react';
import {
  ArrowRight,
  Building2,
  ShieldCheck,
  KeyRound,
  GraduationCap,
  Check,
  Sun,
  Moon,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatInr } from '../shared/domain';
import {
  INSTITUTE_CATEGORIES,
  PLAN_TIERS,
  type AuthSession,
  type PlanConfig,
  type PlanTier,
} from '../shared/types';
import { Button, Field, Input, Select } from './ui';

type Mode = 'login' | 'register' | 'forgot';

export function CoachFlowMark({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="9" fill="#2563EB" />
      <path
        d="M9 21.5L18 11L27 21.5"
        stroke="white"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12.5 24.5H23.5"
        stroke="white"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle cx="18" cy="18.5" r="2.2" fill="#93C5FD" />
    </svg>
  );
}

export function AuthScreen({
  onAuthenticated,
  darkMode,
  onToggleTheme,
}: {
  onAuthenticated: (session: AuthSession) => void;
  darkMode: boolean;
  onToggleTheme: () => void;
}) {
  const [mode, setMode] = useState<Mode>('login');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [plans, setPlans] = useState<PlanConfig[]>([]);
  const [imgFailed, setImgFailed] = useState(false);

  // Login state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Forgot password state
  const [forgotEmail, setForgotEmail] = useState('');

  // Onboarding state (multi-step)
  const [step, setStep] = useState<1 | 2>(1);
  const [instName, setInstName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [category, setCategory] = useState<string>(INSTITUTE_CATEGORIES[0]);
  const [estimatedStudents, setEstimatedStudents] = useState('120');
  const [planTier, setPlanTier] = useState<PlanTier>('Professional');
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('annual');

  useEffect(() => {
    apiRequest<PlanConfig[]>('/plans')
      .then(setPlans)
      .catch(() => {});
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    try {
      const session = await apiRequest<AuthSession>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDemoLogin(
    role: 'owner' | 'counsellor' | 'teacher' | 'accountant' | 'student' | 'super_admin'
  ) {
    setError('');
    setInfo('');
    setBusy(true);
    try {
      const session = await apiRequest<AuthSession>('/auth/demo-login', {
        method: 'POST',
        body: JSON.stringify({ role }),
      });
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo sign-in unavailable.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const session = await apiRequest<AuthSession>('/auth/register-institute', {
        method: 'POST',
        body: JSON.stringify({
          instituteName: instName,
          ownerName,
          email: regEmail,
          password: regPassword,
          phone,
          address,
          city,
          category,
          estimatedStudents: Number(estimatedStudents) || 50,
          planTier,
          billingCycle,
        }),
      });
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    try {
      const res = await apiRequest<{ message: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: forgotEmail }),
      });
      setInfo(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process reset request.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-white dark:bg-[#0B1120]">
      {/* Left architectural editorial panel */}
      <div className="hidden lg:flex lg:col-span-5 relative overflow-hidden bg-[#0B1526] flex-col justify-between p-10 text-white">
        {!imgFailed && (
          <img
            src="/src/assets/images/auth_campus_editorial_1798557702096.jpg"
            alt="Modern coaching institute atrium"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B1526] via-[#0B1526]/70 to-[#0B1526]/55" />

        <div className="relative z-10 flex items-center gap-3">
          <CoachFlowMark className="w-9 h-9" />
          <div>
            <div className="text-lg font-semibold tracking-tight leading-none">CoachFlow</div>
            <div className="text-[11px] text-blue-200/80 mt-1">by ScaleStack Technologies</div>
          </div>
        </div>

        <div className="relative z-10 space-y-5 max-w-md">
          <h1 className="text-3xl font-semibold tracking-tight leading-tight text-balance">
            Admissions, fees, batches, and faculty unified in one workspace.
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Built for Indian coaching institutes with strict multi-tenant isolation, role-based access, Kanban lead pipelines, GST-ready receipts, and real-time analytics.
          </p>
          <div className="pt-4 border-t border-white/15 grid grid-cols-3 gap-4 text-xs">
            <div>
              <div className="text-lg font-semibold font-mono tabular-nums text-white">7 Roles</div>
              <div className="text-slate-400 mt-0.5">Granular RBAC</div>
            </div>
            <div>
              <div className="text-lg font-semibold font-mono tabular-nums text-white">8 Stages</div>
              <div className="text-slate-400 mt-0.5">Admission CRM</div>
            </div>
            <div>
              <div className="text-lg font-semibold font-mono tabular-nums text-white">100%</div>
              <div className="text-slate-400 mt-0.5">Tenant Isolated</div>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-400">
          © 2026 ScaleStack Technologies · Enterprise Coaching SaaS
        </div>
      </div>

      {/* Right auth & onboarding surface */}
      <div className="lg:col-span-7 flex flex-col min-h-screen">
        <div className="flex items-center justify-between px-6 sm:px-10 py-5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5 lg:hidden">
            <CoachFlowMark className="w-7 h-7" />
            <span className="font-semibold text-slate-900 dark:text-slate-100">CoachFlow</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 ml-auto">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="flex-1 flex items-center justify-center px-6 sm:px-10 py-8">
          <div className="w-full max-w-lg space-y-6">
            {/* Mode switcher tabs */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
              <button
                type="button"
                onClick={() => { setMode('login'); setError(''); setInfo(''); }}
                className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'login'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => { setMode('register'); setStep(1); setError(''); setInfo(''); }}
                className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'register'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Register New Institute
              </button>
              <button
                type="button"
                onClick={() => { setMode('forgot'); setError(''); setInfo(''); }}
                className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'forgot'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Reset Password
              </button>
            </div>

            {error && (
              <div className="px-4 py-3 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/50 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}
            {info && (
              <div className="px-4 py-3 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 text-xs text-blue-800 dark:text-blue-200">
                {info}
              </div>
            )}

            {mode === 'login' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                    Sign in to your workspace
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    Access your institute dashboard or explore the seeded demo academy.
                  </p>
                </div>

                <form onSubmit={handleLogin} className="space-y-4">
                  <Field label="Work Email" required>
                    <Input
                      type="email"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="owner@yourinstitute.in"
                      required
                    />
                  </Field>
                  <Field label="Password" required>
                    <Input
                      type="password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Enter your password"
                      required
                    />
                  </Field>
                  <Button type="submit" size="lg" className="w-full" disabled={busy}>
                    {busy ? 'Signing in...' : 'Sign In'}
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </form>

                {/* Clearly labeled Demo Workspace section */}
                <div className="pt-6 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      Demo Workspace · Apex Scholars Academy
                    </span>
                    <span>Sample Data</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => handleDemoLogin('owner')}
                    >
                      <Building2 className="w-4 h-4 shrink-0" />
                      Demo Institute
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy}
                      onClick={() => handleDemoLogin('super_admin')}
                    >
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                      Super Admin Portal
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-1 text-xs">
                    <span className="text-slate-500 dark:text-slate-400">Preview role:</span>
                    {(['counsellor', 'accountant', 'teacher', 'student'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        disabled={busy}
                        onClick={() => handleDemoLogin(r)}
                        className="text-blue-600 dark:text-blue-400 hover:underline font-medium capitalize cursor-pointer"
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {mode === 'register' && (
              <form onSubmit={handleRegister} className="space-y-5">
                <div>
                  <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                    {step === 1 ? 'Set up your coaching institute' : 'Choose your subscription plan'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Step {step} of 2 · Creates a clean, isolated tenant workspace with a 14-day trial.
                  </p>
                </div>

                {step === 1 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <Field label="Institute Name" required>
                        <Input
                          value={instName}
                          onChange={(e) => setInstName(e.target.value)}
                          placeholder="e.g., Horizon IIT & NEET Academy"
                          required
                        />
                      </Field>
                    </div>
                    <Field label="Owner Full Name" required>
                      <Input
                        value={ownerName}
                        onChange={(e) => setOwnerName(e.target.value)}
                        placeholder="Full name"
                        required
                      />
                    </Field>
                    <Field label="Phone Number" required>
                      <Input
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91 98200 00000"
                        required
                      />
                    </Field>
                    <Field label="Owner Email" required>
                      <Input
                        type="email"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="owner@institute.in"
                        required
                      />
                    </Field>
                    <Field label="Password (min 8 chars)" required>
                      <Input
                        type="password"
                        minLength={8}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Create strong password"
                        required
                      />
                    </Field>
                    <Field label="Institute Category" required>
                      <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                        {INSTITUTE_CATEGORIES.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Estimated Students" required>
                      <Input
                        type="number"
                        min={1}
                        value={estimatedStudents}
                        onChange={(e) => setEstimatedStudents(e.target.value)}
                        required
                      />
                    </Field>
                    <Field label="City">
                      <Input
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="Pune / Delhi / Bengaluru"
                      />
                    </Field>
                    <Field label="Campus Address">
                      <Input
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Street & landmark"
                      />
                    </Field>
                    <div className="sm:col-span-2 pt-2">
                      <Button
                        type="button"
                        size="lg"
                        className="w-full"
                        onClick={() => {
                          if (!instName || !ownerName || !regEmail || regPassword.length < 8 || !phone) {
                            setError('Complete all required fields (password 8+ characters) before continuing.');
                            return;
                          }
                          setError('');
                          setStep(2);
                        }}
                      >
                        Continue to Plan Selection
                        <ArrowRight className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-600 dark:text-slate-400">Billing cadence</span>
                      <div className="inline-flex p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md">
                        {(['monthly', 'annual'] as const).map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setBillingCycle(c)}
                            className={`px-3 py-1 rounded text-xs font-medium capitalize cursor-pointer ${
                              billingCycle === c
                                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                                : 'text-slate-500'
                            }`}
                          >
                            {c === 'annual' ? 'Annual (Save ~17%)' : 'Monthly'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      {(plans.length > 0 ? plans : PLAN_TIERS.map((tier) => ({
                        id: tier,
                        tier,
                        monthlyPriceInr: tier === 'Starter' ? 1999 : tier === 'Professional' ? 4999 : 9999,
                        annualPriceInr: tier === 'Starter' ? 19990 : tier === 'Professional' ? 49990 : 99990,
                        description: '',
                        maxStudents: tier === 'Starter' ? 150 : tier === 'Professional' ? 1000 : 10000,
                        maxLeads: tier === 'Starter' ? 500 : tier === 'Professional' ? 5000 : 50000,
                        maxStaff: tier === 'Starter' ? 8 : tier === 'Professional' ? 30 : 200,
                        maxBatches: tier === 'Starter' ? 12 : tier === 'Professional' ? 60 : 500,
                      }))).map((plan) => {
                        const selected = planTier === plan.tier;
                        const price = billingCycle === 'annual' ? plan.annualPriceInr : plan.monthlyPriceInr;
                        return (
                          <button
                            key={plan.tier}
                            type="button"
                            onClick={() => setPlanTier(plan.tier)}
                            className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                              selected
                                ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/30'
                                : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                                  {plan.tier}
                                </span>
                                {selected && <Check className="w-4 h-4 text-blue-600" />}
                              </div>
                              <div className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {formatInr(price)}
                                <span className="text-xs font-normal text-slate-500">
                                  /{billingCycle === 'annual' ? 'yr' : 'mo'}
                                </span>
                              </div>
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                              Up to {plan.maxStudents.toLocaleString('en-IN')} students · {plan.maxLeads.toLocaleString('en-IN')} leads · {plan.maxStaff} staff · {plan.maxBatches} batches
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-3 pt-2">
                      <Button type="button" variant="outline" onClick={() => setStep(1)}>
                        Back
                      </Button>
                      <Button type="submit" size="lg" className="flex-1" disabled={busy}>
                        <GraduationCap className="w-4 h-4" />
                        {busy ? 'Creating workspace...' : 'Launch Institute Workspace'}
                      </Button>
                    </div>
                  </div>
                )}
              </form>
            )}

            {mode === 'forgot' && (
              <form onSubmit={handleForgot} className="space-y-4">
                <div>
                  <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                    Reset your password
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    Enter your registered email address to request a password reset link.
                  </p>
                </div>
                <Field label="Registered Email" required>
                  <Input
                    type="email"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="you@institute.in"
                    required
                  />
                </Field>
                <Button type="submit" size="lg" className="w-full" disabled={busy}>
                  <KeyRound className="w-4 h-4" />
                  {busy ? 'Requesting...' : 'Send Reset Instructions'}
                </Button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
