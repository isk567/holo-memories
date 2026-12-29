# Pocket Memories • Zero-Knowledge Google Drive Holographic Pack & Binder

A private holographic trading card pack opener, daily couple ritual hub, and digital collector binder backed by **Argon2id Envelope Encryption** and **Google Drive per-account sync** (**zero photos stored on GitHub**).

## Security & Cloud Architecture

- **Zero Photos on GitHub**: GitHub Pages hosts strictly static application UI code (`.html`, `.js`, `.css`). All encrypted photo blobs, manifests, and per-user progress files live inside `intisarkhan32@gmail.com`'s private Google Drive folder (`PocketMemories_EncryptedVault/`).
- **Argon2id + Envelope Encryption (`HOLO2`)**:
  - **KDF**: WebAssembly **Argon2id** (`64 MiB` memory, `3` iterations, parallelism `1`, `256-bit` CSPRNG salt) expanded via `HKDF-SHA256` into a 256-bit **Key-Encryption Key (`KEK`)**.
  - **Envelope Key**: Separate CSPRNG **256-bit Data Encryption Key (`DEK`)** wrapped under `KEK` via `AES-256-GCM` (`96-bit` random IV, `128-bit` auth tag) with canonical envelope parameters bound in **AAD**.
  - **Per-Object Key Isolation**: Each photo, manifest, and user-progress file derives an independent 256-bit key via `HKDF-SHA256(DEK, 128-bit random object salt, contextInfo)` and encrypts with `AES-256-GCM`, a fresh `96-bit` random IV, `128-bit` authentication tag, and **Contextual AAD** (`header + vaultId + objectType + objectId + mimeType`) preventing cross-object swap or header tampering.
- **Google OAuth & Per-Account Cross-Device Sync**:
  - Only `intisarkhan32@gmail.com` (Owner) and explicitly authorized Google accounts can access the Drive vault.
  - Each authorized Google account stores its own encrypted progress (`users/user_<sha256>.enc`) so pulled cards, daily streaks, Top-3 Showcase Stand pins, and reactions sync seamlessly across phones and laptops.
