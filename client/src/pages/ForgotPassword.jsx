import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, KeyRound, LoaderCircle, Mail } from 'lucide-react';
import { useAuth } from '../context/authContext.js';
import logo from '../assets/logo2.png';

const inputClassName = 'w-full rounded-xl border border-white/10 bg-white/[0.06] px-4 py-3 text-sm text-white outline-none transition placeholder:text-gray-500 focus:border-[#a3e635]/60 focus:ring-2 focus:ring-[#a3e635]/15';

const ForgotPassword = () => {
  const {
    requestPasswordReset,
    verifyPasswordResetCode,
    completePasswordReset
  } = useAuth();
  const [step, setStep] = useState('request');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [verificationToken, setVerificationToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [resendSeconds, setResendSeconds] = useState(0);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (resendSeconds <= 0) return undefined;
    const timerId = window.setTimeout(() => {
      setResendSeconds((seconds) => Math.max(0, seconds - 1));
    }, 1000);
    return () => window.clearTimeout(timerId);
  }, [resendSeconds]);

  const handleRequestCode = async (event) => {
    event.preventDefault();
    setIsSubmitting(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await requestPasswordReset(email.trim());
      setStep('verify');
      setCode('');
      setResendSeconds(60);
      setStatusMessage('Check your inbox and spam folder. For your security, never share this code.');
    } catch (error) {
      setErrorMessage(error.message || 'The reset request could not be completed. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendCode = async () => {
    if (resendSeconds > 0 || isSubmitting) return;
    setIsSubmitting(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await requestPasswordReset(email.trim());
      setCode('');
      setResendSeconds(60);
      setStatusMessage('A fresh reset code was sent. Check your inbox and spam folder. Never share this code.');
    } catch (error) {
      setErrorMessage(error.message || 'A new reset code could not be requested.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyCode = async (event) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      setErrorMessage('Enter the complete 6-digit code.');
      return;
    }
    setIsSubmitting(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const result = await verifyPasswordResetCode(email.trim(), code);
      setVerificationToken(result.verificationToken);
      setStep('reset');
      setStatusMessage('Your email is verified. Choose a new password.');
    } catch (error) {
      setErrorMessage(error.message || 'The code could not be verified.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetPassword = async (event) => {
    event.preventDefault();
    if (password !== confirmPassword) {
      setErrorMessage('Your passwords do not match.');
      return;
    }
    setIsSubmitting(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await completePasswordReset(email.trim(), verificationToken, password);
      setVerificationToken('');
      setPassword('');
      setConfirmPassword('');
      setStep('complete');
    } catch (error) {
      setErrorMessage(error.message || 'Your password could not be reset.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const startOver = () => {
    setStep('request');
    setCode('');
    setVerificationToken('');
    setPassword('');
    setConfirmPassword('');
    setErrorMessage('');
    setStatusMessage('');
    setResendSeconds(0);
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#020602] px-4 py-10 font-sans text-white selection:bg-[#a3e635] selection:text-black sm:px-6">
      <div className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-lime-500/10 blur-[140px]" />
      <div className="pointer-events-none absolute -bottom-40 -right-20 h-96 w-96 rounded-full bg-emerald-500/10 blur-[140px]" />

      <section className="relative z-10 w-full max-w-md rounded-3xl border border-white/[0.09] bg-[#080d09]/90 p-6 shadow-[0_28px_90px_rgba(0,0,0,0.65)] backdrop-blur-xl sm:p-9">
        <div className="mb-8 flex justify-center">
          <Link to="/home" aria-label="Investrade home">
            <img src={logo} alt="Investrade" className="h-12 w-auto object-contain" />
          </Link>
        </div>

        {step === 'complete' ? (
          <div className="space-y-5 text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#a3e635]/25 bg-[#a3e635]/10 text-[#bef264]">
              <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-xl font-bold text-white sm:text-2xl">Password reset complete</h1>
              <p className="mt-2 text-sm leading-relaxed text-gray-400">
                Your new password is ready to use. Sign in with your updated credentials.
              </p>
            </div>
            <Link
              to="/login"
              replace
              className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-gradient-to-r from-[#a3e635] to-[#bef264] px-4 py-3 text-sm font-bold text-[#071006] transition hover:brightness-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#a3e635]/60"
            >
              Return to sign in
            </Link>
          </div>
        ) : (
          <>
            <div className="mb-7 text-center">
              <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-[#a3e635]/20 bg-[#a3e635]/[0.08] text-[#bef264]">
                {step === 'request' ? <Mail className="h-5 w-5" aria-hidden="true" /> : <KeyRound className="h-5 w-5" aria-hidden="true" />}
              </span>
              <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
                {step === 'request' ? 'Forgot your password?' : step === 'verify' ? 'Check your email' : 'Set a new password'}
              </h1>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-gray-400">
                {step === 'request'
                  ? 'Enter your account email and we’ll send a secure reset code if it is eligible.'
                  : step === 'verify'
                    ? `Enter the 6-digit reset code sent to ${email.trim()}.`
                    : 'Choose a strong password you have not used for this account.'}
              </p>
            </div>

            {errorMessage && (
              <p role="alert" className="mb-4 rounded-xl border border-rose-400/20 bg-rose-400/[0.08] px-3.5 py-3 text-sm text-rose-200">
                {errorMessage}
              </p>
            )}
            {statusMessage && (
              <p role="status" aria-live="polite" className="mb-4 rounded-xl border border-emerald-300/15 bg-emerald-300/[0.06] px-3.5 py-3 text-sm leading-relaxed text-emerald-100">
                {statusMessage}
              </p>
            )}

            {step === 'request' && (
              <form onSubmit={handleRequestCode} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="reset-email" className="block text-xs font-semibold text-gray-200">Account email</label>
                  <input
                    id="reset-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={254}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@email.com"
                    className={inputClassName}
                  />
                </div>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#a3e635] to-[#bef264] px-4 py-3 text-sm font-bold text-[#071006] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSubmitting && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  {isSubmitting ? 'Sending secure code…' : 'Send reset code'}
                </button>
              </form>
            )}

            {step === 'verify' && (
              <form onSubmit={handleVerifyCode} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="reset-code" className="block text-xs font-semibold text-gray-200">6-digit reset code</label>
                  <input
                    id="reset-code"
                    name="code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    required
                    value={code}
                    onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className={`${inputClassName} text-center font-mono text-lg tracking-[0.35em]`}
                  />
                </div>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#a3e635] to-[#bef264] px-4 py-3 text-sm font-bold text-[#071006] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSubmitting && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  {isSubmitting ? 'Verifying code…' : 'Verify code'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleResendCode()}
                  disabled={resendSeconds > 0 || isSubmitting}
                  className="min-h-10 w-full rounded-lg px-3 py-2 text-xs font-semibold text-gray-300 transition hover:text-[#bef264] disabled:cursor-not-allowed disabled:text-gray-600"
                >
                  {resendSeconds > 0 ? `Resend code in ${resendSeconds}s` : 'Resend code'}
                </button>
              </form>
            )}

            {step === 'reset' && (
              <form onSubmit={handleResetPassword} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="new-password" className="block text-xs font-semibold text-gray-200">New password</label>
                  <div className="relative">
                    <input
                      id="new-password"
                      name="newPassword"
                      type={showPasswords ? 'text' : 'password'}
                      autoComplete="new-password"
                      minLength={8}
                      maxLength={72}
                      required
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="At least 8 characters"
                      className={`${inputClassName} pr-12`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasswords((visible) => !visible)}
                      aria-label={showPasswords ? 'Hide passwords' : 'Show passwords'}
                      className="absolute inset-y-0 right-0 flex items-center px-4 text-gray-400 transition hover:text-[#a3e635]"
                    >
                      {showPasswords ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                    </button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="confirm-password" className="block text-xs font-semibold text-gray-200">Confirm new password</label>
                  <input
                    id="confirm-password"
                    name="confirmPassword"
                    type={showPasswords ? 'text' : 'password'}
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={72}
                    required
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    placeholder="Re-enter your new password"
                    className={inputClassName}
                  />
                </div>
                <p className="text-[11px] leading-relaxed text-gray-500">Use at least 8 characters. Your password is stored securely as a hash.</p>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#a3e635] to-[#bef264] px-4 py-3 text-sm font-bold text-[#071006] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSubmitting && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  {isSubmitting ? 'Updating password…' : 'Reset password'}
                </button>
              </form>
            )}

            <div className="mt-6 flex flex-col items-center gap-3 border-t border-white/[0.07] pt-5">
              {step !== 'request' && (
                <button
                  type="button"
                  onClick={startOver}
                  className="text-xs font-semibold text-gray-400 transition hover:text-white"
                >
                  Use a different email
                </button>
              )}
              <Link
                to="/login"
                className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-gray-400 transition hover:text-[#bef264] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#a3e635]/50"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back to sign in
              </Link>
            </div>
          </>
        )}
      </section>
    </main>
  );
};

export default ForgotPassword;
