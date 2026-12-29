// Cloud & Identity Configuration for Pocket Memories
// Zero photos or vault manifests are stored on GitHub. All encrypted data lives in intisarkhan32@gmail.com's Google Drive.

export const PRIMARY_OWNER_EMAIL = 'intisarkhan32@gmail.com';
export const DEFAULT_COLLECTOR_EMAILS = [
  'nabiaislam99@gmail.com',
  'intisarkhan099@gmail.com',
];

// Web OAuth 2.0 Client ID (locked by Google Cloud Authorized JavaScript Origins to https://isk567.github.io & localhost)
export const DEFAULT_GOOGLE_CLIENT_ID =
  '28460157875-uihnpsdbe4s68svbl33otg4hgpudv5jh.apps.googleusercontent.com';

export const DRIVE_VAULT_FOLDER_NAME = 'PocketMemories_EncryptedVault';
export const DRIVE_PHOTOS_FOLDER_NAME = 'photos';
export const DRIVE_USERS_FOLDER_NAME = 'users';
export const DRIVE_MANIFEST_FILENAME = 'vault.manifest.enc';

export const GOOGLE_OAUTH_SCOPES =
  'openid email profile https://www.googleapis.com/auth/drive';

const CLIENT_ID_STORAGE_KEY = 'holo_gcp_oauth_client_id_v2';
const ENV_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

export function getGoogleClientId() {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const urlCid = (params.get('cid') || '').trim();
    if (urlCid && urlCid.includes('.apps.googleusercontent.com')) {
      localStorage.setItem(CLIENT_ID_STORAGE_KEY, urlCid);
      return urlCid;
    }
    const stored = (localStorage.getItem(CLIENT_ID_STORAGE_KEY) || '').trim();
    if (stored && stored.includes('.apps.googleusercontent.com')) {
      return stored;
    }
  }

  if (ENV_CLIENT_ID && ENV_CLIENT_ID.includes('.apps.googleusercontent.com')) {
    return ENV_CLIENT_ID.trim();
  }

  return DEFAULT_GOOGLE_CLIENT_ID;
}

export function saveGoogleClientId(clientId) {
  const clean = (clientId || '').trim();
  if (!clean) {
    localStorage.removeItem(CLIENT_ID_STORAGE_KEY);
    return DEFAULT_GOOGLE_CLIENT_ID;
  }
  localStorage.setItem(CLIENT_ID_STORAGE_KEY, clean);
  return clean;
}

export function buildShareableInviteLink() {
  return `${window.location.origin}${window.location.pathname}`;
}

export function isOwnerEmail(email) {
  return (
    String(email || '')
      .trim()
      .toLowerCase() === PRIMARY_OWNER_EMAIL.toLowerCase()
  );
}
