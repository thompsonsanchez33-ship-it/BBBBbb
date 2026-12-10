import { useState } from 'react';
import { X, Upload, CheckCircle2, KeyRound, Mail, ArrowLeft } from 'lucide-react';
import { UserProfile } from '../types';
import { compressImageToDataUrl } from '../utils/imageCompress';

interface AuthModalsProps {
  mode: 'register' | 'login' | 'forgot' | null;
  onChangeMode: (mode: 'register' | 'login' | 'forgot' | null) => void;
  onLoginSuccess: (token: string, user: UserProfile) => void;
}

const ACCOUNT_TYPES = [
  'Premier Multi-Currency Checking',
  'Sovereign High-Yield Savings',
  'Corporate Treasury Account',
  'Private Crypto Wealth Account',
  'International Student & Expat Account',
];

export function AuthModals({ mode, onChangeMode, onLoginSuccess }: AuthModalsProps) {
  // Registration state
  const [fullName, setFullName] = useState('');
  const [nationality, setNationality] = useState('');
  const [country, setCountry] = useState('');
  const [stateVal, setStateVal] = useState('');
  const [city, setCity] = useState('');
  const [houseAddress, setHouseAddress] = useState('');
  const [cellNum, setCellNum] = useState('');
  const [age, setAge] = useState('');
  const [occupation, setOccupation] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [accountType, setAccountType] = useState(ACCOUNT_TYPES[0]);
  const [idFileName, setIdFileName] = useState('');
  const [idDocumentData, setIdDocumentData] = useState('');
  const [idProcessing, setIdProcessing] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState('');

  // Login state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Forgot password state
  const [resetEmail, setResetEmail] = useState('');
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  if (!mode) return null;

  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    setIdProcessing(true);
    try {
      setError('');
      const compressedDataUrl = await compressImageToDataUrl(file, 1024, 340_000);
      setIdDocumentData(compressedDataUrl);
      setIdFileName(file.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process the selected image.');
    } finally {
      setIdProcessing(false);
    }
  };

  async function safeParseJson(res: Response): Promise<Record<string, unknown>> {
    const text = await res.text();
    try {
      return JSON.parse(text) as Record<string, unknown>;
    } catch {
      return {
        error:
          res.status === 413
            ? 'Uploaded image is too large for the server. Please select a smaller photo.'
            : `Server returned status ${res.status}. Please try again.`,
      };
    }
  }

  const submitRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!idDocumentData) {
      setError('Please upload a photo or valid government ID image.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          nationality,
          country,
          state: stateVal,
          city,
          houseAddress,
          cellNum,
          age: Number(age),
          occupation,
          email: regEmail,
          password: regPassword,
          accountType,
          idDocumentData,
        }),
      });
      const data = await safeParseJson(res);
      if (!res.ok) {
        setError(String(data.error || 'Could not submit application.'));
      } else {
        setSubmittedEmail(String(data.email || regEmail));
      }
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? `Connection error: ${err.message}. Please retry.`
          : 'Connection error submitting application. Please retry.'
      );
    } finally {
      setBusy(false);
    }
  };

  const submitLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const data = await safeParseJson(res);
      if (!res.ok) {
        setError(String(data.error || 'Login failed.'));
      } else {
        onLoginSuccess(String(data.token), data.user as UserProfile);
        onChangeMode(null);
      }
    } catch {
      setError('Connection error during sign in. Please retry.');
    } finally {
      setBusy(false);
    }
  };

  const requestPasswordCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: resetEmail }),
      });
      const data = await safeParseJson(res);
      if (!res.ok) {
        setError(String(data.error || 'Failed to request code.'));
      } else {
        setNotice(String(data.message || 'Verification code sent.'));
        setResetStep('confirm');
      }
    } catch {
      setError('Connection error requesting reset code.');
    } finally {
      setBusy(false);
    }
  };

  const confirmPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: resetEmail, code: resetCode, newPassword }),
      });
      const data = await safeParseJson(res);
      if (!res.ok) {
        setError(String(data.error || 'Could not reset password.'));
      } else {
        setNotice(String(data.message || 'Password activated.'));
        setLoginEmail(resetEmail);
        setResetStep('request');
        setTimeout(() => onChangeMode('login'), 1200);
      }
    } catch {
      setError('Connection error activating new password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 overflow-y-auto">
      <div className="w-full max-w-2xl rounded-xl border border-slate-800 bg-[#0D121B] text-slate-100 shadow-2xl my-8 overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <div>
            <h3 className="font-display text-xl font-semibold">
              {mode === 'register' && 'Open an Isbank Global Account'}
              {mode === 'login' && 'Client Banking Sign In'}
              {mode === 'forgot' && 'Password Recovery & Activation'}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {mode === 'register' && 'Complete KYC onboarding · Reviewed and activated via Admin Approval'}
              {mode === 'login' && 'Sign in with your approved email and password'}
              {mode === 'forgot' && 'Activate a new password using your 6-digit email verification code'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setSubmittedEmail('');
              setError('');
              setNotice('');
              onChangeMode(null);
            }}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 max-h-[78vh] overflow-y-auto">
          {error && (
            <div className="mb-4 px-4 py-3 rounded-lg border border-red-900/70 bg-red-950/50 text-sm text-red-200">
              {error}
            </div>
          )}
          {notice && (
            <div className="mb-4 px-4 py-3 rounded-lg border border-emerald-900/70 bg-emerald-950/50 text-sm text-emerald-200">
              {notice}
            </div>
          )}

          {mode === 'register' && submittedEmail ? (
            <div className="py-6 text-center space-y-4">
              <CheckCircle2 className="w-12 h-12 text-amber-400 mx-auto" />
              <h4 className="font-display text-xl font-semibold text-white">
                Application Submitted — Awaiting Admin Approval
              </h4>
              <p className="text-sm text-slate-300 max-w-md mx-auto leading-relaxed">
                Your identity verification and account application for <strong className="text-white">{submittedEmail}</strong> have been queued for compliance approval. Once approved from the Admin Panel, an automated email with your <strong>12-digit account number</strong> will be sent to your inbox before you can sign in.
              </p>
              <div className="rounded-lg border border-slate-800 bg-slate-900/70 px-4 py-3 text-xs text-slate-300 max-w-md mx-auto flex items-center justify-center gap-2">
                <Mail className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Check your registered email inbox ({submittedEmail}) for approval alerts.</span>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setSubmittedEmail('');
                    onChangeMode('login');
                  }}
                  className="px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400 transition-colors"
                >
                  Go to Sign In
                </button>
              </div>
            </div>
          ) : mode === 'register' ? (
            <form onSubmit={submitRegistration} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Full Legal Name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Marek Kowalski"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Nationality</label>
                  <input
                    type="text"
                    required
                    value={nationality}
                    onChange={(e) => setNationality(e.target.value)}
                    placeholder="e.g. Polish"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Country of Residence</label>
                  <input
                    type="text"
                    required
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    placeholder="e.g. Poland"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">State / Province</label>
                  <input
                    type="text"
                    required
                    value={stateVal}
                    onChange={(e) => setStateVal(e.target.value)}
                    placeholder="e.g. Masovian"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">City</label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Warsaw"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">House Address</label>
                  <input
                    type="text"
                    required
                    value={houseAddress}
                    onChange={(e) => setHouseAddress(e.target.value)}
                    placeholder="e.g. ul. Mokotowska 42/8"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Cell Number</label>
                  <input
                    type="tel"
                    required
                    value={cellNum}
                    onChange={(e) => setCellNum(e.target.value)}
                    placeholder="+48 601 234 567"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Age</label>
                    <input
                      type="number"
                      min={18}
                      max={120}
                      required
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                      placeholder="32"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Occupation</label>
                    <input
                      type="text"
                      required
                      value={occupation}
                      onChange={(e) => setOccupation(e.target.value)}
                      placeholder="Architect"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Desired Login Email</label>
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Desired Password (min 6 chars)</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Create a secure password"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Type of Account</label>
                <select
                  value={accountType}
                  onChange={(e) => setAccountType(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white focus:outline-none focus:border-amber-500"
                >
                  {ACCOUNT_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Photo or Valid Government ID Upload (Passport, National ID, or Driver’s License)
                </label>
                <label className="flex flex-col items-center justify-center border border-dashed border-slate-700 rounded-lg p-5 bg-slate-900/60 hover:border-amber-500/60 cursor-pointer transition-colors">
                  <Upload className="w-6 h-6 text-amber-400 mb-2" />
                  <span className="text-xs font-medium text-slate-200">
                    {idProcessing
                      ? 'Optimizing ID image for upload...'
                      : idFileName
                        ? `Selected: ${idFileName}`
                        : 'Click to upload photo or valid ID (PNG, JPEG, WebP)'}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => handleFileUpload(e.target.files?.[0])}
                  />
                </label>
                {idDocumentData && (
                  <div className="mt-2 flex items-center gap-3">
                    <img
                      src={idDocumentData}
                      alt="Uploaded ID preview"
                      className="w-20 h-14 object-cover rounded border border-slate-700"
                    />
                    <span className="text-xs text-emerald-400">Document attached for compliance review</span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => onChangeMode('login')}
                  className="text-xs text-slate-400 hover:text-amber-400 transition-colors"
                >
                  Already approved? Sign in here
                </button>
                <button
                  type="submit"
                  disabled={busy || idProcessing}
                  className="px-6 py-2.5 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400 transition-colors disabled:opacity-60"
                >
                  {busy ? 'Submitting...' : idProcessing ? 'Optimizing ID...' : 'Submit Account Application'}
                </button>
              </div>
            </form>
          ) : mode === 'login' ? (
            <form onSubmit={submitLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Registered Email</label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="client@domain.com"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Password</label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setNotice('');
                    onChangeMode('forgot');
                  }}
                  className="inline-flex items-center gap-1 text-amber-400 hover:text-amber-300"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Forgot Password? Activate New Password
                </button>
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => onChangeMode('register')}
                  className="text-xs text-slate-400 hover:text-white"
                >
                  Need an account? Open one
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-6 py-2.5 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400 transition-colors disabled:opacity-60"
                >
                  {busy ? 'Authenticating...' : 'Sign In to Dashboard'}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              {resetStep === 'request' ? (
                <form onSubmit={requestPasswordCode} className="space-y-4">
                  <p className="text-sm text-slate-300">
                    Enter your registered email address to receive a 6-digit password activation code in your inbox.
                  </p>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Account Email</label>
                    <input
                      type="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      onClick={() => onChangeMode('login')}
                      className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Back to Sign In
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400 transition-colors disabled:opacity-60"
                    >
                      {busy ? 'Sending...' : 'Send Activation Code'}
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={confirmPasswordReset} className="space-y-4">
                  <div className="flex items-center justify-between text-xs text-slate-300 bg-slate-900 border border-slate-800 rounded-lg px-4 py-2.5">
                    <span>6-digit verification code sent to {resetEmail}</span>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">6-Digit Activation Code</label>
                    <input
                      type="text"
                      required
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value)}
                      placeholder="e.g. 482910"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm font-mono text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">New Password (min 6 chars)</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Enter new password"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      onClick={() => setResetStep('request')}
                      className="text-xs text-slate-400 hover:text-white"
                    >
                      Resend code
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400 transition-colors disabled:opacity-60"
                    >
                      {busy ? 'Activating...' : 'Activate New Password'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
