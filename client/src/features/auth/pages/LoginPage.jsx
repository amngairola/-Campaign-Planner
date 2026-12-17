import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../../app/providers/AuthProvider';
import { useToast } from '../../../app/providers/ToastProvider';
import Alert from '../../../components/common/Alert';
import Spinner from '../../../components/common/Spinner';
import AuthLayout from '../../../components/layout/AuthLayout';
import { extractApiError } from '../../../lib/apiClient';

const SHOW_DEMO_CREDENTIALS =
  import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO_CREDENTIALS === 'true';

const DEMO_ACCOUNTS = [
  {
    role: 'MARKETING_USER',
    title: 'Marketing User',
    email: 'marketing@connected.edu',
    password: 'Marketing@123',
    badgeClasses: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
    permissions:
      'Full access to create/manage campaigns, run LangGraph planning workflows, approve plans, edit/approve assets, and execute simulated launches.',
  },
  {
    role: 'ADMISSIONS_ADVISOR',
    title: 'Admissions Advisor',
    email: 'admissions@connected.edu',
    password: 'Admissions@123',
    badgeClasses: 'bg-amber-50 text-amber-800 ring-amber-200',
    permissions:
      'Restricted from campaign planning and receives HTTP 403 on planner APIs and protected campaign routes via backend & frontend RBAC.',
  },
];

export default function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const toast = useToast();

  const [formData, setFormData] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleCopy = async (label, value) => {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        toast.success(`${label} copied to clipboard.`);
      } else {
        toast.info(`${label}: ${value}`);
      }
    } catch {
      toast.info(`${label}: ${value}`);
    }
  };

  const handleFillAccount = (account) => {
    setError('');
    setFormData({ email: account.email, password: account.password });
    toast.info(`Filled credentials for ${account.title}.`);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

    if (!formData.email.trim() || !formData.password) {
      setError('Please enter both your email address and password.');
      return;
    }

    setSubmitting(true);
    try {
      const user = await login({
        email: formData.email.trim(),
        password: formData.password,
      });
      toast.success(`Welcome back, ${user.name}.`);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      const { message } = extractApiError(err, 'Unable to sign in. Please verify your details.');
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Sign in to EDMO 360"
      subtitle="Access Connected University's campaign planning workspace."
    >
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <Alert variant="error" message={error} />

        <div>
          <label htmlFor="email" className="block text-sm font-medium text-slate-700">
            University email <span className="text-rose-500">*</span>
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={formData.email}
            onChange={handleChange}
            placeholder="you@connected.edu"
            className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-xs transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="password" className="block text-sm font-medium text-slate-700">
            Password <span className="text-rose-500">*</span>
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={formData.password}
            onChange={handleChange}
            placeholder="Enter your password"
            className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-xs transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="flex w-full items-center justify-center rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 focus:ring-2 focus:ring-indigo-500/40 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? <Spinner label="Signing in..." size="sm" /> : 'Sign in'}
        </button>

        <p className="text-center text-sm text-slate-600">
          Need a Marketing User account?{' '}
          <Link to="/register" className="font-semibold text-indigo-600 hover:text-indigo-500">
            Create an account
          </Link>
        </p>
      </form>

      {SHOW_DEMO_CREDENTIALS && (
        <section
          aria-label="Demo credentials"
          className="mt-6 border-t border-slate-200 pt-5"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              Demo Credentials
            </h3>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
              Demo / Dev Mode
            </span>
          </div>
          <p className="mb-3 text-xs text-slate-500">
            Use the seeded accounts below (run <code className="font-mono">npm run seed</code> in{' '}
            <code className="font-mono">server/</code>) to verify both roles.
          </p>

          <div className="space-y-3">
            {DEMO_ACCOUNTS.map((account) => (
              <div
                key={account.email}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">{account.title}</span>
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${account.badgeClasses}`}
                    >
                      {account.role}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleFillAccount(account)}
                    className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-50"
                  >
                    Fill Form
                  </button>
                </div>

                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
                  {account.permissions}
                </p>

                <div className="mt-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                    <span className="truncate font-mono text-[11px] text-slate-800">
                      {account.email}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(`${account.title} email`, account.email)}
                      className="shrink-0 font-semibold text-indigo-600 hover:text-indigo-500"
                    >
                      Copy email
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                    <span className="truncate font-mono text-[11px] text-slate-800">
                      {account.password}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(`${account.title} password`, account.password)}
                      className="shrink-0 font-semibold text-indigo-600 hover:text-indigo-500"
                    >
                      Copy password
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </AuthLayout>
  );
}
