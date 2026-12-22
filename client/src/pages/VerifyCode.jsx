import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { ShieldCheck, RefreshCw, ArrowLeft, CheckCircle2 } from 'lucide-react';

import dummyData from '../assets/dummyData.json';
import { useAuth } from '../context/authContext.js';
import logo from '../assets/logo2.png';
import { consumeAuthRedirect } from '../utils/authRedirect.js';

const VerifyCode = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const auth = useAuth();

  const [pageData] = useState(() => {
    const signUpData = dummyData.signUpPage;
    if (!signUpData) return dummyData.loginPage || null;

    return {
      ...signUpData,
      steps: signUpData.steps?.map((step, index) => (
        index === 1
          ? {
              ...step,
              title: 'Verify your email',
              desc: 'Confirm your email address to continue setting up your account.'
            }
          : step
      )),
      formTitle: 'Verify your email',
      formSubtitle: 'Enter the 6-digit verification code to continue setting up your account.',
      submitLabel: 'Verify & Continue'
    };
  });
  const [activeStep, setActiveStep] = useState(1);
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [resendTimer, setResendTimer] = useState(60);

  const inputRefs = useRef([]);
  const targetEmail = location.state?.email || auth?.user?.email || 'you@email.com';

  useEffect(() => {
    window.scrollTo(0, 0);
    inputRefs.current[0]?.focus();
  }, []);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const interval = setInterval(() => {
      setResendTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [resendTimer]);

  const handleOtpChange = (index, value) => {
    const digit = value.replace(/\D/g, '').slice(-1);
    setErrorMsg('');
    setStatusMsg('');

    const updated = [...otp];
    updated[index] = digit;
    setOtp(updated);

    if (digit && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index, event) => {
    if (event.key === 'Backspace' && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
    if (event.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
    if (event.key === 'ArrowRight' && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (event) => {
    event.preventDefault();
    const pastedDigits = event.clipboardData
      .getData('text')
      .replace(/\D/g, '')
      .slice(0, 6)
      .split('');

    if (!pastedDigits.length) return;

    const updated = ['', '', '', '', '', ''];
    pastedDigits.forEach((char, idx) => {
      updated[idx] = char;
    });
    setOtp(updated);
    setErrorMsg('');

    const nextFocusIndex = Math.min(pastedDigits.length, 5);
    inputRefs.current[nextFocusIndex]?.focus();
  };

  const handleVerifySubmit = async (event) => {
    event.preventDefault();
    const code = otp.join('');

    if (code.length !== 6) {
      setErrorMsg('Please enter the complete 6-digit verification code.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');
    setStatusMsg('');

    try {
      if (typeof auth?.verifyEmailCode !== 'function') {
        throw new Error('Email verification is not available. Please refresh and try again.');
      }
      await auth.verifyEmailCode(targetEmail, code);
      navigate(consumeAuthRedirect(location.state?.redirectTo || '/home'), { replace: true });
    } catch (error) {
      setErrorMsg(error.message || 'Invalid or expired verification code.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendCode = async () => {
    if (resendTimer > 0) return;
    setErrorMsg('');
    setStatusMsg('');

    try {
      if (typeof auth?.resendVerificationCode !== 'function') {
        throw new Error('Resending verification codes is not available right now.');
      }
      await auth.resendVerificationCode(targetEmail);
      setOtp(['', '', '', '', '', '']);
      setResendTimer(60);
      setStatusMsg(`A fresh 6-digit code was sent to ${targetEmail}.`);
      inputRefs.current[0]?.focus();
    } catch (error) {
      setErrorMsg(error.message || 'Unable to resend code right now.');
    }
  };

  const data = pageData || {
    leftHeading: 'Start with the desk',
    leftSubheading: 'Three steps to enter the terminal, track live desk analysis, and scale with automated tools.',
    steps: [
      {
        step: '1',
        title: 'Create your free account',
        desc: 'Instant access to the terminal workspace and member profile.'
      },
      {
        step: '2',
        title: 'Verify your terminal identity',
        desc: 'Confirm your 6-digit security code to activate your session.'
      },
      {
        step: '3',
        title: 'Unlock the live calls & bots',
        desc: 'Activate signals, AI trading products, and academy modules.'
      }
    ],
    formTitle: 'Verify your email',
    formSubtitle: 'Enter the 6-digit verification code sent to your inbox to activate your account.',
    submitLabel: 'Verify & Continue'
  };

  return (
    <div className="min-h-screen bg-[#020602] text-white font-sans selection:bg-[#a3e635] selection:text-black flex flex-col lg:flex-row relative overflow-hidden">
      {/* Subtle Ambient Background Glows */}
      <div className="absolute -top-32 -left-32 w-[480px] h-[480px] bg-lime-500/10 rounded-full blur-[160px] pointer-events-none animate-pulse" />
      <div
        className="absolute -bottom-32 right-1/4 w-[480px] h-[480px] bg-emerald-500/10 rounded-full blur-[160px] pointer-events-none animate-pulse"
        style={{ animationDelay: '1.2s' }}
      />

      {/* ---------------- LEFT GREEN-TO-BLACK SHOWCASE PANEL ---------------- */}
      <section className="w-full lg:w-[53%] p-3 sm:p-5 lg:p-6 flex relative z-10">
        <div
          className="w-full min-h-[540px] lg:min-h-[calc(100vh-3rem)] rounded-[1.75rem] border border-[#a3e635]/35 shadow-[0_30px_90px_rgba(0,0,0,0.95),0_0_38px_rgba(163,230,53,0.10),inset_0_1px_0_rgba(230,255,202,0.22)] backdrop-blur-2xl overflow-hidden flex flex-col justify-center items-center text-center px-6 py-10 sm:px-10 sm:py-12 relative transition-all duration-500"
          style={{
            background:
              'radial-gradient(circle at 50% -10%, rgba(215, 255, 182, 0.88) 0%, rgba(163, 230, 53, 0.58) 26%, rgba(63, 155, 92, 0.38) 48%, rgba(8, 31, 17, 0.96) 72%, #020602 100%)'
          }}
        >
          <div
            className="absolute inset-[1px] rounded-[calc(1.75rem-1px)] border border-white/[0.10] pointer-events-none"
            style={{
              background:
                'linear-gradient(135deg, rgba(255,255,255,0.10), transparent 22%, transparent 72%, rgba(163,230,53,0.10))'
            }}
          />
          <div
            className="w-[140%] h-72 -top-24 left-1/2 -translate-x-1/2 rounded-full blur-3xl opacity-55 pointer-events-none animate-pulse"
            style={{
              position: 'absolute',
              background:
                'radial-gradient(ellipse at center, rgba(255,255,255,0.55), rgba(163,230,53,0.38), transparent 70%)',
              animationDuration: '6s'
            }}
          />
          <div
            className="inset-0 pointer-events-none"
            style={{
              position: 'absolute',
              background:
                'linear-gradient(to bottom, transparent 36%, rgba(3, 2, 6, 0.55) 62%, rgba(1, 1, 2, 0.98) 92%)'
            }}
          />

          <div className="relative z-10 mx-auto w-full max-w-[340px] space-y-5 text-center">
            <Link to="/home" className="inline-flex items-center justify-center group">
              <img
                src={logo}
                alt="Investrade Logo"
                className="h-12 sm:h-14 w-auto object-contain filter drop-shadow-[0_0_22px_rgba(163,230,53,0.65)] group-hover:scale-105 transition-transform duration-300"
              />
            </Link>
            <div className="space-y-1.5">
              <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-white">
                {data.leftHeading}
              </h1>
              <p className="text-xs text-gray-300/90 leading-relaxed max-w-[250px] mx-auto">
                {data.leftSubheading}
              </p>
            </div>
            <div className="space-y-2.5 pt-1 text-left">
              {data.steps.map((item, idx) => {
                const isSelected = activeStep === idx;
                return (
                  <button
                    key={item.step}
                    type="button"
                    onClick={() => setActiveStep(idx)}
                    onMouseEnter={() => setActiveStep(idx)}
                    className={`w-full px-4 py-3 rounded-xl border text-xs flex items-center gap-3 transition-all duration-300 cursor-pointer ${
                      isSelected
                        ? 'bg-white text-black border-white font-semibold shadow-[0_10px_28px_rgba(163,230,53,0.28)] scale-[1.02]'
                        : 'bg-[#091509]/90 hover:bg-[#0d1f0d] text-gray-200 border-white/10 hover:border-[#a3e635]/40 font-medium'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 ${
                        isSelected ? 'bg-black text-white' : 'bg-white/10 text-gray-300'
                      }`}
                    >
                      {item.step}
                    </span>
                    <span className="truncate flex-1">{item.title}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- RIGHT VERIFY CODE FORM PANEL ---------------- */}
      <section className="w-full lg:w-[47%] px-6 py-10 sm:px-12 lg:px-16 flex items-center justify-center relative z-10">
        <div className="w-full max-w-[360px] space-y-5">
          {/* Security Icon & Heading */}
          <div className="text-center space-y-2">
            <div className="mx-auto w-11 h-11 rounded-2xl bg-[#a3e635]/10 border border-[#a3e635]/30 flex items-center justify-center text-[#a3e635] shadow-[0_0_24px_rgba(163,230,53,0.18)]">
              <ShieldCheck className="w-5 h-5" />
            </div>

            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              {data.formTitle}
            </h2>
            <p className="text-xs text-gray-400 leading-relaxed max-w-[290px] mx-auto">
              {data.formSubtitle}
            </p>
            <p className="text-xs font-semibold text-[#a3e635] truncate">
              {targetEmail}
            </p>
          </div>

          {isSubmitting && (
            <p role="status" className="text-center text-xs text-gray-400">
              Verifying your security code…
            </p>
          )}

          {errorMsg && (
            <p
              role="alert"
              className="rounded-lg border border-red-400/20 bg-red-400/10 px-3 py-2 text-center text-xs text-red-300"
            >
              {errorMsg}
            </p>
          )}

          {statusMsg && (
            <p
              role="status"
              className="rounded-lg border border-[#a3e635]/30 bg-[#a3e635]/10 px-3 py-2 text-center text-xs text-[#a3e635] flex items-center justify-center gap-1.5"
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{statusMsg}</span>
            </p>
          )}

          {/* 6-Digit OTP Form */}
          <form onSubmit={handleVerifySubmit} className="space-y-5">
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-gray-200 text-center">
                6-Digit Verification Code
              </label>

              <div className="grid grid-cols-6 gap-2 sm:gap-2.5" onPaste={handlePaste}>
                {otp.map((digit, index) => (
                  <input
                    key={index}
                    ref={(el) => {
                      inputRefs.current[index] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    autoComplete={index === 0 ? 'one-time-code' : 'off'}
                    maxLength={1}
                    aria-label={`Verification digit ${index + 1}`}
                    value={digit}
                    onChange={(event) => handleOtpChange(index, event.target.value)}
                    onKeyDown={(event) => handleKeyDown(index, event)}
                    className="w-full h-12 sm:h-13 rounded-xl border border-white/10 bg-white/[0.08] text-center text-base sm:text-lg font-black text-white outline-none transition focus:border-[#a3e635]/70 focus:bg-white/[0.12] focus:ring-2 focus:ring-[#a3e635]/20"
                  />
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting || otp.join('').length !== 6}
              className="w-full rounded-xl bg-gradient-to-r from-[#a3e635] to-[#bef264] px-4 py-3 text-sm font-black text-[#071006] shadow-[0_8px_24px_rgba(163,230,53,0.16)] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
            >
              {isSubmitting ? 'Verifying…' : data.submitLabel || 'Verify & Continue'}
            </button>
          </form>

          {/* Resend Code & Back Link */}
          <div className="space-y-3 pt-1 text-center">
            <div className="text-xs text-gray-400">
              Didn&apos;t receive the code?{' '}
              <button
                type="button"
                onClick={handleResendCode}
                disabled={resendTimer > 0}
                className={`inline-flex items-center gap-1 font-bold transition-colors ${
                  resendTimer > 0
                    ? 'text-gray-500 cursor-not-allowed'
                    : 'text-[#a3e635] hover:text-[#bef264] underline underline-offset-4 cursor-pointer'
                }`}
              >
                <RefreshCw className="w-3 h-3" />
                <span>{resendTimer > 0 ? `Resend in ${resendTimer}s` : 'Resend code'}</span>
              </button>
            </div>

            <div>
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 text-xs text-gray-400 hover:text-white font-semibold transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Sign in</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default VerifyCode;