// ============================================================================
// HOLO-MEMORIES v2 CRYPTOGRAPHIC ENGINE (ZERO-KNOWLEDGE ENVELOPE ENCRYPTION)
// ============================================================================
// - Password KDF: Argon2id (64 MiB memory, 3 iterations, parallelism 1, 256-bit CSPRNG salt)
// - Key Separation: HKDF-SHA256 derives a 256-bit Key-Encryption Key (KEK) from Argon2id output
// - Envelope Encryption: Random 256-bit Data Encryption Key (DEK) wrapped via AES-256-GCM under KEK
// - Per-Object Key Isolation: HKDF-SHA256(DEK, 128-bit random object salt, context info) -> unique 256-bit key per photo/manifest/progress file
// - Authenticated Encryption: AES-256-GCM with fresh 96-bit CSPRNG IV and 128-bit auth tag per operation
// - Contextual AAD: Binds binary header + vaultId + objectType + objectId + metadata into GCM Additional Authenticated Data

import { argon2id } from 'hash-wasm';

const MAGIC_BYTES = new Uint8Array([0x48, 0x4f, 0x4c, 0x4f, 0x32]); // "HOLO2"
const WIRE_VERSION = 0x02;

export const ARGON2_DEFAULT_PARAMS = {
  memorySize: 65536, // 64 MiB RAM (ASIC/GPU-hard, ~220-380ms in browser WASM)
  iterations: 3,
  parallelism: 1,
  hashLength: 32, // 256 bits
};

const KDF_SALT_LEN = 32; // 256-bit CSPRNG salt
const OBJ_SALT_LEN = 16; // 128-bit per-object HKDF salt
const GCM_IV_LEN = 12; // 96-bit CSPRNG IV
const GCM_TAG_BITS = 128; // 128-bit GCM authentication tag
const DEK_LEN = 32; // 256-bit random Data Encryption Key
const HEADER_LEN = 5 + 1 + OBJ_SALT_LEN + GCM_IV_LEN; // 34 bytes

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function bytesToBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(
      null,
      bytes.subarray(i, i + chunkSize)
    );
  }
  return btoa(binary);
}

export function base64ToBytes(base64) {
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function generateRandomId(prefix = 'obj') {
  const rand = crypto.getRandomValues(new Uint8Array(12));
  const hex = Array.from(rand, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${hex}`;
}

export function generateRandomDek() {
  return crypto.getRandomValues(new Uint8Array(DEK_LEN));
}

export async function sha256Hex(inputStr) {
  const normalized = String(inputStr || '').trim().toLowerCase();
  const digest = await crypto.subtle.digest(
    'SHA-256',
    encoder.encode(normalized)
  );
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, '0')
  ).join('');
}

/**
 * Derives a non-extractable 256-bit AES-GCM CryptoKey using HKDF-SHA256.
 */
async function deriveHkdfAesGcmKey(ikmBytes, saltBytes, infoString) {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    ikmBytes,
    'HKDF',
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: saltBytes,
      info: encoder.encode(infoString),
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Derives the 256-bit Key-Encryption Key (KEK) from user passcode via Argon2id + HKDF-SHA256.
 */
async function deriveKekFromPassword(password, saltBytes, params = ARGON2_DEFAULT_PARAMS) {
  const cleanPw = String(password || '').trim();
  if (!cleanPw) {
    throw new Error('Passcode cannot be empty.');
  }

  const argonSecret = await argon2id({
    password: encoder.encode(cleanPw),
    salt: saltBytes,
    memorySize: params.memorySize,
    iterations: params.iterations,
    parallelism: params.parallelism,
    hashLength: params.hashLength,
    outputType: 'binary',
  });

  try {
    return await deriveHkdfAesGcmKey(
      argonSecret,
      saltBytes,
      'holo-memories:v2:argon2id-kek'
    );
  } finally {
    // Zero out intermediate Argon2id buffer in WASM/JS heap
    argonSecret.fill(0);
  }
}

function buildEnvelopeAad(vaultId, kdfParams) {
  const canonical = `HOLO2|envelope|vault=${vaultId}|kdf=argon2id|m=${kdfParams.memorySize}|t=${kdfParams.iterations}|p=${kdfParams.parallelism}`;
  return encoder.encode(canonical);
}

/**
 * Wraps a random 256-bit DEK under a password-derived Argon2id KEK with contextual AAD.
 */
export async function createKeyEnvelope(rawDekBytes, password, vaultId) {
  if (!(rawDekBytes instanceof Uint8Array) || rawDekBytes.byteLength !== DEK_LEN) {
    throw new Error('Invalid 256-bit DEK.');
  }
  const kdfSalt = crypto.getRandomValues(new Uint8Array(KDF_SALT_LEN));
  const wrapIv = crypto.getRandomValues(new Uint8Array(GCM_IV_LEN));
  const kdfParams = { ...ARGON2_DEFAULT_PARAMS };

  const kek = await deriveKekFromPassword(password, kdfSalt, kdfParams);
  const aad = buildEnvelopeAad(vaultId, kdfParams);

  const wrappedBuffer = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: wrapIv,
      additionalData: aad,
      tagLength: GCM_TAG_BITS,
    },
    kek,
    rawDekBytes
  );

  return {
    version: 2,
    vaultId,
    kdf: 'argon2id',
    cipher: 'AES-256-GCM',
    tagLengthBits: GCM_TAG_BITS,
    kdfParams,
    kdfSalt: bytesToBase64(kdfSalt),
    wrapIv: bytesToBase64(wrapIv),
    wrappedDek: bytesToBase64(new Uint8Array(wrappedBuffer)),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Unwraps the 256-bit DEK from an Argon2id key envelope, authenticating all KDF & vault AAD parameters.
 */
export async function unwrapKeyEnvelope(envelope, password) {
  if (!envelope || envelope.version !== 2 || envelope.kdf !== 'argon2id') {
    throw new Error('Unsupported key envelope version.');
  }

  const kdfSalt = base64ToBytes(envelope.kdfSalt);
  const wrapIv = base64ToBytes(envelope.wrapIv);
  const wrappedDek = base64ToBytes(envelope.wrappedDek);
  const kdfParams = envelope.kdfParams || ARGON2_DEFAULT_PARAMS;

  if (wrapIv.byteLength !== GCM_IV_LEN) {
    throw new Error('Invalid envelope IV length.');
  }

  try {
    const kek = await deriveKekFromPassword(password, kdfSalt, kdfParams);
    const aad = buildEnvelopeAad(envelope.vaultId, kdfParams);

    const rawDekBuffer = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: wrapIv,
        additionalData: aad,
        tagLength: GCM_TAG_BITS,
      },
      kek,
      wrappedDek
    );

    const dekBytes = new Uint8Array(rawDekBuffer);
    if (dekBytes.byteLength !== DEK_LEN) {
      throw new Error('DEK length mismatch.');
    }
    return dekBytes;
  } catch {
    throw new Error('Incorrect vault passcode.');
  }
}

function buildObjectAad(header34Bytes, { vaultId, objectType, objectId, meta = '' }) {
  const ctxBytes = encoder.encode(
    `|vault=${vaultId}|type=${objectType}|id=${objectId}|meta=${meta}`
  );
  const combined = new Uint8Array(header34Bytes.byteLength + ctxBytes.byteLength);
  combined.set(header34Bytes, 0);
  combined.set(ctxBytes, header34Bytes.byteLength);
  return combined;
}

/**
 * Encrypts binary bytes (photo WebP, manifest JSON, or user progress JSON) using a unique
 * HKDF-SHA256 per-object subkey derived from DEK + fresh 96-bit IV + 128-bit GCM tag + contextual AAD.
 */
export async function encryptBinaryObject(
  plaintextBytes,
  rawDekBytes,
  { vaultId, objectType, objectId, meta = '' }
) {
  if (!(rawDekBytes instanceof Uint8Array) || rawDekBytes.byteLength !== DEK_LEN) {
    throw new Error('Vault DEK is locked.');
  }

  const objSalt = crypto.getRandomValues(new Uint8Array(OBJ_SALT_LEN));
  const iv = crypto.getRandomValues(new Uint8Array(GCM_IV_LEN));

  // Build 34-byte binary header: "HOLO2" (5B) | 0x02 (1B) | objSalt (16B) | iv (12B)
  const header = new Uint8Array(HEADER_LEN);
  header.set(MAGIC_BYTES, 0);
  header[5] = WIRE_VERSION;
  header.set(objSalt, 6);
  header.set(iv, 22);

  const subkey = await deriveHkdfAesGcmKey(
    rawDekBytes,
    objSalt,
    `holo-memories:v2:obj:${objectType}:${objectId}`
  );

  const aad = buildObjectAad(header, { vaultId, objectType, objectId, meta });

  const cipherBuffer = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: aad,
      tagLength: GCM_TAG_BITS,
    },
    subkey,
    plaintextBytes
  );

  const cipherBytes = new Uint8Array(cipherBuffer);
  const wire = new Uint8Array(HEADER_LEN + cipherBytes.byteLength);
  wire.set(header, 0);
  wire.set(cipherBytes, HEADER_LEN);
  return wire;
}

/**
 * Decrypts & authenticates a HOLO2 binary object, verifying 128-bit GCM tag + header & context AAD.
 */
export async function decryptBinaryObject(
  wireBytes,
  rawDekBytes,
  { vaultId, objectType, objectId, meta = '' }
) {
  const bytes =
    wireBytes instanceof Uint8Array ? wireBytes : new Uint8Array(wireBytes);

  if (bytes.byteLength < HEADER_LEN + 16) {
    throw new Error('Corrupted encrypted object (truncated).');
  }

  for (let i = 0; i < MAGIC_BYTES.length; i++) {
    if (bytes[i] !== MAGIC_BYTES[i]) {
      throw new Error('Invalid encrypted object header.');
    }
  }
  if (bytes[5] !== WIRE_VERSION) {
    throw new Error(`Unsupported object wire version (${bytes[5]}).`);
  }

  const header = bytes.subarray(0, HEADER_LEN);
  const objSalt = bytes.subarray(6, 22);
  const iv = bytes.subarray(22, 34);
  const ciphertextWithTag = bytes.subarray(34);

  const subkey = await deriveHkdfAesGcmKey(
    rawDekBytes,
    objSalt,
    `holo-memories:v2:obj:${objectType}:${objectId}`
  );

  const aad = buildObjectAad(header, { vaultId, objectType, objectId, meta });

  try {
    const plainBuffer = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv,
        additionalData: aad,
        tagLength: GCM_TAG_BITS,
      },
      subkey,
      ciphertextWithTag
    );
    return new Uint8Array(plainBuffer);
  } catch {
    throw new Error(
      `Authentication failed for ${objectType} (${objectId}). Tampering or wrong key detected.`
    );
  }
}

export async function encryptJsonObject(obj, rawDekBytes, context) {
  const plainBytes = encoder.encode(JSON.stringify(obj));
  return encryptBinaryObject(plainBytes, rawDekBytes, context);
}

export async function decryptJsonObject(wireBytes, rawDekBytes, context) {
  const plainBytes = await decryptBinaryObject(wireBytes, rawDekBytes, context);
  return JSON.parse(decoder.decode(plainBytes));
}

/**
 * Compresses an image File/Blob directly to binary WebP/JPEG Uint8Array (no base64 overhead!).
 */
export function compressPhotoToBinary(file, maxDimension = 960, quality = 0.83) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Unsupported image file format.'));
    };
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        if (width >= height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob(
        async (webpBlob) => {
          if (webpBlob && webpBlob.type === 'image/webp') {
            const buf = await webpBlob.arrayBuffer();
            resolve({
              bytes: new Uint8Array(buf),
              mimeType: 'image/webp',
              width,
              height,
            });
            return;
          }
          canvas.toBlob(
            async (jpgBlob) => {
              if (!jpgBlob) {
                reject(new Error('Image compression failed.'));
                return;
              }
              const buf = await jpgBlob.arrayBuffer();
              resolve({
                bytes: new Uint8Array(buf),
                mimeType: 'image/jpeg',
                width,
                height,
              });
            },
            'image/jpeg',
            quality
          );
        },
        'image/webp',
        quality
      );
    };
    img.src = objectUrl;
  });
}

/**
 * Legacy v1 PBKDF2 decryptor used ONLY for 1-click migration of an old local vault.enc.json into Google Drive.
 */
export async function decryptLegacyV1VaultFile(envelope, password) {
  const salt = base64ToBytes(envelope.salt);
  const iv = base64ToBytes(envelope.iv);
  const ciphertext = base64ToBytes(envelope.ciphertext);
  const iterations = envelope.iterations || 250000;

  const keyMat = await crypto.subtle.importKey(
    'raw',
    encoder.encode(String(password || '').trim()),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    keyMat,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );
  const plainBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    key,
    ciphertext
  );
  const parsed = JSON.parse(decoder.decode(plainBuf));
  if (!parsed?.vault) throw new Error('Invalid legacy vault.');
  return parsed.vault;
}
