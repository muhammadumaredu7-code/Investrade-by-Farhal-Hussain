import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';

import dummyData from '../assets/dummyData.json';
import GoogleSignInButton from '../components/auth/GoogleSignInButton.jsx';
import { useAuth } from '../context/authContext.js';
import logo from '../assets/logo2.png';
import { consumeAuthRedirect, getPendingAuthRedirect } from '../utils/authRedirect.js';

const inputClassName = 'w-full rounded-xl border border-white/10 bg-white/[0.08] px-4 py-3 text-sm text-white outline-none transition placeholder:text-gray-500 focus:border-[#a3e635]/60 focus:ring-2 focus:ring-[#a3e635]/15';

const SignUp = () => {
  const navigate = useNavigate();
  const { signInWithGoogle, signUpWithEmail } = useAuth();
  const [pageData] = useState(() => dummyData.signUpPage || null);
  const [activeStep, setActiveStep] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const googleSubmitRef = useRef(false);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const handleGoogleCredential = async (credential, error) => {
    if (error) {
      setErrorMsg(error);
      return;
    }
    if (!credential) return;
    if (googleSubmitRef.current) return;
    googleSubmitRef.current = true;
    setIsSubmitting(true);
    setErrorMsg('');
    try {
      await signInWithGoogle(credential);
      navigate(consumeAuthRedirect(), { replace: true });
    } catch (error) {
      setErrorMsg(error.message || 'Google sign-up could not be completed.');
    } finally {
      googleSubmitRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleEmailSignUp = async (event) => {
    event.preventDefault();
    setIsSubmitting(true);
    setErrorMsg('');
    try {
      await signUpWithEmail(name, email, password);
      navigate('/verify-code', {
        replace: true,
        state: {
          email: email.trim(),
          redirectTo: getPendingAuthRedirect() || '/home'
        }
      });
    } catch (error) {
      setErrorMsg(error.message || 'Account creation could not be completed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const data = pageData || {
    leftHeading: 'Start with the desk',
    leftSubheading: 'Three steps, and the first two cost nothing.',
    steps: [
      {
        step: '1',
        title: 'Create your free account'
      },
      {
        step: '2',
        title: 'See the record and the analysis'
      },
      {
        step: '3',
        title: 'Unlock the live calls'
      }
    ],
    formTitle: 'Create your account',
    formSubtitle: 'Free to join — the desk record, its analysis and the Academy from the start.',
    submitLabel: 'Create account',
    disclaimer:
      'By creating an account you agree to the Terms and Privacy Policy. Signals are education, not financial advice.'
  };

  return (
    <div className="min-h-screen bg-[#020602] text-white font-sans selection:bg-[#a3e635] selection:text-black flex flex-col lg:flex-row relative overflow-hidden">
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
          {/* Animated Ambient Light Sweep */}
          <div
            className="w-[140%] h-72 -top-24 left-1/2 -translate-x-1/2 rounded-full blur-3xl opacity-55 pointer-events-none animate-pulse"
            style={{
              position: 'absolute',
              background:
                'radial-gradient(ellipse at center, rgba(255,255,255,0.55), rgba(163,230,53,0.38), transparent 70%)',
              animationDuration: '6s'
            }}
          />

          {/* Smooth Dark Bottom Vignette */}
          <div
            className="inset-0 pointer-events-none"
            style={{
              position: 'absolute',
              background:
                'linear-gradient(to bottom, transparent 36%, rgba(3, 2, 6, 0.55) 62%, rgba(1, 1, 2, 0.98) 92%)'
            }}
          />

          {/* Centered Content Block */}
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

            {/* 3 Interactive Step Pills */}
            <div className="space-y-2.5 pt-1 text-left">
              {data.steps.map((item, idx) => {
                const isSelected = activeStep === idx;
                return (
                  <button
                    key={item.step}
                    type="button"
                    onClick={() => setActiveStep(idx)}
                    onMouseEnter={() => setActiveStep(idx)}
                    className={`w-full min-h-11 px-4 py-3 rounded-xl border text-xs flex items-center gap-3 transition-all duration-300 cursor-pointer ${
                      isSelected
                        ? 'bg-white text-black border-white font-semibold shadow-[0_10px_28px_rgba(163,230,53,0.28)] scale-[1.02]'
                        : 'bg-[#091509]/90 hover:bg-[#0d1f0d] text-gray-200 border-white/10 hover:border-[#a3e635]/40 font-medium'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 transition-colors ${
                        isSelected
                          ? 'bg-black text-white'
                          : 'bg-white/10 text-gray-300'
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

      {/* ---------------- RIGHT SIGNUP FORM PANEL ---------------- */}
      <section className="w-full lg:w-[47%] px-6 py-10 sm:px-12 lg:px-16 flex items-center justify-center relative z-10">
        <div className="w-full max-w-[360px] space-y-5">
          {/* Heading */}
          <div className="text-center space-y-1.5">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              {data.formTitle}
            </h2>
            <p className="text-xs text-gray-400 leading-relaxed max-w-[270px] mx-auto">
              {data.formSubtitle}
            </p>
          </div>

          <GoogleSignInButton onCredential={handleGoogleCredential} disabled={isSubmitting} />
          {isSubmitting && (
            <p role="status" className="text-center text-xs text-gray-400">Creating your account securely…</p>
          )}
          {errorMsg && (
            <p role="alert" className="rounded-lg border border-red-400/20 bg-red-400/10 px-3 py-2 text-center text-xs text-red-300">
              {errorMsg}
            </p>
          )}
          <div className="flex items-center gap-3 text-[10px] uppercase tracking-[0.2em] text-gray-500" aria-hidden="true">
            <span className="h-px flex-1 bg-white/10" />
            <span>Or sign up with email</span>
            <span className="h-px flex-1 bg-white/10" />
          </div>

          <form onSubmit={handleEmailSignUp} className="space-y-3.5">
            <div className="space-y-1.5">
              <label htmlFor="signup-name" className="block text-xs font-semibold text-gray-200">Full name</label>
              <input
                id="signup-name"
                name="name"
                type="text"
                autoComplete="name"
                required
                minLength={2}
                maxLength={80}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Your full name"
                className={inputClassName}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="signup-email" className="block text-xs font-semibold text-gray-200">Email</label>
              <input
                id="signup-email"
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
            <div className="space-y-1.5">
              <label htmlFor="signup-password" className="block text-xs font-semibold text-gray-200">Password</label>
              <div className="relative">
                <input
                  id="signup-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  maxLength={72}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Create a password"
                  className={`${inputClassName} pr-12`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 flex min-h-11 min-w-11 items-center justify-center px-3 text-gray-400 transition hover:text-[#a3e635]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="text-[11px] text-gray-500">Use at least 8 characters.</p>
            </div>
            <button
              type="submit"
              disabled={isSubmitting}
              className="min-h-12 w-full touch-manipulation rounded-xl bg-gradient-to-r from-[#a3e635] to-[#bef264] px-4 py-3 text-center text-sm font-black text-[#071006] shadow-[0_8px_24px_rgba(163,230,53,0.16)] transition hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a3e635] focus-visible:ring-offset-2 focus-visible:ring-offset-[#020602] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? 'Creating account…' : 'Create account'}
            </button>
          </form>

          <div className="text-center space-y-3 pt-1">
            <p className="text-[10px] text-gray-500 leading-relaxed">
              {data.disclaimer}
            </p>

            <div className="text-xs text-gray-500">
              Already a member?{' '}
              <Link
                to="/login"
                className="text-white hover:text-[#a3e635] font-semibold underline underline-offset-4 transition-colors"
              >
                Sign in
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default SignUp;