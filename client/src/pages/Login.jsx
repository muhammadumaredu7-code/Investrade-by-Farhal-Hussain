import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';

import dummyData from '../assets/dummyData.json';
import GoogleSignInButton from '../components/auth/GoogleSignInButton.jsx';
import { useAuth } from '../context/authContext.js';
import logo from '../assets/logo2.png';
import { consumeAuthRedirect } from '../utils/authRedirect.js';

const inputClassName = 'w-full rounded-xl border border-white/10 bg-white/[0.08] px-4 py-3 text-sm text-white outline-none transition placeholder:text-gray-500 focus:border-[#a3e635]/60 focus:ring-2 focus:ring-[#a3e635]/15';

const Login = () => {
  const navigate = useNavigate();
  const { signInWithGoogle, signInWithEmail } = useAuth();
  const [pageData] = useState(() => dummyData.loginPage || null);
  const [activeStep, setActiveStep] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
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
      setErrorMsg(error.message || 'Google sign-in could not be completed.');
    } finally {
      googleSubmitRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleEmailSignIn = async (event) => {
    event.preventDefault();
    setIsSubmitting(true);
    setErrorMsg('');
    try {
      await signInWithEmail(email, password);
      navigate(consumeAuthRedirect(), { replace: true });
    } catch (error) {
      setErrorMsg(error.message || 'Sign-in could not be completed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const data = pageData || {
    badge: 'Institutional Terminal Access',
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
        title: 'See the record and the analysis',
        desc: 'Inspect market setups, historical performance, and institutional insights.'
      },
      {
        step: '3',
        title: 'Unlock the live calls & bots',
        desc: 'Activate signals, AI trading products, and academy modules.'
      }
    ],
    formTitle: 'Welcome back',
    formSubtitle: "Sign in to see today's calls, the feed and the community.",
    submitLabel: 'Sign in'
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
                    <span className={`w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 ${
                      isSelected ? 'bg-black text-white' : 'bg-white/10 text-gray-300'
                    }`}>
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

      {/* ---------------- RIGHT LOGIN FORM PANEL ---------------- */}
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
            <p role="status" className="text-center text-xs text-gray-400">Signing you in securely…</p>
          )}
          {errorMsg && (
            <p role="alert" className="rounded-lg border border-red-400/20 bg-red-400/10 px-3 py-2 text-center text-xs text-red-300">
              {errorMsg}
            </p>
          )}
          <div className="flex items-center gap-3 text-[10px] uppercase tracking-[0.2em] text-gray-500" aria-hidden="true">
            <span className="h-px flex-1 bg-white/10" />
            <span>Or sign in with email</span>
            <span className="h-px flex-1 bg-white/10" />
          </div>

          <form onSubmit={handleEmailSignIn} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="login-email" className="block text-xs font-semibold text-gray-200">Email</label>
              <input
                id="login-email"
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
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="login-password" className="block text-xs font-semibold text-gray-200">Password</label>
                <Link
                  to="/forgot-password"
                  className="text-[11px] font-semibold text-[#bef264] transition hover:text-white focus:outline-none focus-visible:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter your password"
                  className={`${inputClassName} pr-12`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 flex items-center px-4 text-gray-400 transition hover:text-[#a3e635]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-xl bg-gradient-to-r from-[#a3e635] to-[#bef264] px-4 py-3 text-sm font-black text-[#071006] shadow-[0_8px_24px_rgba(163,230,53,0.16)] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <div className="pt-1 text-xs text-gray-500 text-center">
            New here?{' '}
            <Link
              to="/signup"
              className="text-white hover:text-[#a3e635] font-extrabold underline underline-offset-4 transition-colors"
            >
              Create an account
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Login;