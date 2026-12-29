import React, { useState } from 'react';
import {
  ArrowRight,
  CircleHelp,
  Eye,
  EyeOff,
  LogOut,
  RefreshCw,
  Shield,
} from 'lucide-react';
import {
  PRIMARY_OWNER_EMAIL,
  getGoogleClientId,
  saveGoogleClientId,
} from '../config/cloudConfig';

export function AuthGateScreen({
  googleUser,
  hasFreshDriveToken = false,
  isNewDriveVault,
  isOwner,
  isConnectingDrive,
  isAutoUnlocking = false,
  driveError,
  onGoogleSignIn,
  onReconnectDriveToken,
  onGoogleSignOut,
  onUnlockOrCreateVault,
  onOpenHelp,
}) {
  const [clientId, setClientId] = useState(() => getGoogleClientId());
  const [editingClientId, setEditingClientId] = useState(() => !getGoogleClientId());
  const [clientIdDraft, setClientIdDraft] = useState(() => getGoogleClientId());

  const [remember30Days, setRemember30Days] = useState(true);
  const [password, setPassword] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [shake, setShake] = useState(false);

  const handleSaveClientId = (e) => {
    e.preventDefault();
    const trimmed = clientIdDraft.trim();
    if (!trimmed.includes('.apps.googleusercontent.com')) {
      setError('Paste a valid Web OAuth Client ID ending in .apps.googleusercontent.com');
      return;
    }
    saveGoogleClientId(trimmed);
    setClientId(trimmed);
    setEditingClientId(false);
    setError('');
  };

  const handleGoogleClick = async () => {
    setError('');
    setBusy(true);
    try {
      await onGoogleSignIn(clientId, remember30Days);
    } catch (err) {
      setError(err.message || 'Google Sign-In failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleReconnectClick = async () => {
    setError('');
    setBusy(true);
    try {
      await onReconnectDriveToken(clientId);
    } catch (err) {
      setError(err.message || 'Could not reconnect Google Drive.');
    } finally {
      setBusy(false);
    }
  };

  const handlePasscodeSubmit = async (e) => {
    e.preventDefault();
    if (!password.trim() || busy || isConnectingDrive) return;

    if (isNewDriveVault && password.trim() !== confirmPw.trim()) {
      setError('Passcodes do not match.');
      return;
    }
    if (isNewDriveVault && password.trim().length < 6) {
      setError('Use at least 6 characters for your Argon2id vault passcode.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      await onUnlockOrCreateVault(password.trim(), remember30Days);
    } catch (err) {
      setError(err.message || 'Incorrect passcode.');
      setShake(true);
      setTimeout(() => setShake(false), 440);
    } finally {
      setBusy(false);
    }
  };

  const currentOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://isk567.github.io';

  return (
    <div className="vault-gate">
      <div className="vault-spotlight" />

      <div className={`vault-panel ${shake ? 'is-shaking' : ''}`}>
        {onOpenHelp && (
          <button
            type="button"
            className="vault-help-trigger"
            onClick={onOpenHelp}
            title="How Pocket Memories Works"
          >
            <CircleHelp size={14} />
            <span>How it works</span>
          </button>
        )}

        <div className="vault-monogram" aria-hidden="true">
          <span />
        </div>

        <span className="vault-eyebrow">ZERO-KNOWLEDGE CLOUD ARCHIVE</span>
        <h1 className="vault-title">Pocket Memories</h1>

        {/* ================= STEP 0: ONE-TIME GCP CLIENT ID SETUP ================= */}
        {editingClientId ? (
          <form onSubmit={handleSaveClientId} className="setup-wizard-box">
            <p className="vault-desc">
              Connect <b>{PRIMARY_OWNER_EMAIL}</b>&apos;s Google Drive &amp; Google Sign-In (one-time 60s setup):
            </p>

            <ol className="setup-steps-list">
              <li>
                Enable <b>Google Drive API</b> at{' '}
                <a
                  href="https://console.cloud.google.com/apis/library/drive.googleapis.com"
                  target="_blank"
                  rel="noreferrer"
                >
                  Google Cloud Console
                </a>
                .
              </li>
              <li>
                In <b>OAuth Consent Screen → Audience</b>, add{' '}
                <code>{PRIMARY_OWNER_EMAIL}</code> and her Gmail under <b>Test Users</b>.
              </li>
              <li>
                In <b>Credentials → Create OAuth Client ID (Web application)</b>, add{' '}
                <code>{currentOrigin}</code> to <b>Authorized JavaScript origins</b>.
              </li>
            </ol>

            <input
              type="text"
              value={clientIdDraft}
              onChange={(e) => setClientIdDraft(e.target.value)}
              placeholder="123456789-abc...apps.googleusercontent.com"
              className="vault-input"
              style={{ marginBottom: 12 }}
            />

            {error && <div className="vault-error">{error}</div>}

            <div style={{ display: 'flex', gap: 8 }}>
              <button type="submit" className="btn-primary vault-btn">
                Save Client ID
              </button>
              {clientId && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setEditingClientId(false)}
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        ) : !googleUser ? (
          /* ================= STEP 1: GOOGLE ACCOUNT AUTHENTICATION ================= */
          <div className="auth-step-box">
            <p className="vault-desc">
              Sign in once with your authorized Google account to sync your personal binder &amp; encrypted Drive vault.
            </p>

            {error && <div className="vault-error">{error}</div>}

            <label className="vault-check">
              <input
                type="checkbox"
                checked={remember30Days}
                onChange={(e) => setRemember30Days(e.target.checked)}
              />
              <span>Remember my login &amp; passcode for 30 days</span>
            </label>

            <button
              type="button"
              className="btn-google"
              disabled={busy}
              onClick={handleGoogleClick}
            >
              <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
              </svg>
              <span>{busy ? 'Signing in...' : 'Continue with Google'}</span>
            </button>
          </div>
        ) : !hasFreshDriveToken ? (
          /* ================= REMEMBERED GOOGLE ACCOUNT NEEDS 1-TAP DRIVE TOKEN ================= */
          <div className="auth-step-box">
            <div className="signed-user-pill">
              {googleUser.picture && (
                <img
                  src={googleUser.picture}
                  alt=""
                  referrerPolicy="no-referrer"
                />
              )}
              <span>{googleUser.email}</span>
              <button
                type="button"
                onClick={onGoogleSignOut}
                title="Switch Google Account"
              >
                <LogOut size={13} />
              </button>
            </div>

            <p className="vault-desc">
              Welcome back! Tap once to connect your Google Drive vault session.
            </p>

            {error && <div className="vault-error">{error}</div>}

            <button
              type="button"
              className="btn-primary vault-btn"
              disabled={busy}
              onClick={handleReconnectClick}
            >
              <RefreshCw size={15} />
              <span>{busy ? 'Connecting...' : 'Continue to Archive'}</span>
            </button>
          </div>
        ) : (
          /* ================= STEP 2: ARGON2ID ENVELOPE PASSCODE UNLOCK ================= */
          <form onSubmit={handlePasscodeSubmit}>
            <div className="signed-user-pill">
              {googleUser.picture && (
                <img
                  src={googleUser.picture}
                  alt=""
                  referrerPolicy="no-referrer"
                />
              )}
              <span>{googleUser.email}</span>
              <button
                type="button"
                onClick={onGoogleSignOut}
                title="Switch Google Account"
              >
                <LogOut size={13} />
              </button>
            </div>

            {isConnectingDrive || isAutoUnlocking ? (
              <p className="vault-desc">
                {isAutoUnlocking
                  ? 'Unlocking your remembered 30-day archive...'
                  : 'Connecting to Google Drive vault...'}
              </p>
            ) : driveError ? (
              <>
                <div className="vault-error">{driveError}</div>
                <button
                  type="button"
                  className="btn-secondary vault-btn"
                  onClick={onGoogleSignOut}
                >
                  Switch Google Account
                </button>
              </>
            ) : isNewDriveVault ? (
              isOwner ? (
                <>
                  <p className="vault-desc">
                    Initialize your encrypted vault in <b>{googleUser.email}</b>&apos;s Google Drive. Create your Argon2id master passcode:
                  </p>

                  <div className="vault-field">
                    <input
                      type={showPw ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Create vault passcode..."
                      className="vault-input"
                      autoFocus
                    />
                    <button
                      type="button"
                      className="vault-eye"
                      onClick={() => setShowPw((s) => !s)}
                    >
                      {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>

                  <div className="vault-field">
                    <input
                      type={showPw ? 'text' : 'password'}
                      value={confirmPw}
                      onChange={(e) => setConfirmPw(e.target.value)}
                      placeholder="Confirm vault passcode..."
                      className="vault-input"
                    />
                  </div>

                  <label className="vault-check">
                    <input
                      type="checkbox"
                      checked={remember30Days}
                      onChange={(e) => setRemember30Days(e.target.checked)}
                    />
                    <span>Remember passcode on this device for 30 days</span>
                  </label>

                  {error && <div className="vault-error">{error}</div>}

                  <button
                    type="submit"
                    className="btn-primary vault-btn"
                    disabled={!password.trim() || busy}
                  >
                    <span>
                      {busy
                        ? 'Deriving Argon2id KEK & Creating Vault...'
                        : 'Initialize Encrypted Drive Vault'}
                    </span>
                  </button>
                </>
              ) : (
                <div className="vault-error">
                  The vault owner ({PRIMARY_OWNER_EMAIL}) hasn&apos;t initialized the vault yet.
                </div>
              )
            ) : (
              <>
                <p className="vault-desc">
                  Enter your shared passcode once—it will be remembered on this device for 30 days.
                </p>

                <div className="vault-field">
                  <input
                    type={showPw ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Vault passcode"
                    className="vault-input"
                    autoComplete="current-password"
                    autoFocus
                    disabled={busy}
                  />
                  <button
                    type="button"
                    className="vault-eye"
                    onClick={() => setShowPw((s) => !s)}
                  >
                    {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>

                <label className="vault-check">
                  <input
                    type="checkbox"
                    checked={remember30Days}
                    onChange={(e) => setRemember30Days(e.target.checked)}
                  />
                  <span>Remember passcode on this device for 30 days</span>
                </label>

                {error && <div className="vault-error">{error}</div>}

                <button
                  type="submit"
                  className="btn-primary vault-btn"
                  disabled={!password.trim() || busy}
                >
                  <span>
                    {busy ? 'Running Argon2id (64 MiB)...' : 'Unlock Archive'}
                  </span>
                  {!busy && <ArrowRight size={16} />}
                </button>
              </>
            )}
          </form>
        )}

        <div className="vault-crypto-foot">
          <Shield size={12} />
          <span>Argon2id · 30-Day Device Key · AES-256-GCM · Google Drive</span>
        </div>
      </div>
    </div>
  );
}
