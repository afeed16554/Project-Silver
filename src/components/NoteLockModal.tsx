import { useEffect, useState } from 'react';
import { Fingerprint, KeyRound, Lock, ShieldCheck, X } from 'lucide-react';
import {
  enrollPlatformBiometric,
  hashNotePassword,
  isPlatformBiometricAvailable,
  verifyNotePassword,
  verifyPlatformBiometric,
  type NoteLockPolicy,
} from '../utils/noteSecurity';

/**
 * Modal shown when opening or unlocking a locked note.
 * Supports PBKDF2 password verification and WebAuthn platform fingerprint/biometrics.
 */
export function UnlockNoteModal({
  noteTitle,
  policy,
  onUnlocked,
  onClose,
}: {
  noteTitle: string;
  policy: NoteLockPolicy;
  onUnlocked: () => void;
  onClose: () => void;
}) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pwOk, setPwOk] = useState(false);
  const [bioOk, setBioOk] = useState(false);
  const [bioAvailable, setBioAvailable] = useState(false);

  const hasPassword = Boolean(policy.passwordHash && policy.passwordSalt);
  const hasBiometric = Boolean(policy.biometricCredentialId);
  const needsBoth = policy.mode === 'both' && hasPassword && hasBiometric;

  useEffect(() => {
    void isPlatformBiometricAvailable().then(setBioAvailable);
  }, []);

  const checkDone = (nextPw: boolean, nextBio: boolean) => {
    if (needsBoth) {
      if (nextPw && nextBio) onUnlocked();
    } else if (nextPw || nextBio) {
      onUnlocked();
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasPassword) {
      onUnlocked();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const ok = await verifyNotePassword(password, policy);
      if (!ok) {
        setError('Incorrect password. Please try again.');
      } else {
        setPwOk(true);
        checkDone(true, bioOk);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify password.');
    } finally {
      setBusy(false);
    }
  };

  const handleBiometric = async () => {
    if (!policy.biometricCredentialId) return;
    setBusy(true);
    setError(null);
    try {
      const ok = await verifyPlatformBiometric(policy.biometricCredentialId);
      if (!ok) {
        setError('Biometric verification did not succeed.');
      } else {
        setBioOk(true);
        checkDone(pwOk, true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fingerprint prompt was cancelled or unavailable.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Unlock note"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
    >
      <div className="w-full max-w-sm rounded-[28px] bg-[#1e1e22]/95 border border-white/12 shadow-2xl p-5 flex flex-col gap-4">
        <header className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-ink-blue/15 text-ink-blue flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="font-headline text-title-md text-dark-primary">Unlock Note</h2>
              <p className="font-body text-xs text-dark-on-surface-variant truncate">{noteTitle}</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Cancel unlock"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.14] flex items-center justify-center text-dark-primary"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        {needsBoth && (
          <p className="text-xs text-dark-on-surface-variant bg-white/[0.04] border border-white/10 rounded-xl px-3 py-2">
            Both password ({pwOk ? 'done' : 'pending'}) and fingerprint ({bioOk ? 'done' : 'pending'}) are required.
          </p>
        )}

        {(hasPassword && (policy.mode !== 'biometric' || !hasBiometric)) && !pwOk && (
          <form onSubmit={(e) => void handlePasswordSubmit(e)} className="flex flex-col gap-3">
            <input
              type="password"
              autoFocus
              aria-label="Note password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password or PIN"
              className="w-full px-3.5 py-2.5 rounded-xl bg-dark-surface-container-low border border-white/12 text-dark-primary focus:outline-none focus:border-ink-blue"
            />
            <button
              type="submit"
              disabled={busy || !password}
              className="w-full py-2.5 rounded-full bg-ink-blue text-dark-surface-container font-label text-label-md hover:brightness-110 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <KeyRound className="w-4 h-4" aria-hidden="true" />
              {busy ? 'Checking...' : 'Unlock with Password'}
            </button>
          </form>
        )}

        {hasBiometric && bioAvailable && !bioOk && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleBiometric()}
            className="w-full py-2.5 rounded-full bg-white/[0.09] hover:bg-white/[0.15] border border-white/12 text-dark-primary font-label text-label-md flex items-center justify-center gap-2"
          >
            <Fingerprint className="w-4 h-4 text-ink-blue" aria-hidden="true" />
            Use Fingerprint / Device Lock
          </button>
        )}

        {error && (
          <p role="alert" className="text-xs text-ink-red text-center">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * Configure app password and optional platform fingerprint/biometric lock policy.
 */
export function LockSecurityModal({
  policy,
  onSavePolicy,
  onClose,
  onToast,
}: {
  policy: NoteLockPolicy;
  onSavePolicy: (next: NoteLockPolicy) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [mode, setMode] = useState<NoteLockPolicy['mode']>(policy.mode);
  const [bioAvailable, setBioAvailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void isPlatformBiometricAvailable().then(setBioAvailable);
  }, []);

  const handleSavePassword = async () => {
    if (newPassword.length < 4) {
      setError('Password/PIN must be at least 4 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const hashed = await hashNotePassword(newPassword);
      onSavePolicy({
        ...policy,
        enabled: true,
        passwordHash: hashed.hash,
        passwordSalt: hashed.salt,
        passwordIterations: hashed.iterations,
        mode,
      });
      setNewPassword('');
      setConfirmPassword('');
      onToast('Note lock password saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save password.');
    } finally {
      setBusy(false);
    }
  };

  const handleEnrollBiometric = async () => {
    setBusy(true);
    setError(null);
    try {
      const credId = await enrollPlatformBiometric('Silver Note Lock');
      onSavePolicy({
        ...policy,
        enabled: true,
        biometricCredentialId: credId,
        biometricLabel: 'Device fingerprint / screen lock',
        mode,
      });
      onToast('Fingerprint / device lock enabled');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not enable biometric lock.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveBiometric = () => {
    onSavePolicy({
      ...policy,
      biometricCredentialId: undefined,
      biometricLabel: undefined,
      mode: policy.passwordHash ? 'password' : 'either',
      enabled: Boolean(policy.passwordHash),
    });
    setMode(policy.passwordHash ? 'password' : 'either');
    onToast('Biometric lock removed');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Note lock security settings"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
    >
      <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-[28px] bg-[#1e1e22]/95 border border-white/12 shadow-2xl p-5 flex flex-col gap-4">
        <header className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-full bg-ink-blue/15 text-ink-blue flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-headline text-title-md text-dark-primary">Note Lock Security</h2>
              <p className="font-body text-xs text-dark-on-surface-variant">
                Separate from Canvas Lock (which only pauses zoom &amp; scroll)
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close security settings"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.14] flex items-center justify-center text-dark-primary"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        {/* Password setup */}
        <section className="flex flex-col gap-2.5 p-3.5 rounded-2xl bg-white/[0.04] border border-white/10">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md text-dark-primary flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-ink-blue" aria-hidden="true" />
              App Password / PIN
            </span>
            {policy.passwordHash && (
              <span className="text-[11px] font-mono text-emerald-400">Configured</span>
            )}
          </div>
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder={policy.passwordHash ? 'New password / PIN' : 'Create password / PIN (min 4)'}
            className="w-full px-3 py-2 rounded-xl bg-dark-surface-container-low border border-white/10 text-sm text-dark-primary focus:outline-none focus:border-ink-blue"
          />
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Confirm password / PIN"
            className="w-full px-3 py-2 rounded-xl bg-dark-surface-container-low border border-white/10 text-sm text-dark-primary focus:outline-none focus:border-ink-blue"
          />
          <button
            type="button"
            disabled={busy || !newPassword}
            onClick={() => void handleSavePassword()}
            className="w-full py-2 rounded-full bg-ink-blue text-dark-surface-container font-label text-label-md disabled:opacity-50"
          >
            {policy.passwordHash ? 'Update Password' : 'Save Password'}
          </button>
        </section>

        {/* Biometric / Device Lock */}
        <section className="flex flex-col gap-2.5 p-3.5 rounded-2xl bg-white/[0.04] border border-white/10">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md text-dark-primary flex items-center gap-1.5">
              <Fingerprint className="w-3.5 h-3.5 text-ink-blue" aria-hidden="true" />
              Fingerprint / Device Lock
            </span>
            {policy.biometricCredentialId && (
              <span className="text-[11px] font-mono text-emerald-400">Active</span>
            )}
          </div>
          {bioAvailable ? (
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleEnrollBiometric()}
                className="flex-1 py-2 rounded-full bg-white/[0.09] hover:bg-white/[0.15] border border-white/12 text-dark-primary font-label text-label-md"
              >
                {policy.biometricCredentialId ? 'Re-enroll Fingerprint' : 'Enable Fingerprint'}
              </button>
              {policy.biometricCredentialId && (
                <button
                  type="button"
                  onClick={handleRemoveBiometric}
                  className="px-3.5 py-2 rounded-full bg-ink-red/15 text-ink-red font-label text-label-md"
                >
                  Remove
                </button>
              )}
            </div>
          ) : (
            <p className="text-xs text-dark-on-surface-variant">
              Platform biometrics are not exposed by this browser environment; password lock remains active.
            </p>
          )}
        </section>

        {/* Policy mode */}
        <section className="flex flex-col gap-2">
          <span className="font-label text-label-md text-dark-on-surface-variant">Unlock requirement</span>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'either', label: 'Password OR Fingerprint' },
                { id: 'both', label: 'Password AND Fingerprint' },
                { id: 'password', label: 'Password only' },
                { id: 'biometric', label: 'Fingerprint only' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setMode(opt.id);
                  onSavePolicy({ ...policy, mode: opt.id });
                }}
                className={`px-3 py-2 rounded-xl border text-xs font-label transition-colors ${
                  mode === opt.id
                    ? 'bg-ink-blue/20 border-ink-blue text-dark-primary'
                    : 'bg-white/[0.04] border-white/10 text-dark-on-surface-variant hover:text-dark-primary'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </section>

        {error && (
          <p role="alert" className="text-xs text-ink-red">
            {error}
          </p>
        )}

        <footer className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-full bg-white/[0.1] hover:bg-white/[0.16] font-label text-label-md text-dark-primary"
          >
            Done
          </button>
        </footer>
      </div>
    </div>
  );
}
