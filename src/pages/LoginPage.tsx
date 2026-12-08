import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Eye,
  EyeOff,
  Lock,
  Mail,
  Shield,
  Building2,
  AlertCircle,
  Info,
  ArrowRight,
  ExternalLink,
} from 'lucide-react';
import { AuthSplitLayout } from '../components/AuthSplitLayout';
import { useFacilitySession } from '../context/FacilitySessionContext';
import { loginAccount, requestPasswordReset, type UserRole } from '../services/authService';
import { validateEmail } from '../utils/validation';

export const LoginPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { setSession } = useFacilitySession();

  const initialRole: UserRole =
    searchParams.get('role') === 'admin' ? 'admin' : 'facility_manager';

  const [role, setRole] = useState<UserRole>(initialRole);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [statusMessage, setStatusMessage] = useState<{
    type: 'info' | 'error';
    text: string;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Forgot password inline mode
  const [forgotMode, setForgotMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetStatus, setResetStatus] = useState<{
    type: 'info' | 'error';
    text: string;
  } | null>(null);
  const [isResetting, setIsResetting] = useState(false);

  useEffect(() => {
    const paramRole = searchParams.get('role') === 'admin' ? 'admin' : 'facility_manager';
    setRole(paramRole);
  }, [searchParams]);

  useEffect(() => {
    const state = location.state as { authRequiredMessage?: string } | null;
    if (state?.authRequiredMessage) {
      setStatusMessage({
        type: 'info',
        text: state.authRequiredMessage,
      });
    }
  }, [location.state]);

  const handleRoleSwitch = (nextRole: UserRole) => {
    setRole(nextRole);
    setStatusMessage(null);
    setErrors({});
    setForgotMode(false);
    setSearchParams(nextRole === 'admin' ? { role: 'admin' } : {});
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);

    const emailErr = validateEmail(email);
    const passwordErr = !password ? 'Password is required.' : undefined;

    if (emailErr || passwordErr) {
      setErrors({ email: emailErr ?? undefined, password: passwordErr });
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    const result = await loginAccount({
      email,
      password,
      rememberMe,
      role,
    });

    setIsSubmitting(false);

    if (result.ok) {
      if (result.token) {
        setSession({
          token: result.token,
          user: result.user ?? {
            fullName: email.trim().split('@')[0] || (role === 'admin' ? 'Administrator' : 'Facility Manager'),
            email: email.trim(),
            role,
          },
          facility: result.facility ?? null,
        });
        navigate(role === 'admin' ? '/admin' : '/app', { replace: true });
        return;
      }
      setStatusMessage({
        type: 'error',
        text: 'Authentication verified, but no session token was returned by the server.',
      });
      return;
    }

    setStatusMessage({
      type: result.code === 'BACKEND_NOT_CONFIGURED' ? 'info' : 'error',
      text: result.message,
    });
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetStatus(null);
    const emailErr = validateEmail(resetEmail);
    if (emailErr) {
      setResetError(emailErr);
      return;
    }
    setResetError(null);
    setIsResetting(true);

    const result = await requestPasswordReset(resetEmail, role);
    setIsResetting(false);

    setResetStatus({
      type: result.code === 'BACKEND_NOT_CONFIGURED' ? 'info' : result.ok ? 'info' : 'error',
      text: result.message,
    });
  };

  return (
    <AuthSplitLayout
      asideBadge={role === 'admin' ? 'Controlled Admin Entry' : 'Facility Access'}
      asideTitle={
        role === 'admin'
          ? 'Central Governance for Connected Medicine Networks.'
          : 'Welcome Back to Your Healthcare Supply Network.'
      }
      asideDescription={
        role === 'admin'
          ? 'Administrators oversee network integrity, facility verification, and supply coordination across regional healthcare hubs.'
          : 'Sign in to access your facility account as MEDBRIDGE transitions healthcare teams from reactive tracking to proactive supply resilience.'
      }
    >
      <div>
        <h1 className="text-3xl font-medium text-[#0A1628] sm:text-[2.15rem]">
          {forgotMode ? 'Reset Your Password' : 'Sign in to MEDBRIDGE'}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          {forgotMode
            ? 'Enter the email address associated with your account to request a password reset.'
            : 'Select your access role and enter your credentials to continue.'}
        </p>

        {/* Role Selector: Facility Manager vs Administrator */}
        <div
          className="mt-6 grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-[#F6F7F8] p-1.5"
          role="tablist"
          aria-label="Account Role"
        >
          <button
            type="button"
            role="tab"
            aria-selected={role === 'facility_manager'}
            onClick={() => handleRoleSwitch('facility_manager')}
            className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-xs font-semibold transition-all sm:text-sm ${
              role === 'facility_manager'
                ? 'bg-white text-[#0A1628] shadow-xs ring-1 ring-slate-200'
                : 'text-slate-600 hover:text-[#0A1628]'
            }`}
          >
            <Building2 className="h-4 w-4 text-[#0F766E]" />
            <span>Facility Manager</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={role === 'admin'}
            onClick={() => handleRoleSwitch('admin')}
            className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-xs font-semibold transition-all sm:text-sm ${
              role === 'admin'
                ? 'bg-[#0A1628] text-white shadow-xs'
                : 'text-slate-600 hover:text-[#0A1628]'
            }`}
          >
            <Shield className="h-4 w-4 text-[#6EE7B7]" />
            <span>Administrator</span>
          </button>
        </div>

        {/* Dedicated Admin Portal Notice */}
        {role === 'admin' && (
          <div className="mt-4 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 text-xs leading-relaxed text-slate-600">
            <div className="flex items-start gap-2.5">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" />
              <div>
                <p className="font-semibold text-[#0A1628]">
                  Administrator Entry Point (admin.medbridge.in)
                </p>
                <p className="mt-1">
                  Administrators will operate through the dedicated{' '}
                  <span className="inline-flex items-center gap-0.5 font-mono font-medium text-[#0F766E]">
                    admin.medbridge.in
                    <ExternalLink className="h-3 w-3" />
                  </span>{' '}
                  portal. Administrator accounts are provisioned internally and are not available via
                  public sign-up.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Forgot Password Flow */}
        {forgotMode ? (
          <form onSubmit={handleResetSubmit} className="mt-6 space-y-5" noValidate>
            <div>
              <label htmlFor="reset-email" className="block text-sm font-medium text-[#0A1628]">
                Email Address
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="reset-email"
                  type="email"
                  autoComplete="email"
                  value={resetEmail}
                  onChange={(e) => {
                    setResetEmail(e.target.value);
                    if (resetError) setResetError(null);
                  }}
                  placeholder={role === 'admin' ? 'admin@facility-domain.org' : 'manager@hospital.org'}
                  className={`w-full rounded-lg border bg-white py-2.5 pl-10 pr-3.5 text-sm text-[#0A1628] placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                    resetError
                      ? 'border-red-400 focus:ring-red-200'
                      : 'border-slate-300 focus:border-[#0F766E] focus:ring-[#D1FAE5]'
                  }`}
                />
              </div>
              {resetError && <p className="mt-1.5 text-xs text-red-600">{resetError}</p>}
            </div>

            {resetStatus && (
              <div
                role="status"
                className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs leading-relaxed ${
                  resetStatus.type === 'error'
                    ? 'border-red-200 bg-red-50 text-red-800'
                    : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#115E59]'
                }`}
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{resetStatus.text}</span>
              </div>
            )}

            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                type="submit"
                disabled={isResetting}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#115E59] disabled:opacity-60"
              >
                {isResetting ? 'Sending Request...' : 'Send Reset Instructions'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setForgotMode(false);
                  setResetStatus(null);
                  setResetError(null);
                }}
                className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                Back to Login
              </button>
            </div>
          </form>
        ) : (
          /* Standard Login Form */
          <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
            <div>
              <label htmlFor="login-email" className="block text-sm font-medium text-[#0A1628]">
                Email Address
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                  }}
                  placeholder={role === 'admin' ? 'administrator@medbridge.in' : 'name@facility.org'}
                  className={`w-full rounded-lg border bg-white py-2.5 pl-10 pr-3.5 text-sm text-[#0A1628] placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                    errors.email
                      ? 'border-red-400 focus:ring-red-200'
                      : 'border-slate-300 focus:border-[#0F766E] focus:ring-[#D1FAE5]'
                  }`}
                />
              </div>
              {errors.email && <p className="mt-1.5 text-xs text-red-600">{errors.email}</p>}
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="login-password" className="block text-sm font-medium text-[#0A1628]">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setForgotMode(true);
                    setResetEmail(email);
                    setStatusMessage(null);
                  }}
                  className="text-xs font-semibold text-[#0F766E] transition-colors hover:text-[#115E59]"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
                  }}
                  placeholder="Enter your password"
                  className={`w-full rounded-lg border bg-white py-2.5 pl-10 pr-11 text-sm text-[#0A1628] placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                    errors.password
                      ? 'border-red-400 focus:ring-red-200'
                      : 'border-slate-300 focus:border-[#0F766E] focus:ring-[#D1FAE5]'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition-colors hover:text-slate-700"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && <p className="mt-1.5 text-xs text-red-600">{errors.password}</p>}
            </div>

            <div className="flex items-center justify-between">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-600">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#0F766E] focus:ring-[#0F766E]"
                />
                <span>Remember me on this device</span>
              </label>
            </div>

            {statusMessage && (
              <div
                role="status"
                className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs leading-relaxed ${
                  statusMessage.type === 'error'
                    ? 'border-red-200 bg-red-50 text-red-800'
                    : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#115E59]'
                }`}
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{statusMessage.text}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-6 py-3 text-sm font-semibold text-white shadow-xs transition-all hover:bg-[#115E59] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] focus-visible:ring-offset-2 disabled:opacity-60"
            >
              {isSubmitting
                ? 'Verifying Credentials...'
                : role === 'admin'
                  ? 'Continue to Admin Login'
                  : 'Login to Facility Account'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        )}

        {/* Footer Link to Sign Up */}
        <div className="mt-7 border-t border-slate-100 pt-5 text-center text-sm text-slate-600">
          {role === 'facility_manager' ? (
            <p>
              New healthcare facility?{' '}
              <Link
                to="/signup"
                className="font-semibold text-[#0F766E] transition-colors hover:text-[#115E59]"
              >
                Register as Facility Manager
              </Link>
            </p>
          ) : (
            <p className="text-xs text-slate-500">
              Need a Facility Manager account instead?{' '}
              <Link to="/signup" className="font-semibold text-[#0F766E] hover:text-[#115E59]">
                Facility Sign Up
              </Link>
            </p>
          )}
        </div>
      </div>
    </AuthSplitLayout>
  );
};
