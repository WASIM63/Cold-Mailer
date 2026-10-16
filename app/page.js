'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { supabase, isSupabaseConfigured } from '@/lib/supabaseClient';
import AuthModal from './components/AuthModal';
import { ToastProvider, useToast } from './components/Toast';

// ─────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────
const DEFAULT_TEMPLATE = `Dear {{company_name}} Hiring Team,

I hope you're doing well. My name is {{sender_name}}, and I'm reaching out to express my interest in any open {{role}} opportunities at {{company_name}}.

[Write your intro here]

I've attached my resume for your reference. I'd love to connect and discuss how I can contribute to your team.

Thank you for your time — looking forward to hearing from you.

Best regards,
{{sender_name}}`;

const DEFAULT_SUBJECT = `Application for {{role}} – {{sender_name}}`;

// ─────────────────────────────────────────────────────────
// Utility
// ─────────────────────────────────────────────────────────
function extractPlaceholders(text) {
  const matches = text.matchAll(/\{\{(\w+)\}\}/g);
  return [...new Set([...matches].map((m) => m[1]))];
}

function cn(...classes) {
  return classes.filter(Boolean).join(' ');
}

// ─────────────────────────────────────────────────────────
// Reusable UI components
// ─────────────────────────────────────────────────────────
function Badge({ children, variant = 'default' }) {
  const variants = {
    default: 'bg-slate-700 text-slate-200',
    success: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30',
    error: 'bg-red-500/20 text-red-300 border border-red-500/30',
    warning: 'bg-amber-500/20 text-amber-300 border border-amber-500/30',
    info: 'bg-blue-500/20 text-blue-300 border border-blue-500/30',
  };
  return (
    <span className={cn('inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium', variants[variant])}>
      {children}
    </span>
  );
}

function Card({ children, className }) {
  return (
    <div className={cn('bg-slate-800/50 border border-slate-700/50 rounded-2xl p-6 backdrop-blur-sm', className)}>
      {children}
    </div>
  );
}

function Input({ label, id, hint, error, className, ...props }) {
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-slate-300">
          {label}
        </label>
      )}
      <input
        id={id}
        className={cn(
          'w-full px-3.5 py-2.5 rounded-xl bg-slate-900/60 border text-sm text-slate-100 placeholder-slate-500',
          'focus:outline-none focus:ring-2 transition-all duration-200',
          error
            ? 'border-red-500/50 focus:ring-red-500/30'
            : 'border-slate-700/60 focus:border-violet-500/60 focus:ring-violet-500/20',
          className
        )}
        {...props}
      />
      {hint && !error && <p className="text-xs text-slate-500">{hint}</p>}
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
}

function Textarea({ label, id, hint, error, className, ...props }) {
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-slate-300">
          {label}
        </label>
      )}
      <textarea
        id={id}
        className={cn(
          'w-full px-3.5 py-2.5 rounded-xl bg-slate-900/60 border text-sm text-slate-100 placeholder-slate-500',
          'focus:outline-none focus:ring-2 transition-all duration-200 font-mono resize-y',
          error
            ? 'border-red-500/50 focus:ring-red-500/30'
            : 'border-slate-700/60 focus:border-violet-500/60 focus:ring-violet-500/20',
          className
        )}
        {...props}
      />
      {hint && !error && <p className="text-xs text-slate-500">{hint}</p>}
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
}

function Button({ children, variant = 'primary', size = 'md', loading, disabled, className, ...props }) {
  const variants = {
    primary: 'bg-violet-600 hover:bg-violet-500 text-white shadow-lg shadow-violet-900/30',
    secondary: 'bg-slate-700 hover:bg-slate-600 text-slate-100',
    danger: 'bg-red-600/80 hover:bg-red-500 text-white',
    ghost: 'bg-transparent hover:bg-slate-700/60 text-slate-300 border border-slate-700/60',
    success: 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-900/30',
  };
  const sizes = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2.5 text-sm',
    lg: 'px-6 py-3 text-base',
  };
  return (
    <button
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {loading && (
        <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      )}
      {children}
    </button>
  );
}

function Toggle({ checked, onChange, label, description }) {
  return (
    <label className="flex items-start gap-3 cursor-pointer group">
      <div className="relative mt-0.5 flex-shrink-0">
        <input type="checkbox" className="sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <div className={cn(
          'w-11 h-6 rounded-full transition-all duration-200',
          checked ? 'bg-violet-600' : 'bg-slate-700'
        )} />
        <div className={cn(
          'absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-md transition-all duration-200',
          checked ? 'translate-x-5' : 'translate-x-0'
        )} />
      </div>
      <div>
        <p className="text-sm font-medium text-slate-200">{label}</p>
        {description && <p className="text-xs text-slate-500 mt-0.5">{description}</p>}
      </div>
    </label>
  );
}

function AlertBox({ type = 'info', message }) {
  if (!message) return null;
  const styles = {
    info: 'bg-blue-500/10 border-blue-500/30 text-blue-300',
    success: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300',
    error: 'bg-red-500/10 border-red-500/30 text-red-300',
    warning: 'bg-amber-500/10 border-amber-500/30 text-amber-300',
  };
  const icons = {
    info: '💡',
    success: '✅',
    error: '❌',
    warning: '⚠️',
  };
  return (
    <div className={cn('flex gap-3 p-4 rounded-xl border text-sm', styles[type])}>
      <span className="flex-shrink-0">{icons[type]}</span>
      <pre className="whitespace-pre-wrap font-sans leading-relaxed">{message}</pre>
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// Tabs
// ─────────────────────────────────────────────────────────
const TABS = [
  { id: 'guide', label: '📖 Guide', icon: '📖' },
  { id: 'settings', label: '⚙️ Settings', icon: '⚙️' },
  { id: 'compose', label: '✍️ Compose', icon: '✍️' },
  { id: 'companies', label: '🏢 Companies', icon: '🏢' },
  { id: 'send', label: '🚀 Send', icon: '🚀' },
  { id: 'analytics', label: '📊 Analytics', icon: '📊' },
];

// ─────────────────────────────────────────────────────────
// Slide Navigation (Next / Previous buttons)
// ─────────────────────────────────────────────────────────
function SlideNav({ currentTab, onNavigate }) {
  const currentIndex = TABS.findIndex((t) => t.id === currentTab);
  const prevTab = currentIndex > 0 ? TABS[currentIndex - 1] : null;
  const nextTab = currentIndex < TABS.length - 1 ? TABS[currentIndex + 1] : null;

  return (
    <div className="flex items-center justify-between pt-6 mt-8 border-t border-slate-800/80 gap-3">
      {prevTab ? (
        <button
          type="button"
          onClick={() => {
            onNavigate(prevTab.id);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 text-slate-300 hover:text-white border border-slate-700/50 text-xs sm:text-sm font-medium transition-all group"
        >
          <span className="transition-transform group-hover:-translate-x-1">←</span>
          <span>Previous: {prevTab.label}</span>
        </button>
      ) : <div />}

      {nextTab ? (
        <button
          type="button"
          onClick={() => {
            onNavigate(nextTab.id);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white shadow-lg shadow-violet-900/30 text-xs sm:text-sm font-semibold transition-all group ml-auto"
        >
          <span>Next: {nextTab.label}</span>
          <span className="transition-transform group-hover:translate-x-1">→</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => {
            onNavigate('guide');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800/70 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700/50 text-xs sm:text-sm font-medium transition-all ml-auto"
        >
          <span>↺ Start Over (Guide)</span>
        </button>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// Guide Tab
// ─────────────────────────────────────────────────────────
function GuideTab({ onNavigate }) {
  const steps = [
    {
      num: '00',
      title: 'Create Your Account (Multi-Tenant SaaS)',
      desc: 'Anyone can use this platform! Click "Sign In / Sign Up" at the top to create your personal account. Your email credentials, uploaded resumes, templates, and sending history are completely isolated to you.',
    },
    {
      num: '01',
      title: 'Configure SMTP Settings',
      desc: 'Go to the Settings tab and enter your Gmail address and your Google App Password. (Not your regular Gmail password — you need a special App Password.)',
      link: 'https://myaccount.google.com/apppasswords',
      linkText: 'Get App Password →',
    },
    {
      num: '02',
      title: 'Write your Email Template',
      desc: 'Go to Compose tab and write your cold email. Use {{placeholder}} syntax for dynamic values like {{company_name}}, {{role}} etc. The subject line supports placeholders too.',
    },
    {
      num: '03',
      title: 'Upload Company List',
      desc: 'Go to Companies tab and upload your JSON, CSV, or Excel file. Required columns: company_name, hr_email. Optional: role, website, etc. — any column becomes a placeholder.',
    },
    {
      num: '04',
      title: 'Upload your Resume',
      desc: 'In the Send tab, upload your PDF resume. It will be attached to every email.',
    },
    {
      num: '05',
      title: 'Send Emails',
      desc: 'Switch to the Send tab. Toggle "Allow Resend" if you want to resend to already-emailed companies. Click "Start Sending" and watch live progress.',
    },
    {
      num: '06',
      title: 'View Analytics',
      desc: 'Check the Analytics tab to see how many emails were sent, failed, or skipped, along with a full per-company breakdown.',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white mb-2">Getting Started</h2>
        <p className="text-slate-400 text-sm">
          Cold Mailer lets you send personalized bulk cold emails with your resume attached. Follow these steps to get going in minutes.
        </p>
      </div>

      <div className="grid gap-4">
        {steps.map((step) => (
          <div key={step.num} className="flex gap-4 p-5 bg-slate-800/40 rounded-2xl border border-slate-700/40 hover:border-slate-600/60 transition-colors">
            <div className="flex-shrink-0 w-10 h-10 rounded-xl bg-violet-600/20 border border-violet-500/30 flex items-center justify-center">
              <span className="text-xs font-bold text-violet-400">{step.num}</span>
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="font-semibold text-slate-100 mb-1">{step.title}</h3>
              <p className="text-sm text-slate-400 leading-relaxed">{step.desc}</p>
              {step.link && (
                <a href={step.link} target="_blank" rel="noopener noreferrer"
                  className="inline-block mt-2 text-xs text-violet-400 hover:text-violet-300 underline underline-offset-2 transition-colors">
                  {step.linkText}
                </a>
              )}
            </div>
          </div>
        ))}
      </div>

      <Card className="bg-amber-500/5 border-amber-500/20">
        <h3 className="font-semibold text-amber-300 mb-3">📋 Company File Format</h3>
        <p className="text-sm text-slate-400 mb-3">Your JSON/CSV/Excel file <strong className="text-slate-200">must</strong> have these columns:</p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left border-b border-slate-700/50">
                <th className="pb-2 pr-4 text-slate-300 font-medium">Column</th>
                <th className="pb-2 pr-4 text-slate-300 font-medium">Required</th>
                <th className="pb-2 text-slate-300 font-medium">Example</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/30">
              {[
                { col: 'company_name', req: true, ex: 'Acme Corp' },
                { col: 'hr_email', req: true, ex: 'hr@acme.com' },
                { col: 'role', req: false, ex: 'React Developer' },
                { col: 'website', req: false, ex: 'https://acme.com' },
              ].map((r) => (
                <tr key={r.col}>
                  <td className="py-2 pr-4 font-mono text-violet-300">{r.col}</td>
                  <td className="py-2 pr-4">
                    <Badge variant={r.req ? 'error' : 'default'}>{r.req ? 'Required' : 'Optional'}</Badge>
                  </td>
                  <td className="py-2 text-slate-400">{r.ex}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-slate-500 mt-3">Any extra columns automatically become available as <code className="text-violet-400">{"{{column_name}}"}</code> placeholders in your email template.</p>
      </Card>

      <SlideNav currentTab="guide" onNavigate={onNavigate} />
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// Settings Tab
// ─────────────────────────────────────────────────────────
function SettingsTab({ user, authFetch, onOpenAuth, onNavigate, showToast }) {
  const [form, setForm] = useState({
    smtpUser: '',
    smtpPass: '',
    senderName: '',
    dailyLimit: '40',
    delayMs: '5000',
  });
  const [loading, setLoading] = useState(false);
  const [fetchLoading, setFetchLoading] = useState(true);
  const [alert, setAlert] = useState(null);
  const [passSet, setPassSet] = useState(false);

  useEffect(() => {
    (async () => {
      setFetchLoading(true);
      try {
        const res = await authFetch('/api/config');
        const data = await res.json();
        if (data.ok && data.config) {
          setForm((prev) => ({
            ...prev,
            smtpUser: data.config.smtpUser || '',
            senderName: data.config.senderName || '',
            dailyLimit: data.config.dailyLimit || '40',
            delayMs: data.config.delayMs || '5000',
          }));
          setPassSet(data.config.smtpPassSet === 'true');
        } else if (res.status === 401) {
          setAlert({ type: 'warning', message: 'You are in unauthenticated mode. Sign in to save your credentials securely.' });
        }
      } catch (e) {
        setAlert({ type: 'error', message: 'Could not load config. ' + e.message });
      } finally {
        setFetchLoading(false);
      }
    })();
  }, [authFetch, user]);

  const handleSave = async (e) => {
    e.preventDefault();
    setLoading(true);
    setAlert(null);
    try {
      const res = await authFetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (data.ok) {
        setAlert({ type: 'success', message: 'Settings saved successfully to your account!' });
        showToast?.('Settings saved successfully to your account!', 'success');
        if (form.smtpPass) setPassSet(true);
        setForm((f) => ({ ...f, smtpPass: '' }));
      } else {
        setAlert({ type: 'error', message: data.error });
        showToast?.(data.error || 'Failed to save settings', 'error');
      }
    } catch (err) {
      setAlert({ type: 'error', message: err.message });
      showToast?.(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  if (fetchLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="flex items-center gap-3 text-slate-400">
          <svg className="animate-spin h-5 w-5" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          Loading configuration…
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-xl">
      <div>
        <h2 className="text-2xl font-bold text-white mb-1">Settings</h2>
        <p className="text-slate-400 text-sm">Your SMTP credentials and sending preferences are stored securely in your database.</p>
      </div>

      {/* Multi-tenant SaaS Account Card */}
      <Card className="bg-gradient-to-r from-violet-950/40 via-slate-900 to-slate-900 border-violet-500/30">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-violet-600/20 border border-violet-500/30 flex items-center justify-center text-lg">
              🔐
            </div>
            <div>
              <div className="text-xs font-semibold text-violet-300 uppercase tracking-wider">Multi-Tenant SaaS Account</div>
              <div className="text-sm font-medium text-white">
                {user && !user.isGuest ? (
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    {user.email}
                  </span>
                ) : (
                  <span className="text-amber-300">Local / Guest Mode</span>
                )}
              </div>
            </div>
          </div>
          {(!user || user.isGuest) && (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold shadow-md transition-all"
            >
              Sign In / Sign Up
            </button>
          )}
        </div>
        <p className="text-xs text-slate-400 mt-3 border-t border-slate-700/40 pt-2.5">
          {user && !user.isGuest
            ? '✓ Your Gmail credentials and App Password are isolated to your account. No other user can view or overwrite them.'
            : '⚠️ You are currently using guest mode. Sign in to keep your SMTP credentials private and accessible only to you.'}
        </p>
      </Card>

      {alert && <AlertBox type={alert.type} message={alert.message} />}

      <form onSubmit={handleSave} className="space-y-5">
        <Card>
          <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-4">Email Credentials</h3>
          <div className="space-y-4">
            <Input
              id="smtpUser"
              label="Gmail Address"
              type="email"
              placeholder="your@gmail.com"
              value={form.smtpUser}
              onChange={(e) => setForm({ ...form, smtpUser: e.target.value })}
              hint="The Gmail account you'll send from"
              required
            />
            <Input
              id="smtpPass"
              label={passSet ? 'Google App Password (saved — enter new to change)' : 'Google App Password'}
              type="password"
              placeholder={passSet ? '••••••••••••••••' : 'xxxx xxxx xxxx xxxx'}
              value={form.smtpPass}
              onChange={(e) => setForm({ ...form, smtpPass: e.target.value })}
              hint={
                !passSet
                  ? 'Generate at myaccount.google.com/apppasswords — NOT your regular password'
                  : undefined
              }
            />
            <a
              href="https://myaccount.google.com/apppasswords"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-sm font-medium text-cyan-400 hover:text-cyan-300 transition-colors"
            >
              Get your Google App Password
              <ExternalLink className="h-3.5 w-3.5" />
            </a>  
            <Input
              id="senderName"
              label="Your Display Name"
              placeholder="John Doe"
              value={form.senderName}
              onChange={(e) => setForm({ ...form, senderName: e.target.value })}
              hint="Appears as the sender name in recipients' inbox"
              required
            />
          </div>
        </Card>

        <Card>
          <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-4">Sending Limits</h3>
          <div className="grid grid-cols-2 gap-4">
            <Input
              id="dailyLimit"
              label="Daily Send Limit"
              type="number"
              min="1"
              max="500"
              value={form.dailyLimit}
              onChange={(e) => setForm({ ...form, dailyLimit: e.target.value })}
              hint="Gmail allows ~500/day"
            />
            <Input
              id="delayMs"
              label="Delay Between Sends (ms)"
              type="number"
              min="1000"
              step="500"
              value={form.delayMs}
              onChange={(e) => setForm({ ...form, delayMs: e.target.value })}
              hint="≥5000ms recommended"
            />
          </div>
        </Card>

        <Button type="submit" loading={loading} size="lg" className="w-full">
          Save Settings
        </Button>
      </form>

      <SlideNav currentTab="settings" onNavigate={onNavigate} />
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// Compose Tab
// ─────────────────────────────────────────────────────────
function ComposeTab({ template, setTemplate, subject, setSubject, companyFields, authFetch, user, onNavigate, showToast }) {
  const [savingTpl, setSavingTpl] = useState(false);
  const [autoSaveState, setAutoSaveState] = useState('idle'); // 'idle' | 'saving' | 'saved'
  const [tplMsg, setTplMsg] = useState(null);
  const isInitialMount = useRef(true);

  const subjectPlaceholders = extractPlaceholders(subject);
  const bodyPlaceholders = extractPlaceholders(template);
  const allPlaceholders = [...new Set([...subjectPlaceholders, ...bodyPlaceholders])];

  const missingPlaceholders = companyFields.length > 0
    ? allPlaceholders.filter((p) => !companyFields.includes(p))
    : [];

  // Auto-save debounced when subject or template changes (for logged-in users)
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    if (!authFetch || !user || user.isGuest) return;

    setAutoSaveState('saving');
    const timer = setTimeout(async () => {
      try {
        const res = await authFetch('/api/config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ subjectTemplate: subject, bodyTemplate: template }),
        });
        const data = await res.json();
        if (data.ok) {
          setAutoSaveState('saved');
          setTimeout(() => setAutoSaveState('idle'), 2500);
        } else {
          setAutoSaveState('idle');
        }
      } catch {
        setAutoSaveState('idle');
      }
    }, 1500);

    return () => clearTimeout(timer);
  }, [subject, template, authFetch, user]);

  const handleSaveTemplate = async () => {
    if (!authFetch) return;
    setSavingTpl(true);
    setTplMsg(null);
    try {
      const res = await authFetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subjectTemplate: subject, bodyTemplate: template }),
      });
      const data = await res.json();
      if (data.ok) {
        setTplMsg({ type: 'success', text: 'Template saved to your account!' });
        showToast?.('Cold email template saved to your account!', 'success');
        setAutoSaveState('saved');
        setTimeout(() => setTplMsg(null), 3000);
      } else {
        setTplMsg({ type: 'error', text: data.error });
        showToast?.(data.error || 'Failed to save template', 'error');
      }
    } catch (err) {
      setTplMsg({ type: 'error', text: err.message });
      showToast?.(err.message, 'error');
    } finally {
      setSavingTpl(false);
    }
  };

  const insertPlaceholder = (field) => {
    const textarea = document.getElementById('emailBody');
    if (!textarea) {
      setTemplate(template + `{{${field}}}`);
      return;
    }
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const newVal = template.slice(0, start) + `{{${field}}}` + template.slice(end);
    setTemplate(newVal);
    setTimeout(() => {
      textarea.selectionStart = textarea.selectionEnd = start + field.length + 4;
      textarea.focus();
    }, 0);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-white mb-1">Compose Email</h2>
          <p className="text-slate-400 text-sm">
            Write your cold email template. Use <code className="text-violet-400 bg-violet-500/10 px-1 rounded">{"{{field_name}}"}</code> for personalized values.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {autoSaveState === 'saving' && (
            <span className="text-xs text-slate-400 flex items-center gap-1.5">
              <svg className="animate-spin h-3.5 w-3.5 text-violet-400" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              Saving…
            </span>
          )}
          {autoSaveState === 'saved' && (
            <span className="text-xs text-emerald-400 flex items-center gap-1 font-medium bg-emerald-500/10 px-2 py-1 rounded-lg border border-emerald-500/20">
              ✓ Saved to DB
            </span>
          )}
          {user && !user.isGuest && (
            <button
              type="button"
              onClick={handleSaveTemplate}
              disabled={savingTpl}
              className="self-start sm:self-auto px-3.5 py-2 rounded-xl bg-violet-600/30 hover:bg-violet-600/50 border border-violet-500/40 text-violet-200 text-xs font-semibold flex items-center gap-1.5 transition-all shadow-sm"
            >
              <span>💾</span>
              <span>{savingTpl ? 'Saving…' : 'Save Template'}</span>
            </button>
          )}
        </div>
      </div>

      {tplMsg && (
        <AlertBox type={tplMsg.type} message={tplMsg.text} />
      )}

      {companyFields.length > 0 && (
        <Card className="bg-violet-500/5 border-violet-500/20">
          <p className="text-xs font-semibold text-violet-400 uppercase tracking-wider mb-3">Available placeholders from your company file</p>
          <div className="flex flex-wrap gap-2">
            {companyFields.map((field) => (
              <button
                key={field}
                onClick={() => insertPlaceholder(field)}
                className="px-3 py-1.5 rounded-lg text-xs font-mono bg-violet-600/20 text-violet-300 border border-violet-500/30 hover:bg-violet-600/40 transition-colors"
              >
                {`{{${field}}}`}
              </button>
            ))}
          </div>
          <p className="text-xs text-slate-500 mt-2">Click any placeholder to insert it at your cursor position</p>
        </Card>
      )}

      {missingPlaceholders.length > 0 && (
        <AlertBox
          type="error"
          message={`These placeholders are in your template but NOT in the uploaded company file:\n${missingPlaceholders.map((p) => `  • {{${p}}}`).join('\n')}\n\nEither fix your template or re-upload a company file with these columns.`}
        />
      )}

      <div className="space-y-4">
        <Input
          id="emailSubject"
          label="Email Subject"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder={DEFAULT_SUBJECT}
          hint={`Placeholders used: ${subjectPlaceholders.length > 0 ? subjectPlaceholders.map((p) => `{{${p}}}`).join(', ') : 'none'}`}
        />

        <Textarea
          id="emailBody"
          label="Email Body"
          value={template}
          onChange={(e) => setTemplate(e.target.value)}
          rows={18}
          hint={`Placeholders used: ${bodyPlaceholders.length > 0 ? bodyPlaceholders.map((p) => `{{${p}}}`).join(', ') : 'none'}`}
        />
      </div>

      {/* Preview with dummy data */}
      {companyFields.length > 0 && (
        <Card>
          <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-3">Preview</h3>
          <p className="text-xs text-slate-500 mb-3">Showing with placeholder names as-is (actual values filled at send time)</p>
          <div className="space-y-2">
            <div className="flex gap-2 items-center text-sm">
              <span className="text-slate-500 font-medium w-16">Subject:</span>
              <span className="text-slate-200 font-medium">{subject || '(empty)'}</span>
            </div>
            <div className="border-t border-slate-700/50 pt-3 mt-3">
              <pre className="text-sm text-slate-300 whitespace-pre-wrap font-sans leading-relaxed">
                {template || '(empty)'}
              </pre>
            </div>
          </div>
        </Card>
      )}

      <SlideNav currentTab="compose" onNavigate={onNavigate} />
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// Companies Tab
// ─────────────────────────────────────────────────────────
function CompaniesTab({ companies, setCompanies, companyFields, setCompanyFields, onNavigate, showToast }) {
  const [uploading, setUploading] = useState(false);
  const [alert, setAlert] = useState(null);
  const fileRef = useRef(null);

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setAlert(null);

    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/parse-companies', { method: 'POST', body: formData });
      const data = await res.json();

      if (data.ok) {
        setCompanies(data.companies);
        setCompanyFields(data.fields);
        setAlert({ type: 'success', message: `✅ Loaded ${data.count} companies with fields: ${data.fields.join(', ')}` });
        showToast?.(`Loaded ${data.count} companies successfully!`, 'success');
      } else {
        setAlert({ type: 'error', message: data.error });
        showToast?.(data.error || 'Error parsing file', 'error');
      }
    } catch (err) {
      setAlert({ type: 'error', message: err.message });
      showToast?.(err.message, 'error');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) {
      const dt = new DataTransfer();
      dt.items.add(file);
      if (fileRef.current) {
        fileRef.current.files = dt.files;
        handleFileUpload({ target: { files: dt.files } });
      }
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white mb-1">Company List</h2>
        <p className="text-slate-400 text-sm">Upload a JSON, CSV, or Excel file with your target companies.</p>
      </div>

      {alert && <AlertBox type={alert.type} message={alert.message} />}

      {/* Drop zone */}
      <div
        onDrop={handleDrop}
        onDragOver={(e) => e.preventDefault()}
        onClick={() => fileRef.current?.click()}
        className="relative border-2 border-dashed border-slate-600/60 hover:border-violet-500/60 rounded-2xl p-10 text-center cursor-pointer transition-all duration-200 hover:bg-violet-500/5 group"
      >
        <input
          ref={fileRef}
          type="file"
          accept=".json,.csv,.xlsx,.xls"
          className="hidden"
          onChange={handleFileUpload}
        />
        {uploading ? (
          <div className="flex flex-col items-center gap-3">
            <svg className="animate-spin h-8 w-8 text-violet-400" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            <p className="text-slate-400">Parsing file…</p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3">
            <div className="w-14 h-14 rounded-2xl bg-slate-700/60 group-hover:bg-violet-600/20 flex items-center justify-center transition-colors text-3xl">
              📂
            </div>
            <div>
              <p className="text-slate-200 font-medium">Drop your file here, or click to browse</p>
              <p className="text-slate-500 text-sm mt-1">Supports JSON · CSV · Excel (.xlsx)</p>
            </div>
            <p className="text-xs text-slate-600">Required columns: <code className="text-violet-400">company_name</code>, <code className="text-violet-400">hr_email</code></p>
          </div>
        )}
      </div>

      {/* Preview table */}
      {companies.length > 0 && (
        <Card>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-semibold text-slate-100">{companies.length} companies loaded</h3>
              <p className="text-xs text-slate-500 mt-0.5">Fields: {companyFields.join(', ')}</p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setCompanies([]);
                setCompanyFields([]);
                showToast?.('Company list cleared.', 'info');
              }}
            >
              Clear
            </Button>
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-700/50">
            <table className="w-full text-sm">
              <thead className="bg-slate-800/80">
                <tr>
                  {companyFields.map((f) => (
                    <th key={f} className="px-3 py-2.5 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider border-b border-slate-700/50">
                      {f}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/30">
                {companies.slice(0, 10).map((c, i) => (
                  <tr key={i} className="hover:bg-slate-700/20 transition-colors">
                    {companyFields.map((f) => (
                      <td key={f} className="px-3 py-2.5 text-slate-300 max-w-xs truncate">
                        {String(c[f] ?? '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {companies.length > 10 && (
            <p className="text-xs text-slate-500 mt-3 text-center">Showing first 10 of {companies.length} companies</p>
          )}
        </Card>
      )}

      <SlideNav currentTab="companies" onNavigate={onNavigate} />
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// Send Tab
// ─────────────────────────────────────────────────────────
function SendTab({ companies, template, subject, companyFields, authFetch, user, onOpenAuth, onNavigate, showToast }) {
  const [resumeFile, setResumeFile] = useState(null);
  const [allowResend, setAllowResend] = useState(false);
  const [sending, setSending] = useState(false);
  const [logs, setLogs] = useState([]);
  const [stats, setStats] = useState({ sent: 0, failed: 0, skipped: 0, total: 0 });
  const [done, setDone] = useState(false);
  const [alert, setAlert] = useState(null);
  const [resetting, setResetting] = useState(false);
  const logsEndRef = useRef(null);
  const resumeRef = useRef(null);

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  // Validate before send
  const allPlaceholders = [...new Set([
    ...extractPlaceholders(template),
    ...extractPlaceholders(subject),
  ])];
  const missingPlaceholders = companyFields.length > 0
    ? allPlaceholders.filter((p) => !companyFields.includes(p))
    : [];

  const canSend = companies.length > 0 && template.trim() && subject.trim() && missingPlaceholders.length === 0 && !sending;

  const handleSend = async () => {
    if (!canSend) return;
    setAlert(null);
    setSending(true);
    setDone(false);
    setLogs([]);
    setStats({ sent: 0, failed: 0, skipped: 0, total: 0 });
    showToast?.('Starting email campaign...', 'info');

    try {
      const formData = new FormData();
      formData.append('companies', JSON.stringify(companies));
      formData.append('template', template);
      formData.append('subjectTemplate', subject);
      formData.append('allowResend', String(allowResend));
      if (resumeFile) formData.append('resume', resumeFile);

      const response = await authFetch('/api/send-emails', { method: 'POST', body: formData });

      if (!response.ok) {
        const text = await response.text();
        setAlert({ type: 'error', message: `Server error: ${text}` });
        showToast?.(`Error: ${text}`, 'error');
        setSending(false);
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done: streamDone, value } = await reader.read();
        if (streamDone) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop(); // Keep incomplete line

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          try {
            const event = JSON.parse(line.slice(6));

            if (event.type === 'start') {
              setStats((s) => ({ ...s, total: event.total }));
            } else if (event.type === 'sent') {
              setStats({ sent: event.sentCount, failed: event.failedCount, skipped: event.skippedCount, total: companies.length });
              setLogs((l) => [...l, { type: 'sent', company: event.company, email: event.email }]);
            } else if (event.type === 'failed') {
              setStats({ sent: event.sentCount, failed: event.failedCount, skipped: event.skippedCount, total: companies.length });
              setLogs((l) => [...l, { type: 'failed', company: event.company, email: event.email, error: event.error }]);
            } else if (event.type === 'skip') {
              setLogs((l) => [...l, { type: 'skip', company: event.company, email: event.email, reason: event.reason }]);
            } else if (event.type === 'limit_reached') {
              setLogs((l) => [...l, { type: 'info', message: event.message }]);
              showToast?.(event.message, 'warning');
            } else if (event.type === 'error') {
              setAlert({ type: 'error', message: event.message });
              showToast?.(event.message, 'error');
            } else if (event.type === 'done') {
              setStats({ sent: event.sentCount, failed: event.failedCount, skipped: event.skippedCount, total: event.total });
              setDone(true);
              showToast?.(`Campaign completed! Sent: ${event.sentCount}, Failed: ${event.failedCount}`, 'success');
            }
          } catch {
            // ignore parse errors on incomplete SSE lines
          }
        }
      }
    } catch (err) {
      setAlert({ type: 'error', message: err.message });
      showToast?.(err.message, 'error');
    } finally {
      setSending(false);
    }
  };

  const handleResetSent = async () => {
    if (!confirm('This will clear all sent records, allowing you to re-send to everyone. Are you sure?')) return;
    setResetting(true);
    try {
      const res = await authFetch('/api/reset-sent', { method: 'POST' });
      const data = await res.json();
      if (data.ok) {
        setAlert({ type: 'success', message: data.message });
        showToast?.(data.message || 'Sent records cleared.', 'success');
      } else {
        setAlert({ type: 'error', message: data.error });
        showToast?.(data.error || 'Failed to clear records', 'error');
      }
    } catch (err) {
      showToast?.(err.message, 'error');
    } finally {
      setResetting(false);
    }
  };

  const progress = stats.total > 0 ? ((stats.sent + stats.failed + stats.skipped) / stats.total) * 100 : 0;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white mb-1">Send Emails</h2>
        <p className="text-slate-400 text-sm">Review everything below and hit send. Progress streams live.</p>
      </div>

      {alert && <AlertBox type={alert.type} message={alert.message} />}

      {/* Pre-send checklist */}
      <Card>
        <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-4">Pre-flight Checklist</h3>
        <div className="space-y-3">
          {[
            { label: 'Companies loaded', ok: companies.length > 0, detail: companies.length > 0 ? `${companies.length} companies` : 'Go to Companies tab and upload a file' },
            { label: 'Email template', ok: template.trim().length > 0, detail: template.trim() ? 'Template written' : 'Go to Compose tab' },
            { label: 'Subject line', ok: subject.trim().length > 0, detail: subject.trim() ? 'Subject set' : 'Go to Compose tab' },
            { label: 'Placeholder validation', ok: missingPlaceholders.length === 0, detail: missingPlaceholders.length === 0 ? (companyFields.length > 0 ? 'All placeholders valid' : 'Upload company file to validate') : `Missing: ${missingPlaceholders.map((p) => `{{${p}}}`).join(', ')}` },
          ].map((item) => (
            <div key={item.label} className="flex items-center gap-3">
              <div className={cn('w-5 h-5 rounded-full flex items-center justify-center text-xs flex-shrink-0',
                item.ok ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'
              )}>
                {item.ok ? '✓' : '✗'}
              </div>
              <div className="flex-1 min-w-0">
                <span className={cn('text-sm font-medium', item.ok ? 'text-slate-200' : 'text-slate-400')}>
                  {item.label}
                </span>
                <span className="text-xs text-slate-500 ml-2">{item.detail}</span>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Resume upload */}
        <Card>
          <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-3">Resume Attachment</h3>
          <div
            onClick={() => resumeRef.current?.click()}
            className="border-2 border-dashed border-slate-600/60 hover:border-violet-500/60 rounded-xl p-5 text-center cursor-pointer transition-all hover:bg-violet-500/5"
          >
            <input
              ref={resumeRef}
              type="file"
              accept=".pdf"
              className="hidden"
              onChange={(e) => setResumeFile(e.target.files?.[0] || null)}
            />
            {resumeFile ? (
              <div className="space-y-1">
                <div className="text-2xl">📄</div>
                <p className="text-sm text-emerald-400 font-medium">{resumeFile.name}</p>
                <p className="text-xs text-slate-500">{(resumeFile.size / 1024).toFixed(1)} KB</p>
              </div>
            ) : (
              <div className="space-y-1">
                <div className="text-2xl">📎</div>
                <p className="text-sm text-slate-400">Click to upload PDF resume</p>
                <p className="text-xs text-slate-600">Optional — leave empty to send without attachment</p>
              </div>
            )}
          </div>
          {resumeFile && (
            <Button variant="ghost" size="sm" className="w-full mt-2" onClick={() => { setResumeFile(null); if (resumeRef.current) resumeRef.current.value = ''; }}>
              Remove resume
            </Button>
          )}
        </Card>

        {/* Sending options */}
        <Card>
          <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-4">Sending Options</h3>
          <div className="space-y-4">
            <Toggle
              checked={allowResend}
              onChange={setAllowResend}
              label="Allow Resend"
              description="When ON, emails will be sent even to companies you've already emailed before."
            />
            <div className="border-t border-slate-700/50 pt-4">
              <p className="text-xs text-slate-500 mb-3">Permanently clear all sent history (use if you want to start fresh without toggling resend)</p>
              <Button variant="danger" size="sm" onClick={handleResetSent} loading={resetting}>
                🗑️ Reset Sent Records
              </Button>
            </div>
          </div>
        </Card>
      </div>

      {/* Send button */}
      <Button
        variant={sending ? 'secondary' : 'success'}
        size="lg"
        className="w-full"
        onClick={handleSend}
        disabled={!canSend}
        loading={sending}
      >
        {sending ? `Sending… (${stats.sent + stats.failed} / ${stats.total})` : '🚀 Start Sending'}
      </Button>

      {/* Progress */}
      {(sending || done || logs.length > 0) && (
        <div className="space-y-4">
          {/* Stats */}
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: 'Sent', value: stats.sent, variant: 'success' },
              { label: 'Failed', value: stats.failed, variant: 'error' },
              { label: 'Skipped', value: stats.skipped, variant: 'warning' },
            ].map((s) => (
              <Card key={s.label} className="text-center py-4">
                <div className={cn('text-3xl font-bold mb-1',
                  s.variant === 'success' ? 'text-emerald-400' :
                  s.variant === 'error' ? 'text-red-400' : 'text-amber-400'
                )}>
                  {s.value}
                </div>
                <div className="text-xs text-slate-400 font-medium uppercase tracking-wider">{s.label}</div>
              </Card>
            ))}
          </div>

          {/* Progress bar */}
          {stats.total > 0 && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-slate-400">
                <span>Progress</span>
                <span>{Math.round(progress)}%</span>
              </div>
              <div className="h-2 bg-slate-700/60 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-violet-600 to-emerald-500 transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {done && (
            <AlertBox type="success" message={`🎉 Done! Sent: ${stats.sent} | Failed: ${stats.failed} | Skipped: ${stats.skipped}`} />
          )}

          {/* Log stream */}
          <Card className="max-h-80 overflow-y-auto">
            <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-3">Live Log</h3>
            <div className="space-y-1.5 font-mono text-xs">
              {logs.map((log, i) => (
                <div key={i} className={cn('flex gap-2 items-start py-1 px-2 rounded-lg',
                  log.type === 'sent' ? 'bg-emerald-500/10 text-emerald-300' :
                  log.type === 'failed' ? 'bg-red-500/10 text-red-300' :
                  log.type === 'skip' ? 'bg-slate-700/40 text-slate-400' :
                  'bg-blue-500/10 text-blue-300'
                )}>
                  <span className="flex-shrink-0">
                    {log.type === 'sent' ? '✓' : log.type === 'failed' ? '✗' : log.type === 'skip' ? '→' : 'ℹ'}
                  </span>
                  <span className="flex-1 min-w-0">
                    {log.type === 'info' ? log.message : `${log.company} <${log.email || '?'}>`}
                    {log.error && <span className="text-red-400 block">  {log.error}</span>}
                    {log.reason && <span className="text-slate-500 ml-1">({log.reason})</span>}
                  </span>
                </div>
              ))}
              {sending && (
                <div className="flex gap-2 items-center text-slate-500 py-1 px-2">
                  <svg className="animate-spin h-3 w-3" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Processing…
                </div>
              )}
              <div ref={logsEndRef} />
            </div>
          </Card>
        </div>
      )}

      <SlideNav currentTab="send" onNavigate={onNavigate} />
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// Analytics Tab
// ─────────────────────────────────────────────────────────
function AnalyticsTab({ user, authFetch, onNavigate, showToast }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Search & Filter & Pagination states
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(searchInput);
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const load = useCallback(async (p = page, lim = limit, st = statusFilter, q = searchQuery) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(p),
        limit: String(lim),
        status: st,
        search: q,
      });
      const res = await authFetch(`/api/analytics?${params.toString()}`);
      const d = await res.json();
      if (d.ok) {
        setData(d);
      } else {
        setError(d.error);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [authFetch, page, limit, statusFilter, searchQuery]);

  useEffect(() => {
    load(page, limit, statusFilter, searchQuery);
  }, [page, limit, statusFilter, searchQuery, load]);

  const handleRefresh = async () => {
    await load(page, limit, statusFilter, searchQuery);
    showToast?.('Analytics refreshed', 'info');
  };

  const summaryMap = Object.fromEntries(
    (data?.summary || []).map((s) => [s.status, parseInt(s.count, 10)])
  );
  const totalEmails = Object.values(summaryMap).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-white mb-1">Email History & Analytics</h2>
          <p className="text-slate-400 text-sm">
            {user && !user.isGuest
              ? `Campaign performance & full logs for ${user.email}`
              : 'Complete sending history, delivery stats, and logs.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={handleRefresh}>
            ↻ Refresh
          </Button>
        </div>
      </div>

      {error && <AlertBox type="error" message={error} />}

      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: 'Total Emails', value: totalEmails, icon: '📧', color: 'text-blue-400' },
          { label: 'Sent', value: summaryMap.sent || 0, icon: '✅', color: 'text-emerald-400' },
          { label: 'Failed', value: summaryMap.failed || 0, icon: '❌', color: 'text-red-400' },
          { label: 'Skipped', value: summaryMap.skipped || 0, icon: '⏭️', color: 'text-amber-400' },
        ].map((s) => (
          <Card key={s.label} className="text-center">
            <div className="text-2xl mb-1">{s.icon}</div>
            <div className={cn('text-2xl font-bold mb-0.5', s.color)}>{s.value}</div>
            <div className="text-xs text-slate-500 font-medium uppercase tracking-wider">{s.label}</div>
          </Card>
        ))}
      </div>

      {/* Delivery Rate */}
      {totalEmails > 0 && (
        <Card>
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-medium text-slate-300">Overall Delivery Rate</span>
            <span className="text-sm font-bold text-emerald-400">
              {Math.round(((summaryMap.sent || 0) / totalEmails) * 100)}%
            </span>
          </div>
          <div className="h-2.5 bg-slate-700/60 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-emerald-600 to-emerald-400 transition-all duration-300"
              style={{ width: `${((summaryMap.sent || 0) / totalEmails) * 100}%` }}
            />
          </div>
        </Card>
      )}

      {/* Filter and Search Bar */}
      <Card className="p-4 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Status Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-900/60 p-1.5 rounded-xl border border-slate-700/50">
            {[
              { id: 'all', label: 'All', count: totalEmails },
              { id: 'sent', label: 'Sent', count: summaryMap.sent || 0 },
              { id: 'failed', label: 'Failed', count: summaryMap.failed || 0 },
              { id: 'skipped', label: 'Skipped', count: summaryMap.skipped || 0 },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  setStatusFilter(tab.id);
                  setPage(1);
                }}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5',
                  statusFilter === tab.id
                    ? 'bg-violet-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                )}
              >
                <span>{tab.label}</span>
                <span className={cn(
                  'px-1.5 py-0.2 rounded-full text-[10px] font-mono',
                  statusFilter === tab.id ? 'bg-violet-800 text-white' : 'bg-slate-800 text-slate-400'
                )}>
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          {/* Search box & Limit */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <span className="absolute inset-y-0 left-3 flex items-center text-slate-400 pointer-events-none text-xs">
                🔍
              </span>
              <input
                type="text"
                placeholder="Search company or email..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="w-full pl-8 pr-7 py-2 rounded-xl bg-slate-900/80 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-violet-500 transition-all"
              />
              {searchInput && (
                <button
                  onClick={() => setSearchInput('')}
                  className="absolute inset-y-0 right-2.5 flex items-center text-slate-400 hover:text-white text-xs"
                >
                  ✕
                </button>
              )}
            </div>

            <select
              value={limit}
              onChange={(e) => {
                setLimit(parseInt(e.target.value, 10));
                setPage(1);
              }}
              className="bg-slate-900/80 border border-slate-700 rounded-xl px-2.5 py-2 text-xs text-slate-300 focus:outline-none focus:border-violet-500"
            >
              <option value="10">10 / page</option>
              <option value="20">20 / page</option>
              <option value="50">50 / page</option>
              <option value="100">100 / page</option>
            </select>
          </div>
        </div>
      </Card>

      {/* History Table */}
      <Card className="p-0 overflow-hidden">
        <div className="p-4 border-b border-slate-700/50 flex items-center justify-between">
          <h3 className="font-semibold text-slate-100 text-sm">
            Email Delivery Logs {data?.total !== undefined ? `(${data.total})` : ''}
          </h3>
          {loading && (
            <div className="flex items-center gap-2 text-xs text-violet-400">
              <svg className="animate-spin h-3.5 w-3.5" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              Updating…
            </div>
          )}
        </div>

        {data?.items && data.items.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-800/80 text-xs font-semibold text-slate-400 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3 text-left">Company</th>
                  <th className="px-4 py-3 text-left">Recipient Email</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-left">Details / Reason</th>
                  <th className="px-4 py-3 text-left">Sent Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/30 font-sans text-xs sm:text-sm">
                {data.items.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-700/20 transition-colors">
                    <td className="px-4 py-3 text-slate-200 font-medium whitespace-nowrap">
                      {row.company_name}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-400 whitespace-nowrap">
                      {row.hr_email}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Badge
                        variant={
                          row.status === 'sent'
                            ? 'success'
                            : row.status === 'failed'
                            ? 'error'
                            : 'warning'
                        }
                      >
                        {row.status === 'sent' && '✓ Sent'}
                        {row.status === 'failed' && '✗ Failed'}
                        {row.status === 'skipped' && '⏭ Skipped'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs max-w-xs truncate">
                      {row.error_msg ? (
                        <span className={row.status === 'failed' ? 'text-red-300' : 'text-amber-300'}>
                          {row.error_msg}
                        </span>
                      ) : row.status === 'sent' ? (
                        <span className="text-emerald-400/80">Delivered successfully</span>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-400 text-xs whitespace-nowrap font-mono">
                      {new Date(row.sent_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center py-16 px-4">
            <div className="text-4xl mb-3">📭</div>
            <p className="text-slate-300 font-medium">No email records found</p>
            <p className="text-slate-500 text-xs mt-1">
              {searchInput || statusFilter !== 'all'
                ? 'Try adjusting your search query or status filter.'
                : 'Start sending emails in the Send tab to see your records here.'}
            </p>
            {(searchInput || statusFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setStatusFilter('all');
                  setPage(1);
                }}
                className="mt-3 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 transition-colors"
              >
                Clear all filters
              </button>
            )}
          </div>
        )}

        {/* Pagination Bar */}
        {data && data.total > 0 && (
          <div className="p-4 border-t border-slate-700/50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-slate-400">
            <div>
              Showing <span className="font-semibold text-slate-200">{(page - 1) * limit + 1}</span> to{' '}
              <span className="font-semibold text-slate-200">
                {Math.min(page * limit, data.total)}
              </span>{' '}
              of <span className="font-semibold text-slate-200">{data.total}</span> emails
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage(1)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 disabled:opacity-40 disabled:hover:bg-slate-800/80 text-slate-300 transition-colors"
                title="First Page"
              >
                « First
              </button>
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 disabled:opacity-40 disabled:hover:bg-slate-800/80 text-slate-300 transition-colors"
              >
                ‹ Prev
              </button>

              <span className="px-3 py-1 rounded-lg bg-slate-900 border border-slate-700/60 font-mono text-slate-200">
                Page {page} of {data.totalPages || 1}
              </span>

              <button
                type="button"
                disabled={page >= data.totalPages}
                onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 disabled:opacity-40 disabled:hover:bg-slate-800/80 text-slate-300 transition-colors"
              >
                Next ›
              </button>
              <button
                type="button"
                disabled={page >= data.totalPages}
                onClick={() => setPage(data.totalPages)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 disabled:opacity-40 disabled:hover:bg-slate-800/80 text-slate-300 transition-colors"
                title="Last Page"
              >
                Last »
              </button>
            </div>
          </div>
        )}
      </Card>

      <SlideNav currentTab="analytics" onNavigate={onNavigate} />
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// Main App
// ─────────────────────────────────────────────────────────
function AppContent() {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState('guide');
  const [template, setTemplate] = useState(DEFAULT_TEMPLATE);
  const [subject, setSubject] = useState(DEFAULT_SUBJECT);
  const [companies, setCompanies] = useState([]);
  const [companyFields, setCompanyFields] = useState([]);

  // Auth state
  const [user, setUser] = useState(null);
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [showAuthModal, setShowAuthModal] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setUser({ id: 'guest_user', email: 'guest@demo.local', isGuest: true });
      setAuthLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user || null);
      setAuthLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setUser(session?.user || null);
      setAuthLoading(false);
    });

    return () => subscription?.unsubscribe?.();
  }, []);

  const handleSignOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
      setUser(null);
      setSession(null);
      showToast?.('Signed out successfully.', 'info');
    }
  };

  const authFetch = useCallback(
    async (url, options = {}) => {
      const headers = new Headers(options.headers || {});
      if (session?.access_token) {
        headers.set('Authorization', `Bearer ${session.access_token}`);
      }
      return fetch(url, { ...options, headers });
    },
    [session]
  );

  // Restore user's saved templates when they log in
  useEffect(() => {
    if (!user || user.isGuest) return;
    (async () => {
      try {
        const res = await authFetch('/api/config');
        const data = await res.json();
        if (data.ok && data.config) {
          if (data.config.subjectTemplate) setSubject(data.config.subjectTemplate);
          if (data.config.bodyTemplate) setTemplate(data.config.bodyTemplate);
        }
      } catch {
        // ignore load errors on mount
      }
    })();
  }, [user, authFetch]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Background gradient */}
      <div className="fixed inset-0 bg-gradient-to-br from-violet-950/20 via-slate-950 to-slate-950 pointer-events-none" />

      {/* Header */}
      <header className="relative z-10 border-b border-slate-800/60 bg-slate-950/80 backdrop-blur-sm sticky top-0">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-600 to-purple-700 flex items-center justify-center text-lg shadow-lg shadow-violet-900/30">
              📨
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-white leading-tight">Cold Mailer</h1>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold tracking-wide bg-gradient-to-r from-violet-500/20 to-purple-500/20 text-violet-300 border border-violet-500/30">
                  SaaS Multi-User
                </span>
              </div>
              <p className="text-xs text-slate-500">Bulk cold email automation with resume attachment</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {companies.length > 0 && (
              <Badge variant="info">{companies.length} companies</Badge>
            )}

            {/* Auth state button or profile badge */}
            {authLoading ? (
              <div className="w-5 h-5 border-2 border-violet-500/30 border-t-violet-500 rounded-full animate-spin" />
            ) : user && !user.isGuest ? (
              <div className="flex items-center gap-2 bg-slate-900/80 border border-slate-700/60 rounded-xl px-3 py-1.5 text-xs text-slate-300">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span className="font-mono text-slate-200 max-w-[140px] sm:max-w-xs truncate">{user.email}</span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="ml-2 text-slate-400 hover:text-red-300 hover:underline transition-colors"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowAuthModal(true)}
                className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-xs font-semibold shadow-md shadow-violet-900/20 transition-all flex items-center gap-1.5"
              >
                <span>👤</span>
                <span>Sign In / Sign Up</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Auth Modal */}
      <AuthModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        user={user}
        onSignOut={handleSignOut}
        showToast={showToast}
      />

      <div className="relative z-10 max-w-5xl mx-auto px-4 py-6">
        {/* Tab navigation */}
        <nav className="flex gap-1 bg-slate-800/40 backdrop-blur-sm rounded-2xl p-1.5 mb-8 border border-slate-700/40 overflow-x-auto">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'flex-shrink-0 px-4 py-2 rounded-xl text-sm font-medium transition-all duration-200 whitespace-nowrap',
                activeTab === tab.id
                  ? 'bg-slate-700/80 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-700/30'
              )}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        {/* Tab content */}
        <div className="min-h-[600px]">
          {activeTab === 'guide' && <GuideTab onNavigate={setActiveTab} />}
          {activeTab === 'settings' && (
            <SettingsTab
              user={user}
              authFetch={authFetch}
              onOpenAuth={() => setShowAuthModal(true)}
              onNavigate={setActiveTab}
              showToast={showToast}
            />
          )}
          {activeTab === 'compose' && (
            <ComposeTab
              template={template}
              setTemplate={setTemplate}
              subject={subject}
              setSubject={setSubject}
              companyFields={companyFields}
              authFetch={authFetch}
              user={user}
              onNavigate={setActiveTab}
              showToast={showToast}
            />
          )}
          {activeTab === 'companies' && (
            <CompaniesTab
              companies={companies}
              setCompanies={setCompanies}
              companyFields={companyFields}
              setCompanyFields={setCompanyFields}
              onNavigate={setActiveTab}
              showToast={showToast}
            />
          )}
          {activeTab === 'send' && (
            <SendTab
              companies={companies}
              template={template}
              subject={subject}
              companyFields={companyFields}
              authFetch={authFetch}
              user={user}
              onOpenAuth={() => setShowAuthModal(true)}
              onNavigate={setActiveTab}
              showToast={showToast}
            />
          )}
          {activeTab === 'analytics' && (
            <AnalyticsTab
              user={user}
              authFetch={authFetch}
              onNavigate={setActiveTab}
              showToast={showToast}
            />
          )}
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <ToastProvider>
      <AppContent />
    </ToastProvider>
  );
}
