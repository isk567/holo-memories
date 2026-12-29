// ============================================================================
// GOOGLE DRIVE ENCRYPTED VAULT ENGINE (intisarkhan32@gmail.com)
// ============================================================================
// Folder structure inside intisarkhan32@gmail.com's Google Drive:
//   PocketMemories_EncryptedVault/
//     ├── vault.manifest.enc          (JSON containing Argon2id KeyEnvelope + Encrypted Manifest bytes)
//     ├── photos/
//     │     ├── photo_<uuid>.enc      (Individual HOLO2 AES-256-GCM + HKDF + AAD encrypted binary photo)
//     └── users/
//           └── user_<sha256>.enc     (Per-Google-account encrypted progress, binder, streak & showcase)

import {
  DRIVE_MANIFEST_FILENAME,
  DRIVE_PHOTOS_FOLDER_NAME,
  DRIVE_USERS_FOLDER_NAME,
  DRIVE_VAULT_FOLDER_NAME,
  PRIMARY_OWNER_EMAIL,
  isOwnerEmail,
} from '../config/cloudConfig';
import {
  base64ToBytes,
  bytesToBase64,
  decryptBinaryObject,
  decryptJsonObject,
  encryptBinaryObject,
  encryptJsonObject,
  sha256Hex,
} from '../crypto/envelopeCrypto';
import { photoCache } from './photoCache';

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';
const FOLDER_MIME = 'application/vnd.google-apps.folder';

async function driveFetch(url, accessToken, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(options.headers || {}),
    },
  });

  if (!res.ok) {
    let errMsg = res.statusText;
    try {
      const errJson = await res.json();
      errMsg = errJson.error?.message || JSON.stringify(errJson);
    } catch {
      // ignore
    }
    const err = new Error(`Google Drive (${res.status}): ${errMsg}`);
    err.status = res.status;
    throw err;
  }

  if (options.rawResponse) return res;
  if (res.status === 204) return null;
  return res.json();
}

async function findDriveItem(accessToken, { name, mimeType, parentId = null }) {
  const clauses = [
    `name = '${name.replace(/'/g, "\\'")}'`,
    'trashed = false',
  ];
  if (mimeType) clauses.push(`mimeType = '${mimeType}'`);
  if (parentId) clauses.push(`'${parentId}' in parents`);

  const q = encodeURIComponent(clauses.join(' and '));
  const fields = encodeURIComponent(
    'files(id,name,mimeType,owners(emailAddress),modifiedTime)'
  );
  const data = await driveFetch(
    `${DRIVE_API}/files?q=${q}&fields=${fields}&pageSize=10&supportsAllDrives=true&includeItemsFromAllDrives=true`,
    accessToken
  );

  const files = data.files || [];
  if (!files.length) return null;

  // Prefer the folder/file owned by PRIMARY_OWNER_EMAIL (intisarkhan32@gmail.com)
  const ownedByPrimary = files.find((f) =>
    (f.owners || []).some(
      (o) =>
        String(o.emailAddress || '').toLowerCase() ===
        PRIMARY_OWNER_EMAIL.toLowerCase()
    )
  );
  return ownedByPrimary || files[0];
}

async function createDriveFolder(accessToken, name, parentId = null) {
  const metadata = {
    name,
    mimeType: FOLDER_MIME,
    ...(parentId ? { parents: [parentId] } : {}),
  };
  return driveFetch(`${DRIVE_API}/files`, accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(metadata),
  });
}

async function uploadOrUpdateMultipart(
  accessToken,
  { fileId = null, name, parentId, contentType, bodyBytes }
) {
  const boundary = `holo_boundary_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2)}`;
  const metaObj = fileId
    ? { name }
    : { name, ...(parentId ? { parents: [parentId] } : {}) };

  const enc = new TextEncoder();
  const preamble = enc.encode(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(
      metaObj
    )}\r\n--${boundary}\r\nContent-Type: ${contentType}\r\n\r\n`
  );
  const epilogue = enc.encode(`\r\n--${boundary}--`);

  const payload =
    bodyBytes instanceof Uint8Array
      ? bodyBytes
      : enc.encode(typeof bodyBytes === 'string' ? bodyBytes : JSON.stringify(bodyBytes));

  const fullBody = new Uint8Array(
    preamble.byteLength + payload.byteLength + epilogue.byteLength
  );
  fullBody.set(preamble, 0);
  fullBody.set(payload, preamble.byteLength);
  fullBody.set(epilogue, preamble.byteLength + payload.byteLength);

  const url = fileId
    ? `${DRIVE_UPLOAD_API}/files/${fileId}?uploadType=multipart&fields=id,name,modifiedTime`
    : `${DRIVE_UPLOAD_API}/files?uploadType=multipart&fields=id,name,modifiedTime`;

  return driveFetch(url, accessToken, {
    method: fileId ? 'PATCH' : 'POST',
    headers: {
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: fullBody,
  });
}

async function downloadDriveFileBytes(accessToken, fileId) {
  const res = await driveFetch(
    `${DRIVE_API}/files/${fileId}?alt=media`,
    accessToken,
    { rawResponse: true }
  );
  const buf = await res.arrayBuffer();
  return new Uint8Array(buf);
}

/**
 * Locates (or creates for intisarkhan32@gmail.com) the PocketMemories_EncryptedVault folder structure.
 * Unauthorized accounts that haven't been granted Drive access by intisarkhan32@gmail.com are rejected immediately.
 */
export async function connectDriveVaultStructure(accessToken, userEmail) {
  const ownerMode = isOwnerEmail(userEmail);

  let rootFolder = await findDriveItem(accessToken, {
    name: DRIVE_VAULT_FOLDER_NAME,
    mimeType: FOLDER_MIME,
  });

  if (!rootFolder) {
    if (!ownerMode) {
      throw new Error(
        `Access restricted: ${userEmail} has not been authorized yet. Ask ${PRIMARY_OWNER_EMAIL} to add your Google email in Authorized Accounts.`
      );
    }
    rootFolder = await createDriveFolder(accessToken, DRIVE_VAULT_FOLDER_NAME);
  }

  let [photosFolder, usersFolder, manifestFile] = await Promise.all([
    findDriveItem(accessToken, {
      name: DRIVE_PHOTOS_FOLDER_NAME,
      mimeType: FOLDER_MIME,
      parentId: rootFolder.id,
    }),
    findDriveItem(accessToken, {
      name: DRIVE_USERS_FOLDER_NAME,
      mimeType: FOLDER_MIME,
      parentId: rootFolder.id,
    }),
    findDriveItem(accessToken, {
      name: DRIVE_MANIFEST_FILENAME,
      parentId: rootFolder.id,
    }),
  ]);

  if (!photosFolder && ownerMode) {
    photosFolder = await createDriveFolder(
      accessToken,
      DRIVE_PHOTOS_FOLDER_NAME,
      rootFolder.id
    );
  }
  if (!usersFolder && ownerMode) {
    usersFolder = await createDriveFolder(
      accessToken,
      DRIVE_USERS_FOLDER_NAME,
      rootFolder.id
    );
  }

  return {
    rootFolderId: rootFolder.id,
    photosFolderId: photosFolder?.id || null,
    usersFolderId: usersFolder?.id || null,
    manifestFileId: manifestFile?.id || null,
    isOwner: ownerMode,
  };
}

/**
 * Fetches the encrypted manifest container { keyEnvelope, encryptedManifestB64 } from Google Drive.
 */
export async function fetchEncryptedManifestContainer(accessToken, manifestFileId) {
  if (!manifestFileId) return null;
  const bytes = await downloadDriveFileBytes(accessToken, manifestFileId);
  const text = new TextDecoder().decode(bytes);
  return JSON.parse(text);
}

/**
 * Encrypts the vault manifest JSON with DEK + HKDF + AAD and saves to Google Drive vault.manifest.enc.
 */
export async function saveEncryptedManifestToDrive({
  accessToken,
  structure,
  keyEnvelope,
  manifestData,
  rawDekBytes,
}) {
  const vaultId = keyEnvelope.vaultId;
  const encryptedBytes = await encryptJsonObject(manifestData, rawDekBytes, {
    vaultId,
    objectType: 'manifest',
    objectId: 'vault-manifest',
    meta: 'v2',
  });

  const container = {
    schema: 'HOLO_DRIVE_VAULT_V2',
    updatedAt: new Date().toISOString(),
    keyEnvelope,
    encryptedManifestB64: bytesToBase64(encryptedBytes),
  };

  const saved = await uploadOrUpdateMultipart(accessToken, {
    fileId: structure.manifestFileId || null,
    name: DRIVE_MANIFEST_FILENAME,
    parentId: structure.rootFolderId,
    contentType: 'application/json',
    bodyBytes: JSON.stringify(container),
  });

  return saved.id;
}

export async function decryptManifestContainer(container, rawDekBytes) {
  const vaultId = container.keyEnvelope.vaultId;
  const wireBytes = base64ToBytes(container.encryptedManifestB64);
  return decryptJsonObject(wireBytes, rawDekBytes, {
    vaultId,
    objectType: 'manifest',
    objectId: 'vault-manifest',
    meta: 'v2',
  });
}

/**
 * Encrypts a single photo binary with its own HKDF-SHA256 subkey + 96-bit IV + 128-bit tag + AAD
 * and uploads it directly to intisarkhan32@gmail.com's Google Drive `photos/` folder!
 */
export async function uploadEncryptedPhotoToDrive({
  accessToken,
  photosFolderId,
  vaultId,
  photoId,
  plainBytes,
  mimeType = 'image/webp',
  rawDekBytes,
}) {
  const encryptedWire = await encryptBinaryObject(plainBytes, rawDekBytes, {
    vaultId,
    objectType: 'photo',
    objectId: photoId,
    meta: mimeType,
  });

  const uploaded = await uploadOrUpdateMultipart(accessToken, {
    fileId: null,
    name: `${photoId}.enc`,
    parentId: photosFolderId,
    contentType: 'application/octet-stream',
    bodyBytes: encryptedWire,
  });

  // Cache encrypted bytes locally + set RAM ObjectURL immediately so creator sees it with 0ms latency
  await photoCache.putCipherBytes(`${vaultId}:${uploaded.id}`, encryptedWire);
  photoCache.setRamUrl(photoId, plainBytes, mimeType);

  return {
    driveFileId: uploaded.id,
    photoId,
    mimeType,
    byteSize: encryptedWire.byteLength,
  };
}

/**
 * Resolves a decrypted session ObjectURL for an encrypted Drive photo (with IndexedDB ciphertext caching).
 */
export async function resolveEncryptedDrivePhotoUrl({
  accessToken,
  vaultId,
  photoId,
  driveFileId,
  mimeType = 'image/webp',
  rawDekBytes,
}) {
  if (!driveFileId || !photoId) return '';

  const inRam = photoCache.getRamUrl(photoId);
  if (inRam) return inRam;

  if (photoCache.inflight.has(photoId)) {
    return photoCache.inflight.get(photoId);
  }

  const job = (async () => {
    const cacheKey = `${vaultId}:${driveFileId}`;
    let wireBytes = await photoCache.getCipherBytes(cacheKey);
    if (!wireBytes) {
      if (!accessToken) {
        const authErr = new Error('Google Drive sync required to download new photo.');
        authErr.status = 401;
        throw authErr;
      }
      wireBytes = await downloadDriveFileBytes(accessToken, driveFileId);
      await photoCache.putCipherBytes(cacheKey, wireBytes);
    }

    const plainBytes = await decryptBinaryObject(wireBytes, rawDekBytes, {
      vaultId,
      objectType: 'photo',
      objectId: photoId,
      meta: mimeType,
    });

    return photoCache.setRamUrl(photoId, plainBytes, mimeType);
  })();

  photoCache.inflight.set(photoId, job);
  try {
    return await job;
  } finally {
    photoCache.inflight.delete(photoId);
  }
}

/**
 * Quietly pre-caches encrypted `.enc` photo blobs into IndexedDB while an accessToken is active,
 * so cards load in 0ms across the entire 30-day remembered session (even offline or between Drive syncs).
 */
export async function prefetchEncryptedPhotosToCache({
  accessToken,
  vaultId,
  cards = [],
  signal = null,
}) {
  if (!accessToken || !vaultId || !cards.length) return;

  const queue = cards.filter((c) => c?.driveFileId && c?.photoId);
  let cursor = 0;

  async function worker() {
    while (cursor < queue.length) {
      if (signal?.aborted) return;
      const card = queue[cursor++];
      const cacheKey = `${vaultId}:${card.driveFileId}`;
      try {
        const alreadyCached = await photoCache.getCipherBytes(cacheKey);
        if (!alreadyCached && !signal?.aborted) {
          const wireBytes = await downloadDriveFileBytes(
            accessToken,
            card.driveFileId
          );
          await photoCache.putCipherBytes(cacheKey, wireBytes);
        }
      } catch (err) {
        if (err?.status === 401 || err?.status === 403) return;
      }
    }
  }

  // Gentle concurrency of 2 so UI remains silky smooth
  await Promise.all([worker(), worker()]);
}

export async function deleteDrivePhotoFile(accessToken, driveFileId) {
  if (!driveFileId) return;
  try {
    await driveFetch(`${DRIVE_API}/files/${driveFileId}`, accessToken, {
      method: 'DELETE',
    });
  } catch {
    // ignore if already removed
  }
}

// ============================================================================
// PER-GOOGLE-ACCOUNT CROSS-DEVICE ENCRYPTED PROGRESS SYNC
// ============================================================================

async function getUserProgressFilename(email) {
  const hash = await sha256Hex(email);
  return `user_${hash.slice(0, 28)}.enc`;
}

export async function loadEncryptedUserProgress({
  accessToken,
  usersFolderId,
  vaultId,
  userEmail,
  rawDekBytes,
}) {
  if (!usersFolderId || !userEmail) return null;
  const filename = await getUserProgressFilename(userEmail);
  const existing = await findDriveItem(accessToken, {
    name: filename,
    parentId: usersFolderId,
  });

  if (!existing) return { fileId: null, data: null };

  const wireBytes = await downloadDriveFileBytes(accessToken, existing.id);
  const decrypted = await decryptJsonObject(wireBytes, rawDekBytes, {
    vaultId,
    objectType: 'user-progress',
    objectId: userEmail.toLowerCase(),
    meta: 'v2',
  });

  return { fileId: existing.id, data: decrypted };
}

export async function saveEncryptedUserProgress({
  accessToken,
  usersFolderId,
  existingFileId = null,
  vaultId,
  userEmail,
  progressData,
  rawDekBytes,
}) {
  if (!usersFolderId || !userEmail) return null;
  const filename = await getUserProgressFilename(userEmail);
  let targetId = existingFileId;

  if (!targetId) {
    const found = await findDriveItem(accessToken, {
      name: filename,
      parentId: usersFolderId,
    });
    if (found) targetId = found.id;
  }

  const payloadWithMeta = {
    ...progressData,
    accountEmail: userEmail.toLowerCase(),
    syncedAt: new Date().toISOString(),
  };

  const wireBytes = await encryptJsonObject(payloadWithMeta, rawDekBytes, {
    vaultId,
    objectType: 'user-progress',
    objectId: userEmail.toLowerCase(),
    meta: 'v2',
  });

  const saved = await uploadOrUpdateMultipart(accessToken, {
    fileId: targetId,
    name: filename,
    parentId: usersFolderId,
    contentType: 'application/octet-stream',
    bodyBytes: wireBytes,
  });

  return saved.id;
}

/**
 * Allows Owner (intisarkhan32@gmail.com) to view authorized collectors' binder stats, streaks & Top-3 showcase!
 */
export async function fetchCollectorActivityForOwner({
  accessToken,
  usersFolderId,
  vaultId,
  authorizedEmails = [],
  rawDekBytes,
}) {
  if (!usersFolderId) return [];
  const results = [];
  for (const rawEmail of authorizedEmails) {
    const email = String(rawEmail || '').trim().toLowerCase();
    if (!email || isOwnerEmail(email)) continue;
    try {
      const loaded = await loadEncryptedUserProgress({
        accessToken,
        usersFolderId,
        vaultId,
        userEmail: email,
        rawDekBytes,
      });
      if (loaded?.data) {
        results.push({ email, progress: loaded.data });
      } else {
        results.push({ email, progress: null });
      }
    } catch {
      results.push({ email, progress: null });
    }
  }
  return results;
}

// ============================================================================
// GOOGLE DRIVE IAM PERMISSION ALLOWLIST MANAGER
// ============================================================================

/**
 * Grants an authorized Google account:
 *  - `reader` access on PocketMemories_EncryptedVault (so she can read encrypted manifest & photos, never delete!)
 *  - `writer` access ONLY on users/ subfolder (so her cross-device progress syncs automatically!)
 */
export async function grantGoogleAccountVaultAccess({
  accessToken,
  structure,
  targetEmail,
}) {
  const cleanEmail = String(targetEmail || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Enter a valid Google email address.');
  }

  // 1. Reader on root folder (cascades read-only to vault.manifest.enc and photos/)
  await driveFetch(
    `${DRIVE_API}/files/${structure.rootFolderId}/permissions?sendNotificationEmail=false`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'user',
        role: 'reader',
        emailAddress: cleanEmail,
      }),
    }
  );

  // 2. Writer on users/ progress folder
  if (structure.usersFolderId) {
    await driveFetch(
      `${DRIVE_API}/files/${structure.usersFolderId}/permissions?sendNotificationEmail=false`,
      accessToken,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'user',
          role: 'writer',
          emailAddress: cleanEmail,
        }),
      }
    );
  }

  return cleanEmail;
}

export async function revokeGoogleAccountVaultAccess({
  accessToken,
  structure,
  targetEmail,
}) {
  const cleanEmail = String(targetEmail || '').trim().toLowerCase();
  const folderIds = [structure.rootFolderId, structure.usersFolderId].filter(
    Boolean
  );

  for (const fid of folderIds) {
    try {
      const perms = await driveFetch(
        `${DRIVE_API}/files/${fid}/permissions?fields=permissions(id,emailAddress,role)`,
        accessToken
      );
      const match = (perms.permissions || []).find(
        (p) =>
          String(p.emailAddress || '').toLowerCase() === cleanEmail &&
          p.role !== 'owner'
      );
      if (match) {
        await driveFetch(
          `${DRIVE_API}/files/${fid}/permissions/${match.id}`,
          accessToken,
          { method: 'DELETE' }
        );
      }
    } catch {
      // ignore
    }
  }
}
