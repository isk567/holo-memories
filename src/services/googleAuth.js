// Official Google Identity Services (GIS) OAuth2 & 30-Day Persistent Session Manager
import { GOOGLE_OAUTH_SCOPES } from '../config/cloudConfig';
import { THIRTY_DAYS_MS } from './deviceSession';

const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
const PERSISTENT_GOOGLE_SESSION_KEY = 'holo_google_session_v3';
const TAB_GOOGLE_SESSION_KEY = 'holo_google_session_tab_v3';
const AUTH_HINT_KEY = 'holo_google_auth_hint_v2';

let gisLoadPromise = null;

export function loadGoogleIdentityScript() {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.google?.accounts?.oauth2) return Promise.resolve(window.google);
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GIS_SCRIPT_SRC}"]`);
    if (existing) {
      if (window.google?.accounts?.oauth2) {
        resolve(window.google);
        return;
      }
      existing.addEventListener('load', () => resolve(window.google));
      existing.addEventListener('error', () =>
        reject(new Error('Failed to load Google Identity Services.'))
      );
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(window.google);
    script.onerror = () => {
      gisLoadPromise = null;
      reject(
        new Error('Could not connect to Google Sign-In. Check internet or ad-blocker.')
      );
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

function decorateSession(parsed) {
  if (!parsed || !parsed.user?.email) return null;
  const now = Date.now();
  if (parsed.sessionExpiresAt && now > parsed.sessionExpiresAt) {
    return null;
  }

  const hasFreshToken = Boolean(
    parsed.accessToken &&
      parsed.tokenExpiresAt &&
      now < parsed.tokenExpiresAt - 60_000
  );

  const daysRemaining = parsed.sessionExpiresAt
    ? Math.max(1, Math.ceil((parsed.sessionExpiresAt - now) / 86_400_000))
    : 1;

  return {
    ...parsed,
    accessToken: hasFreshToken ? parsed.accessToken : '',
    hasFreshToken,
    daysRemaining,
  };
}

/**
 * Reads the persisted 30-day Google session (or tab session if 30-day remember was unchecked).
 * Automatically expires after 30 days.
 */
export function getRememberedGoogleSession() {
  try {
    const rawPersistent = localStorage.getItem(PERSISTENT_GOOGLE_SESSION_KEY);
    if (rawPersistent) {
      const parsed = JSON.parse(rawPersistent);
      const decorated = decorateSession(parsed);
      if (decorated) return decorated;
      localStorage.removeItem(PERSISTENT_GOOGLE_SESSION_KEY);
    }

    const rawTab = sessionStorage.getItem(TAB_GOOGLE_SESSION_KEY);
    if (rawTab) {
      const parsed = JSON.parse(rawTab);
      const decorated = decorateSession(parsed);
      if (decorated) return decorated;
      sessionStorage.removeItem(TAB_GOOGLE_SESSION_KEY);
    }

    // Migrate legacy v2 tab session if still active
    const legacyTab = sessionStorage.getItem('holo_g_token_session');
    if (legacyTab) {
      const leg = JSON.parse(legacyTab);
      if (leg?.user?.email) {
        const migrated = {
          user: leg.user,
          accessToken: leg.accessToken || '',
          tokenExpiresAt: leg.expiresAt || 0,
          sessionExpiresAt: Date.now() + THIRTY_DAYS_MS,
          remember30Days: true,
        };
        localStorage.setItem(
          PERSISTENT_GOOGLE_SESSION_KEY,
          JSON.stringify(migrated)
        );
        sessionStorage.removeItem('holo_g_token_session');
        return decorateSession(migrated);
      }
    }
  } catch {
    // ignore
  }
  return null;
}

export function markGoogleAccessTokenExpired() {
  try {
    for (const [storage, key] of [
      [localStorage, PERSISTENT_GOOGLE_SESSION_KEY],
      [sessionStorage, TAB_GOOGLE_SESSION_KEY],
    ]) {
      const raw = storage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      parsed.accessToken = '';
      parsed.tokenExpiresAt = 0;
      storage.setItem(key, JSON.stringify(parsed));
    }
  } catch {
    // ignore
  }
}

export function getSavedGoogleHint() {
  try {
    const raw = localStorage.getItem(AUTH_HINT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearSavedGoogleSession() {
  try {
    localStorage.removeItem(PERSISTENT_GOOGLE_SESSION_KEY);
    localStorage.removeItem(AUTH_HINT_KEY);
    sessionStorage.removeItem(TAB_GOOGLE_SESSION_KEY);
    sessionStorage.removeItem('holo_g_token_session');
  } catch {
    // ignore
  }
}

async function fetchGoogleUserInfo(accessToken) {
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error('Failed to verify Google account profile.');
  }
  const info = await res.json();
  if (!info?.email || info.email_verified === false) {
    throw new Error('Google account email is not verified.');
  }
  return {
    email: info.email.toLowerCase(),
    name: info.name || info.given_name || info.email.split('@')[0],
    picture: info.picture || '',
    sub: info.sub || '',
  };
}

/**
 * Launches Google OAuth2 sign-in or silent hint refresh and persists for 30 days.
 */
export async function signInWithGoogle(
  clientId,
  {
    silentHintEmail = '',
    remember30Days = true,
    existingUser = null,
    preserveSessionExpiry = false,
  } = {}
) {
  if (!clientId || !clientId.includes('.apps.googleusercontent.com')) {
    throw new Error('A valid Google OAuth Web Client ID is required.');
  }

  const google = await loadGoogleIdentityScript();
  const prevSession = getRememberedGoogleSession();

  return new Promise((resolve, reject) => {
    const tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: clientId.trim(),
      scope: GOOGLE_OAUTH_SCOPES,
      hint: silentHintEmail || undefined,
      prompt: silentHintEmail ? '' : 'select_account',
      error_callback: (err) => {
        reject(
          new Error(
            err?.message ||
              (err?.type === 'popup_closed'
                ? 'Google Sign-In window was closed.'
                : 'Google Sign-In could not start.')
          )
        );
      },
      callback: async (tokenResponse) => {
        if (tokenResponse.error) {
          reject(
            new Error(
              tokenResponse.error_description ||
                `Google OAuth error: ${tokenResponse.error}`
            )
          );
          return;
        }

        try {
          const accessToken = tokenResponse.access_token;
          const expiresInSec = Number(tokenResponse.expires_in) || 3599;
          const tokenExpiresAt = Date.now() + expiresInSec * 1000;

          let user = existingUser;
          if (!user?.email) {
            user = await fetchGoogleUserInfo(accessToken);
          } else {
            // Verify quietly in case user switched accounts
            try {
              user = await fetchGoogleUserInfo(accessToken);
            } catch {
              // keep existing verified profile if userinfo network blipped
            }
          }

          const keep30 =
            preserveSessionExpiry && prevSession
              ? prevSession.remember30Days !== false
              : remember30Days !== false;

          const sessionExpiresAt =
            preserveSessionExpiry && prevSession?.sessionExpiresAt
              ? prevSession.sessionExpiresAt
              : Date.now() + (keep30 ? THIRTY_DAYS_MS : 12 * 3600 * 1000);

          const rawRecord = {
            user,
            accessToken,
            tokenExpiresAt,
            sessionExpiresAt,
            remember30Days: keep30,
          };

          if (keep30) {
            localStorage.setItem(
              PERSISTENT_GOOGLE_SESSION_KEY,
              JSON.stringify(rawRecord)
            );
            sessionStorage.removeItem(TAB_GOOGLE_SESSION_KEY);
          } else {
            sessionStorage.setItem(
              TAB_GOOGLE_SESSION_KEY,
              JSON.stringify(rawRecord)
            );
            localStorage.removeItem(PERSISTENT_GOOGLE_SESSION_KEY);
          }

          localStorage.setItem(
            AUTH_HINT_KEY,
            JSON.stringify({
              email: user.email,
              name: user.name,
              picture: user.picture,
            })
          );

          resolve(decorateSession(rawRecord));
        } catch (profileErr) {
          reject(profileErr);
        }
      },
    });

    tokenClient.requestAccessToken();
  });
}

/**
 * Refreshes the 1-hour Drive access token seamlessly using the remembered Google email hint
 * (no account chooser, preserves the remaining 30-day window).
 */
export async function refreshGoogleAccessToken(clientId, currentUser) {
  const hintEmail =
    typeof currentUser === 'string' ? currentUser : currentUser?.email || '';
  return signInWithGoogle(clientId, {
    silentHintEmail: hintEmail,
    existingUser: typeof currentUser === 'object' ? currentUser : null,
    preserveSessionExpiry: true,
  });
}

export async function signOutGoogle(accessToken) {
  clearSavedGoogleSession();
  if (accessToken && window.google?.accounts?.oauth2) {
    try {
      window.google.accounts.oauth2.revoke(accessToken, () => {});
    } catch {
      // ignore
    }
  }
}
