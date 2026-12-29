// Local IndexedDB Ciphertext Cache + Ephemeral In-Memory Decrypted ObjectURL Cache
// Stores ONLY encrypted HOLO2 ciphertext bytes on disk so Drive photos never re-download unnecessarily,
// while plaintext ObjectURLs exist strictly in volatile browser RAM during an unlocked session.

const DB_NAME = 'holo_encrypted_blob_cache_v2';
const STORE_NAME = 'cipher_blobs';
const DB_VERSION = 1;

class EncryptedPhotoCache {
  constructor() {
    this.dbPromise = null;
    this.ramObjectUrls = new Map(); // photoId -> blob: URL
    this.inflight = new Map(); // photoId -> Promise<string>
  }

  openDb() {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise((resolve) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    });
    return this.dbPromise;
  }

  async getCipherBytes(cacheKey) {
    const db = await this.openDb();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(cacheKey);
        req.onsuccess = () =>
          resolve(req.result ? new Uint8Array(req.result) : null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async putCipherBytes(cacheKey, wireBytes) {
    const db = await this.openDb();
    if (!db) return;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        // Store standalone ArrayBuffer slice
        const buf = wireBytes.buffer.slice(
          wireBytes.byteOffset,
          wireBytes.byteOffset + wireBytes.byteLength
        );
        tx.objectStore(STORE_NAME).put(buf, cacheKey);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  getRamUrl(photoId) {
    return this.ramObjectUrls.get(photoId) || null;
  }

  setRamUrl(photoId, plainBytes, mimeType = 'image/webp') {
    const existing = this.ramObjectUrls.get(photoId);
    if (existing) return existing;
    const blob = new Blob([plainBytes], { type: mimeType });
    const url = URL.createObjectURL(blob);
    this.ramObjectUrls.set(photoId, url);
    return url;
  }

  revokeAllRamUrls() {
    for (const url of this.ramObjectUrls.values()) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
    }
    this.ramObjectUrls.clear();
    this.inflight.clear();
  }
}

export const photoCache = new EncryptedPhotoCache();
