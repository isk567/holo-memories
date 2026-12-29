import React, {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  BookOpen,
  Check,
  CircleHelp,
  Cloud,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AuthGateScreen } from './components/AuthGateScreen';
import { PackOpener } from './components/PackOpener';
import { DigitalBinder } from './components/DigitalBinder';
import { CardModal } from './components/CardModal';
import { HelpTutorialModal } from './components/HelpTutorialModal';
import { getGoogleClientId, isOwnerEmail } from './config/cloudConfig';
import {
  createKeyEnvelope,
  generateRandomDek,
  generateRandomId,
  unwrapKeyEnvelope,
} from './crypto/envelopeCrypto';
import {
  getRememberedGoogleSession,
  markGoogleAccessTokenExpired,
  refreshGoogleAccessToken,
  signInWithGoogle,
  signOutGoogle,
} from './services/googleAuth';
import {
  clearEncryptedVaultSnapshot,
  clearRememberedVaultSession,
  loadEncryptedVaultSnapshot,
  loadRememberedVaultSession,
  saveEncryptedVaultSnapshot,
  saveRememberedVaultSession,
} from './services/deviceSession';
import {
  connectDriveVaultStructure,
  decryptManifestContainer,
  fetchEncryptedManifestContainer,
  grantGoogleAccountVaultAccess,
  loadEncryptedUserProgress,
  prefetchEncryptedPhotosToCache,
  resolveEncryptedDrivePhotoUrl,
  saveEncryptedManifestToDrive,
  saveEncryptedUserProgress,
} from './services/googleDriveVault';
import { photoCache } from './services/photoCache';
import { recordDailyCheckIn } from './data/dailyRituals';
import {
  createEmptyVaultManifest,
  normalizeVault,
} from './utils/vaultDefaults';
import { soundEngine } from './utils/soundEngine';

const CreatorStudio = lazy(() => import('./components/CreatorStudio'));

const TUTORIAL_SEEN_KEY = 'holo_tutorial_seen_v1';

function getTodayKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function normalizeCodeStr(str) {
  return String(str || '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '');
}

function createFreshAccountProgress() {
  return {
    packsOpened: 0,
    pullCounts: {},
    favorites: [],
    showcaseIds: [],
    reactions: {},
    dailyDate: getTodayKey(),
    dailyUsed: 0,
    bonusPacks: 0,
    redeemedCodes: [],
    checkInDates: [],
    unsealedNoteDates: [],
    currentStreak: 0,
    updatedAt: 0,
    resetAt: 0,
    pendingDriveSync: false,
  };
}

function normalizeProgress(raw) {
  const base = createFreshAccountProgress();
  if (!raw) return base;
  return {
    ...base,
    ...raw,
    pullCounts: raw.pullCounts || {},
    favorites: Array.isArray(raw.favorites) ? raw.favorites : [],
    showcaseIds: Array.isArray(raw.showcaseIds) ? raw.showcaseIds : [],
    reactions: raw.reactions || {},
    redeemedCodes: Array.isArray(raw.redeemedCodes) ? raw.redeemedCodes : [],
    checkInDates: Array.isArray(raw.checkInDates) ? raw.checkInDates : [],
    unsealedNoteDates: Array.isArray(raw.unsealedNoteDates)
      ? raw.unsealedNoteDates
      : [],
  };
}

function getLocalProgressKey(email, collectionId) {
  return `holo_acct_prog_${String(email || '').toLowerCase()}_${
    collectionId || 'v2'
  }`;
}

function readLocalProgress(email, collectionId) {
  try {
    const raw = localStorage.getItem(getLocalProgressKey(email, collectionId));
    return raw ? normalizeProgress(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function writeLocalProgress(email, collectionId, prog) {
  try {
    localStorage.setItem(
      getLocalProgressKey(email, collectionId),
      JSON.stringify(prog)
    );
  } catch {
    // ignore
  }
}

/**
 * Monotonically merges local cached progress (e.g. pulls opened during 30-day instant boot)
 * with encrypted Google Drive progress so zero pulls, streaks, or reactions are ever lost.
 */
function mergeAccountProgress(localRaw, remoteRaw) {
  if (!remoteRaw && !localRaw) {
    return { merged: createFreshAccountProgress(), shouldUpload: false };
  }
  if (!remoteRaw) {
    const norm = normalizeProgress(localRaw);
    return {
      merged: norm,
      shouldUpload: Boolean(norm.packsOpened > 0 || norm.pendingDriveSync),
    };
  }
  if (!localRaw) {
    return {
      merged: { ...normalizeProgress(remoteRaw), pendingDriveSync: false },
      shouldUpload: false,
    };
  }

  const local = normalizeProgress(localRaw);
  const remote = normalizeProgress(remoteRaw);
  const remoteTs =
    remote.updatedAt || (remoteRaw.syncedAt ? Date.parse(remoteRaw.syncedAt) || 0 : 0);
  const localTs = local.updatedAt || 0;

  // Respect an explicit Studio progress reset if it happened more recently than remote sync
  if (local.resetAt && local.resetAt > remoteTs) {
    return { merged: local, shouldUpload: true };
  }

  const newer = localTs >= remoteTs ? local : remote;
  const mergedCounts = { ...remote.pullCounts };
  for (const [cid, cnt] of Object.entries(local.pullCounts)) {
    mergedCounts[cid] = Math.max(mergedCounts[cid] || 0, cnt || 0);
  }

  const union = (a = [], b = []) => Array.from(new Set([...a, ...b]));

  const merged = normalizeProgress({
    ...newer,
    packsOpened: Math.max(local.packsOpened || 0, remote.packsOpened || 0),
    pullCounts: mergedCounts,
    redeemedCodes: union(remote.redeemedCodes, local.redeemedCodes),
    checkInDates: union(remote.checkInDates, local.checkInDates).sort(),
    unsealedNoteDates: union(remote.unsealedNoteDates, local.unsealedNoteDates),
    updatedAt: Math.max(localTs, remoteTs),
    pendingDriveSync: false,
  });

  const shouldUpload =
    Boolean(local.pendingDriveSync) ||
    merged.packsOpened > (remote.packsOpened || 0);

  return { merged, shouldUpload };
}

export default function App() {
  // 30-Day Persistent Google Auth & Drive Connection State
  const [googleSession, setGoogleSession] = useState(() =>
    getRememberedGoogleSession()
  );
  const [isRestoringSession, setIsRestoringSession] = useState(() =>
    Boolean(getRememberedGoogleSession()?.user?.email)
  );
  const [driveStructure, setDriveStructure] = useState(null);
  const [manifestContainer, setManifestContainer] = useState(null);
  const [isConnectingDrive, setIsConnectingDrive] = useState(false);
  const [isSyncingDrive, setIsSyncingDrive] = useState(false);
  const [isAutoUnlocking, setIsAutoUnlocking] = useState(false);
  const [driveError, setDriveError] = useState('');
  const [syncRevision, setSyncRevision] = useState(0);

  // Unlocked Zero-Knowledge Vault State (DEK kept strictly in volatile RAM while running)
  const [vault, setVault] = useState(null);
  const [keyEnvelope, setKeyEnvelope] = useState(null);
  const [vaultDaysRemaining, setVaultDaysRemaining] = useState(30);
  const dekRef = useRef(null);
  const savedVaultSessionRef = useRef(null);
  const progressFileIdRef = useRef(null);
  const syncTimerRef = useRef(null);
  const sessionMenuRef = useRef(null);

  // Collector UI State
  const [activeView, setActiveView] = useState('packs');
  const [inspectedCard, setInspectedCard] = useState(null);
  const [studioOpen, setStudioOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [sessionMenuOpen, setSessionMenuOpen] = useState(false);
  const [muted, setMuted] = useState(soundEngine.muted);
  const [progress, setProgress] = useState(createFreshAccountProgress);

  const googleUser = googleSession?.user || null;
  const accessToken = googleSession?.accessToken || '';
  const hasFreshToken = Boolean(googleSession?.hasFreshToken && accessToken);
  const isOwner = isOwnerEmail(googleUser?.email);
  const todayKey = getTodayKey();

  // Close Account/Session dropdown on outside click
  useEffect(() => {
    if (!sessionMenuOpen) return undefined;
    const onPointerDown = (e) => {
      if (
        sessionMenuRef.current &&
        !sessionMenuRef.current.contains(e.target)
      ) {
        setSessionMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [sessionMenuOpen]);

  // Gently auto-open the 5-step Collector Mini-Tutorial on a new collector's very first unlock
  const maybeShowFirstTimeTutorial = useCallback((ownerFlag, loadedProgress) => {
    if (ownerFlag) return;
    try {
      if (
        (loadedProgress?.packsOpened || 0) === 0 &&
        !localStorage.getItem(TUTORIAL_SEEN_KEY)
      ) {
        localStorage.setItem(TUTORIAL_SEEN_KEY, '1');
        setHelpOpen(true);
      }
    } catch {
      // ignore
    }
  }, []);

  // ============================================================================
  // 1. INSTANT 30-DAY AUTO-UNLOCK FROM LOCAL ENCRYPTED SNAPSHOT (<30ms BOOT!)
  // ============================================================================
  useEffect(() => {
    let cancelled = false;
    const email = googleUser?.email;
    if (!email) {
      setIsRestoringSession(false);
      savedVaultSessionRef.current = null;
      return undefined;
    }

    async function tryInstant30DayRestore() {
      try {
        const [savedSession, snap] = await Promise.all([
          loadRememberedVaultSession(email),
          loadEncryptedVaultSnapshot(email),
        ]);
        if (cancelled) return;

        savedVaultSessionRef.current = savedSession;
        if (savedSession?.daysRemaining) {
          setVaultDaysRemaining(savedSession.daysRemaining);
        }

        if (savedSession && snap?.manifestContainer && !dekRef.current) {
          let activeDek = savedSession.rawDekBytes;
          const snapEnv = snap.manifestContainer.keyEnvelope;

          if (
            snapEnv?.vaultId &&
            savedSession.vaultId !== snapEnv.vaultId &&
            savedSession.passcode
          ) {
            activeDek = await unwrapKeyEnvelope(snapEnv, savedSession.passcode);
          }

          let rawManifest = null;
          try {
            rawManifest = await decryptManifestContainer(
              snap.manifestContainer,
              activeDek
            );
          } catch {
            if (savedSession.passcode) {
              activeDek = await unwrapKeyEnvelope(snapEnv, savedSession.passcode);
              rawManifest = await decryptManifestContainer(
                snap.manifestContainer,
                activeDek
              );
            }
          }

          if (rawManifest && !cancelled) {
            const unlockedVault = normalizeVault(rawManifest);
            const allowedSet = new Set(
              (unlockedVault.authorizedEmails || []).map((e) => e.toLowerCase())
            );
            if (isOwnerEmail(email) || allowedSet.has(email.toLowerCase())) {
              const localProg =
                readLocalProgress(email, unlockedVault.collectionId) ||
                createFreshAccountProgress();

              dekRef.current = activeDek;
              setKeyEnvelope(snapEnv);
              if (snap.driveStructure) setDriveStructure(snap.driveStructure);
              setManifestContainer(snap.manifestContainer);
              setVault(unlockedVault);
              setProgress(localProg);
              maybeShowFirstTimeTutorial(isOwnerEmail(email), localProg);
            }
          }
        }
      } catch {
        // Fallback to live Drive connection below
      } finally {
        if (!cancelled) setIsRestoringSession(false);
      }
    }

    tryInstant30DayRestore();
    return () => {
      cancelled = true;
    };
  }, [googleUser?.email, maybeShowFirstTimeTutorial]);

  // ============================================================================
  // 2. LIVE GOOGLE DRIVE SYNC & BACKGROUND PHOTO PRE-CACHING
  // ============================================================================
  useEffect(() => {
    let cancelled = false;
    const abortCtrl = new AbortController();

    if (!hasFreshToken || !accessToken || !googleUser?.email) {
      return undefined;
    }

    async function syncDrive() {
      const alreadyUnlocked = Boolean(dekRef.current);
      if (!alreadyUnlocked) setIsConnectingDrive(true);
      setIsSyncingDrive(true);
      setDriveError('');

      try {
        const structure = await connectDriveVaultStructure(
          accessToken,
          googleUser.email
        );
        if (cancelled) return;
        setDriveStructure(structure);

        if (!structure.manifestFileId) {
          setManifestContainer(null);
          return;
        }

        const container = await fetchEncryptedManifestContainer(
          accessToken,
          structure.manifestFileId
        );
        if (cancelled || !container) return;

        setManifestContainer(container);
        await saveEncryptedVaultSnapshot(googleUser.email, {
          manifestContainer: container,
          driveStructure: structure,
        });

        // Determine active DEK (either already in RAM or from 30-day remembered device key)
        let activeDek = dekRef.current;
        const savedSession =
          savedVaultSessionRef.current ||
          (await loadRememberedVaultSession(googleUser.email));

        if (!activeDek && savedSession) {
          if (!cancelled) setIsAutoUnlocking(true);
          activeDek = savedSession.rawDekBytes;
        }

        if (!activeDek) return;

        // Decrypt fresh Drive manifest (fallback to saved 30-day passcode if envelope rotated)
        let rawManifest = null;
        try {
          rawManifest = await decryptManifestContainer(container, activeDek);
        } catch {
          if (savedSession?.passcode) {
            activeDek = await unwrapKeyEnvelope(
              container.keyEnvelope,
              savedSession.passcode
            );
            rawManifest = await decryptManifestContainer(container, activeDek);
            await saveRememberedVaultSession({
              email: googleUser.email,
              vaultId: container.keyEnvelope.vaultId,
              rawDekBytes: activeDek,
              passcode: savedSession.passcode,
              remember30Days: true,
            });
          } else if (!alreadyUnlocked) {
            // Saved key no longer matches (e.g. passcode changed by owner); clear & ask once
            await clearRememberedVaultSession(googleUser.email);
            savedVaultSessionRef.current = null;
            return;
          } else {
            return;
          }
        }

        if (cancelled || !rawManifest) return;

        const prevAuthSet = new Set(
          (rawManifest.authorizedEmails || []).map((e) =>
            String(e).toLowerCase()
          )
        );
        const unlockedVault = normalizeVault(rawManifest);

        // Double-check allowlist
        const allowedSet = new Set(
          (unlockedVault.authorizedEmails || []).map((e) => e.toLowerCase())
        );
        if (
          !isOwnerEmail(googleUser.email) &&
          !allowedSet.has(googleUser.email.toLowerCase())
        ) {
          activeDek.fill(0);
          dekRef.current = null;
          await clearRememberedVaultSession(googleUser.email);
          await clearEncryptedVaultSnapshot(googleUser.email);
          setVault(null);
          setDriveError(
            `Your Google account (${googleUser.email}) is no longer on the vault allowlist.`
          );
          return;
        }

        // Auto-grant Drive IAM for any newly added default collector emails when Owner syncs
        if (isOwnerEmail(googleUser.email)) {
          const newlyAdded = (unlockedVault.authorizedEmails || []).filter(
            (em) => !isOwnerEmail(em) && !prevAuthSet.has(em.toLowerCase())
          );
          if (newlyAdded.length > 0) {
            Promise.all(
              newlyAdded.map((em) =>
                grantGoogleAccountVaultAccess({
                  accessToken,
                  structure,
                  targetEmail: em,
                }).catch(() => {})
              )
            ).then(() => {
              saveEncryptedManifestToDrive({
                accessToken,
                structure,
                keyEnvelope: container.keyEnvelope,
                manifestData: unlockedVault,
                rawDekBytes: activeDek,
              }).catch(() => {});
            });
          }
        }

        dekRef.current = activeDek;
        setKeyEnvelope(container.keyEnvelope);
        setVault(unlockedVault);

        // Load & monotonically merge remote Drive progress with local progress
        const localProg = readLocalProgress(
          googleUser.email,
          unlockedVault.collectionId
        );
        let remoteProg = null;
        try {
          const remote = await loadEncryptedUserProgress({
            accessToken,
            usersFolderId: structure.usersFolderId,
            vaultId: container.keyEnvelope.vaultId,
            userEmail: googleUser.email,
            rawDekBytes: activeDek,
          });
          if (remote?.fileId) progressFileIdRef.current = remote.fileId;
          if (
            remote?.data &&
            (!remote.data.seasonId ||
              remote.data.seasonId === unlockedVault.collectionId)
          ) {
            remoteProg = remote.data;
          }
        } catch {
          // ignore offline/transient error
        }

        if (cancelled) return;

        const { merged, shouldUpload } = mergeAccountProgress(
          localProg,
          remoteProg
        );
        writeLocalProgress(
          googleUser.email,
          unlockedVault.collectionId,
          merged
        );
        setProgress(merged);
        maybeShowFirstTimeTutorial(isOwnerEmail(googleUser.email), merged);

        if (shouldUpload && structure.usersFolderId) {
          saveEncryptedUserProgress({
            accessToken,
            usersFolderId: structure.usersFolderId,
            existingFileId: progressFileIdRef.current,
            vaultId: container.keyEnvelope.vaultId,
            userEmail: googleUser.email,
            progressData: {
              ...merged,
              seasonId: unlockedVault.collectionId || 'v2',
            },
            rawDekBytes: activeDek,
          })
            .then((savedId) => {
              if (savedId) progressFileIdRef.current = savedId;
            })
            .catch(() => {});
        }

        // Quietly pre-cache all encrypted photos into IndexedDB for instant 30-day offline/cached loads!
        prefetchEncryptedPhotosToCache({
          accessToken,
          vaultId: container.keyEnvelope.vaultId,
          cards: unlockedVault.cards || [],
          signal: abortCtrl.signal,
        }).catch(() => {});
      } catch (err) {
        if (cancelled) return;
        if (err?.status === 401) {
          markGoogleAccessTokenExpired();
          setGoogleSession((prev) =>
            prev ? { ...prev, accessToken: '', hasFreshToken: false } : prev
          );
        } else if (!dekRef.current) {
          setDriveError(
            err.message || 'Could not access Google Drive encrypted vault.'
          );
        }
      } finally {
        if (!cancelled) {
          setIsConnectingDrive(false);
          setIsAutoUnlocking(false);
          setIsSyncingDrive(false);
        }
      }
    }

    syncDrive();
    return () => {
      cancelled = true;
      abortCtrl.abort();
    };
  }, [
    hasFreshToken,
    accessToken,
    googleUser?.email,
    syncRevision,
    maybeShowFirstTimeTutorial,
  ]);

  const handleGoogleSignIn = async (clientId, remember30Days = true) => {
    const session = await signInWithGoogle(clientId, { remember30Days });
    setGoogleSession(session);
  };

  const handleReconnectDriveToken = useCallback(
    async (overrideClientId = '') => {
      const cid = overrideClientId || getGoogleClientId();
      const refreshed = await refreshGoogleAccessToken(cid, googleUser);
      setGoogleSession(refreshed);
      setSyncRevision((r) => r + 1);
      return refreshed;
    },
    [googleUser]
  );

  const handleSyncDriveNow = async () => {
    setSessionMenuOpen(false);
    try {
      if (!hasFreshToken) {
        await handleReconnectDriveToken();
      } else {
        setSyncRevision((r) => r + 1);
      }
    } catch {
      // user closed popup
    }
  };

  const handleOpenStudio = async () => {
    setSessionMenuOpen(false);
    if (!isOwner) return;
    if (!hasFreshToken) {
      try {
        const refreshed = await handleReconnectDriveToken();
        if (!driveStructure?.rootFolderId && refreshed?.accessToken) {
          const structure = await connectDriveVaultStructure(
            refreshed.accessToken,
            refreshed.user.email
          );
          setDriveStructure(structure);
        }
      } catch {
        return;
      }
    }
    setStudioOpen(true);
  };

  const handleGoogleSignOut = async () => {
    setSessionMenuOpen(false);
    const email = googleUser?.email;
    if (dekRef.current) {
      dekRef.current.fill(0);
      dekRef.current = null;
    }
    savedVaultSessionRef.current = null;
    photoCache.revokeAllRamUrls();
    if (email) {
      await Promise.all([
        clearRememberedVaultSession(email),
        clearEncryptedVaultSnapshot(email),
      ]);
    }
    await signOutGoogle(accessToken);
    setGoogleSession(null);
    setDriveStructure(null);
    setManifestContainer(null);
    setVault(null);
    setKeyEnvelope(null);
    setStudioOpen(false);
    setInspectedCard(null);
  };

  const handleLockVault = async () => {
    setSessionMenuOpen(false);
    if (dekRef.current) {
      dekRef.current.fill(0);
      dekRef.current = null;
    }
    savedVaultSessionRef.current = null;
    photoCache.revokeAllRamUrls();
    if (googleUser?.email) {
      await clearRememberedVaultSession(googleUser.email);
    }
    setVault(null);
    setKeyEnvelope(null);
    setStudioOpen(false);
    setInspectedCard(null);
  };

  // Debounced background cloud sync of per-account encrypted progress to Google Drive
  const persistAccountProgress = useCallback(
    (nextProgress, activeVault = vault, activeEnvelope = keyEnvelope) => {
      if (!googleUser?.email || !activeEnvelope) return;

      const stamped = {
        ...nextProgress,
        updatedAt: Date.now(),
        pendingDriveSync: !(
          hasFreshToken &&
          accessToken &&
          driveStructure?.usersFolderId &&
          dekRef.current
        ),
      };

      // Always keep an instant local copy keyed by account + season
      writeLocalProgress(
        googleUser.email,
        activeVault?.collectionId || 'v2',
        stamped
      );

      if (
        !hasFreshToken ||
        !accessToken ||
        !driveStructure?.usersFolderId ||
        !dekRef.current
      ) {
        return;
      }

      clearTimeout(syncTimerRef.current);
      syncTimerRef.current = setTimeout(async () => {
        if (!dekRef.current) return;
        try {
          const savedId = await saveEncryptedUserProgress({
            accessToken,
            usersFolderId: driveStructure.usersFolderId,
            existingFileId: progressFileIdRef.current,
            vaultId: activeEnvelope.vaultId,
            userEmail: googleUser.email,
            progressData: {
              ...stamped,
              pendingDriveSync: false,
              seasonId: activeVault?.collectionId || 'v2',
            },
            rawDekBytes: dekRef.current,
          });
          if (savedId) progressFileIdRef.current = savedId;
          writeLocalProgress(
            googleUser.email,
            activeVault?.collectionId || 'v2',
            { ...stamped, pendingDriveSync: false }
          );
        } catch (err) {
          if (err?.status === 401) {
            markGoogleAccessTokenExpired();
            setGoogleSession((prev) =>
              prev ? { ...prev, accessToken: '', hasFreshToken: false } : prev
            );
          }
        }
      }, 450);
    },
    [
      hasFreshToken,
      accessToken,
      driveStructure,
      googleUser?.email,
      vault,
      keyEnvelope,
    ]
  );

  // Unlock Existing Argon2id Drive Vault OR Initialize Brand-New Drive Vault for intisarkhan32@gmail.com
  const handleUnlockOrCreateVault = async (
    passcode,
    remember30Days = true
  ) => {
    if (!driveStructure || !googleUser) {
      throw new Error('Sign in with Google first.');
    }

    const shouldRemember =
      remember30Days && googleSession?.remember30Days !== false;

    if (!manifestContainer) {
      if (!isOwner) {
        throw new Error('Only the vault owner can initialize a new vault.');
      }
      const rawDek = generateRandomDek();
      const newVaultId = generateRandomId('vault');
      const envelope = await createKeyEnvelope(rawDek, passcode, newVaultId);
      const initialManifest = createEmptyVaultManifest();

      const manifestFileId = await saveEncryptedManifestToDrive({
        accessToken,
        structure: driveStructure,
        keyEnvelope: envelope,
        manifestData: initialManifest,
        rawDekBytes: rawDek,
      });

      for (const em of initialManifest.authorizedEmails || []) {
        if (!isOwnerEmail(em)) {
          grantGoogleAccountVaultAccess({
            accessToken,
            structure: driveStructure,
            targetEmail: em,
          }).catch(() => {});
        }
      }

      const updatedStructure = { ...driveStructure, manifestFileId };
      const freshContainer = await fetchEncryptedManifestContainer(
        accessToken,
        manifestFileId
      ).catch(() => null);

      await saveRememberedVaultSession({
        email: googleUser.email,
        vaultId: newVaultId,
        rawDekBytes: rawDek,
        passcode,
        remember30Days: shouldRemember,
      });
      if (freshContainer) {
        await saveEncryptedVaultSnapshot(googleUser.email, {
          manifestContainer: freshContainer,
          driveStructure: updatedStructure,
        });
      }

      dekRef.current = rawDek;
      setVaultDaysRemaining(30);
      setDriveStructure(updatedStructure);
      setKeyEnvelope(envelope);
      setVault(initialManifest);
      setProgress(createFreshAccountProgress());
      soundEngine.playUnlockChime();
      setStudioOpen(true);
      return;
    }

    // Unwrap existing 256-bit DEK via Argon2id (64 MiB) + Verify Envelope AAD
    const rawDek = await unwrapKeyEnvelope(
      manifestContainer.keyEnvelope,
      passcode
    );
    const rawManifest = await decryptManifestContainer(
      manifestContainer,
      rawDek
    );
    const unlockedVault = normalizeVault(rawManifest);

    // Double-check authorized email list inside the authenticated manifest
    const allowedSet = new Set(
      (unlockedVault.authorizedEmails || []).map((e) => e.toLowerCase())
    );
    if (!isOwner && !allowedSet.has(googleUser.email.toLowerCase())) {
      rawDek.fill(0);
      throw new Error(
        `Your Google account (${googleUser.email}) is not on the vault allowlist.`
      );
    }

    // Persist 30-day unlocked vault session & encrypted local snapshot
    await Promise.all([
      saveRememberedVaultSession({
        email: googleUser.email,
        vaultId: manifestContainer.keyEnvelope.vaultId,
        rawDekBytes: rawDek,
        passcode,
        remember30Days: shouldRemember,
      }),
      saveEncryptedVaultSnapshot(googleUser.email, {
        manifestContainer,
        driveStructure,
      }),
    ]);

    savedVaultSessionRef.current = shouldRemember
      ? {
          vaultId: manifestContainer.keyEnvelope.vaultId,
          rawDekBytes: rawDek,
          passcode,
          daysRemaining: 30,
        }
      : null;

    dekRef.current = rawDek;
    setVaultDaysRemaining(30);
    setKeyEnvelope(manifestContainer.keyEnvelope);
    setVault(unlockedVault);

    // Load & merge per-account encrypted progress from Google Drive
    const localProg = readLocalProgress(
      googleUser.email,
      unlockedVault.collectionId
    );
    let remoteProg = null;
    try {
      const remote = await loadEncryptedUserProgress({
        accessToken,
        usersFolderId: driveStructure.usersFolderId,
        vaultId: manifestContainer.keyEnvelope.vaultId,
        userEmail: googleUser.email,
        rawDekBytes: rawDek,
      });
      if (remote?.fileId) progressFileIdRef.current = remote.fileId;
      if (
        remote?.data &&
        (!remote.data.seasonId ||
          remote.data.seasonId === unlockedVault.collectionId)
      ) {
        remoteProg = remote.data;
      }
    } catch {
      // Fallback to local cache if offline
    }

    const { merged } = mergeAccountProgress(localProg, remoteProg);
    writeLocalProgress(googleUser.email, unlockedVault.collectionId, merged);
    setProgress(merged);
    soundEngine.playUnlockChime();
    maybeShowFirstTimeTutorial(isOwner, merged);

    // Quietly pre-cache encrypted photos in background
    if (hasFreshToken && accessToken) {
      prefetchEncryptedPhotosToCache({
        accessToken,
        vaultId: manifestContainer.keyEnvelope.vaultId,
        cards: unlockedVault.cards || [],
      }).catch(() => {});
    }
  };

  // Decrypts individual Google Drive photo blobs on demand (with IndexedDB ciphertext cache)
  const resolvePhotoUrl = useCallback(
    async (card) => {
      if (!card) return '';
      if (card.image) return card.image;
      if (!card.driveFileId || !dekRef.current || !keyEnvelope) return '';
      try {
        return await resolveEncryptedDrivePhotoUrl({
          accessToken,
          vaultId: keyEnvelope.vaultId,
          photoId: card.photoId,
          driveFileId: card.driveFileId,
          mimeType: card.mimeType || 'image/webp',
          rawDekBytes: dekRef.current,
        });
      } catch (err) {
        if (err?.status === 401) {
          markGoogleAccessTokenExpired();
          setGoogleSession((prev) =>
            prev ? { ...prev, accessToken: '', hasFreshToken: false } : prev
          );
        }
        return '';
      }
    },
    [accessToken, keyEnvelope]
  );

  const handleSaveManifestFromStudio = async (
    updatedVault,
    updatedEnvelope,
    updatedPasscode = ''
  ) => {
    if (!dekRef.current || !driveStructure) return;
    let activeToken = accessToken;
    if (!hasFreshToken) {
      const refreshed = await handleReconnectDriveToken();
      activeToken = refreshed.accessToken;
    }

    const norm = normalizeVault(updatedVault);
    const envToUse = updatedEnvelope || keyEnvelope;

    const newFileId = await saveEncryptedManifestToDrive({
      accessToken: activeToken,
      structure: driveStructure,
      keyEnvelope: envToUse,
      manifestData: norm,
      rawDekBytes: dekRef.current,
    });

    const nextStructure = { ...driveStructure, manifestFileId: newFileId };
    setDriveStructure(nextStructure);
    setKeyEnvelope(envToUse);
    setVault(norm);

    // Keep local 30-day encrypted snapshot & device session up to date!
    if (googleUser?.email) {
      if (updatedPasscode) {
        await saveRememberedVaultSession({
          email: googleUser.email,
          vaultId: envToUse.vaultId,
          rawDekBytes: dekRef.current,
          passcode: updatedPasscode,
          remember30Days: googleSession?.remember30Days !== false,
        });
      }
      const freshContainer = await fetchEncryptedManifestContainer(
        activeToken,
        newFileId
      ).catch(() => null);
      if (freshContainer) {
        setManifestContainer(freshContainer);
        await saveEncryptedVaultSnapshot(googleUser.email, {
          manifestContainer: freshContainer,
          driveStructure: nextStructure,
        });
      }
    }
  };

  // Daily Pack Quota Calculation
  const quota = useMemo(() => {
    const dailyLimit =
      typeof vault?.dailyPackLimit === 'number' ? vault.dailyPackLimit : 2;
    const isUnlimited = dailyLimit < 0;
    const usedToday =
      progress.dailyDate === todayKey ? progress.dailyUsed || 0 : 0;
    const dailyRemaining = isUnlimited
      ? 999
      : Math.max(0, dailyLimit - usedToday);
    const bonusRemaining = progress.bonusPacks || 0;
    return {
      isUnlimited,
      dailyLimit,
      usedToday,
      dailyRemaining,
      bonusRemaining,
      totalRemaining: isUnlimited ? 999 : dailyRemaining + bonusRemaining,
    };
  }, [
    vault?.dailyPackLimit,
    progress.dailyDate,
    progress.dailyUsed,
    progress.bonusPacks,
    todayKey,
  ]);

  const updateAndSyncProgress = useCallback(
    (updaterFn) => {
      setProgress((prev) => {
        const next = updaterFn(prev);
        persistAccountProgress(next);
        return next;
      });
    },
    [persistAccountProgress]
  );

  const handleRecordPackPull = useCallback(
    (pulledCards) => {
      if (!vault) return;
      const dailyLimit =
        typeof vault.dailyPackLimit === 'number' ? vault.dailyPackLimit : 2;

      updateAndSyncProgress((prev) => {
        const checkIn = recordDailyCheckIn(prev, todayKey);
        const base = checkIn.progress;

        const nextCounts = { ...(base.pullCounts || {}) };
        pulledCards.forEach((c) => {
          nextCounts[c.id] = (nextCounts[c.id] || 0) + 1;
        });

        let dailyUsed = base.dailyDate === todayKey ? base.dailyUsed || 0 : 0;
        let bonusPacks = base.bonusPacks || 0;

        if (dailyLimit >= 0) {
          if (dailyUsed < dailyLimit) {
            dailyUsed += 1;
          } else if (bonusPacks > 0) {
            bonusPacks -= 1;
          }
        }

        return {
          ...base,
          packsOpened: (base.packsOpened || 0) + 1,
          pullCounts: nextCounts,
          dailyDate: todayKey,
          dailyUsed,
          bonusPacks,
        };
      });
    },
    [vault, todayKey, updateAndSyncProgress]
  );

  const handleUnsealDailyNote = useCallback(() => {
    let checkInResult = null;
    updateAndSyncProgress((prev) => {
      checkInResult = recordDailyCheckIn(prev, todayKey);
      const unsealed = new Set(checkInResult.progress.unsealedNoteDates || []);
      unsealed.add(todayKey);
      return {
        ...checkInResult.progress,
        unsealedNoteDates: Array.from(unsealed),
      };
    });
    return checkInResult;
  }, [todayKey, updateAndSyncProgress]);

  const handleRedeemCode = useCallback(
    (rawInput) => {
      if (!vault) return { ok: false, error: 'Vault locked.' };
      const norm = normalizeCodeStr(rawInput);
      if (!norm) return { ok: false, error: 'Enter a code.' };

      const matched = (vault.redeemCodes || []).find(
        (c) => normalizeCodeStr(c.code) === norm
      );
      if (!matched) return { ok: false, error: 'Invalid code.' };

      if ((progress.redeemedCodes || []).includes(norm)) {
        return { ok: false, error: 'This code was already used.' };
      }

      const packsToAdd = Math.max(1, Number(matched.packs) || 2);
      updateAndSyncProgress((prev) => ({
        ...prev,
        bonusPacks: (prev.bonusPacks || 0) + packsToAdd,
        redeemedCodes: [...(prev.redeemedCodes || []), norm],
      }));

      return {
        ok: true,
        packsAdded: packsToAdd,
        note: matched.note || `Unlocked +${packsToAdd} bonus packs!`,
      };
    },
    [vault, progress.redeemedCodes, updateAndSyncProgress]
  );

  const handleToggleFavorite = useCallback(
    (cardId) => {
      updateAndSyncProgress((prev) => {
        const favs = new Set(prev.favorites || []);
        if (favs.has(cardId)) favs.delete(cardId);
        else favs.add(cardId);
        return { ...prev, favorites: Array.from(favs) };
      });
    },
    [updateAndSyncProgress]
  );

  const handleToggleShowcase = useCallback(
    (cardId) => {
      updateAndSyncProgress((prev) => {
        const list = [...(prev.showcaseIds || [])];
        const idx = list.indexOf(cardId);
        if (idx >= 0) {
          list.splice(idx, 1);
        } else {
          if (list.length >= 3) list.pop();
          list.unshift(cardId);
        }
        return { ...prev, showcaseIds: list };
      });
    },
    [updateAndSyncProgress]
  );

  const handleSetReaction = useCallback(
    (cardId, emoji) => {
      updateAndSyncProgress((prev) => {
        const nextReactions = { ...(prev.reactions || {}) };
        if (!emoji) delete nextReactions[cardId];
        else nextReactions[cardId] = emoji;
        return { ...prev, reactions: nextReactions };
      });
    },
    [updateAndSyncProgress]
  );

  const handleResetAccountProgress = useCallback(() => {
    const fresh = {
      ...createFreshAccountProgress(),
      updatedAt: Date.now(),
      resetAt: Date.now(),
    };
    setProgress(fresh);
    persistAccountProgress(fresh);
  }, [persistAccountProgress]);

  const handleRefillLocalDailyPacks = useCallback(() => {
    updateAndSyncProgress((prev) => ({
      ...prev,
      dailyDate: todayKey,
      dailyUsed: 0,
    }));
  }, [todayKey, updateAndSyncProgress]);

  const collectedCount = useMemo(() => {
    if (!vault?.cards) return 0;
    const counts = progress.pullCounts || {};
    return vault.cards.filter((c) => (counts[c.id] || 0) > 0).length;
  }, [vault, progress.pullCounts]);

  if (isRestoringSession) {
    return (
      <div className="vault-gate">
        <div className="vault-spotlight" />
      </div>
    );
  }

  if (!vault || !googleUser) {
    return (
      <>
        <AuthGateScreen
          googleUser={googleUser}
          hasFreshDriveToken={hasFreshToken}
          isNewDriveVault={Boolean(driveStructure && !manifestContainer)}
          isOwner={isOwner}
          isConnectingDrive={isConnectingDrive}
          isAutoUnlocking={isAutoUnlocking}
          driveError={driveError}
          onGoogleSignIn={handleGoogleSignIn}
          onReconnectDriveToken={handleReconnectDriveToken}
          onGoogleSignOut={handleGoogleSignOut}
          onUnlockOrCreateVault={handleUnlockOrCreateVault}
          onOpenHelp={() => setHelpOpen(true)}
        />

        <HelpTutorialModal
          isOpen={helpOpen}
          isOwner={isOwner}
          dailyPackLimit={2}
          cardsPerPack={4}
          onClose={() => setHelpOpen(false)}
        />
      </>
    );
  }

  const totalCards = vault.cards?.length || 0;
  const favSet = new Set(progress.favorites || []);
  const showcaseSet = new Set(progress.showcaseIds || []);
  const reactions = progress.reactions || {};
  const rememberDays = Math.min(
    googleSession?.daysRemaining || 30,
    vaultDaysRemaining || 30
  );

  return (
    <div className="app-shell">
      <div className="ambient-stage" />

      <header className="navbar">
        <div
          className="navbar__brand"
          onClick={() => setActiveView('packs')}
          role="button"
          tabIndex={0}
        >
          <span className="navbar__diamond" aria-hidden="true" />
          <span className="navbar__title">
            {vault.collectionTitle || 'Pocket Memories'}
          </span>
        </div>

        <nav className="navbar__segmented">
          <button
            type="button"
            className={`seg-tab ${activeView === 'packs' ? 'is-active' : ''}`}
            onClick={() => setActiveView('packs')}
          >
            <span>Packs</span>
            {!quota.isUnlimited && (
              <span className="seg-tab__count">{quota.totalRemaining}</span>
            )}
          </button>
          <button
            type="button"
            className={`seg-tab ${activeView === 'binder' ? 'is-active' : ''}`}
            onClick={() => setActiveView('binder')}
          >
            <span>Binder</span>
            <span className="seg-tab__count">
              {collectedCount}/{totalCards}
            </span>
          </button>
        </nav>

        <div className="navbar__actions">
          {/* Creator Studio is strictly accessible ONLY when signed in as intisarkhan32@gmail.com */}
          {isOwner && (
            <button
              type="button"
              className="btn-quiet nav-studio-btn"
              onClick={handleOpenStudio}
            >
              <SlidersHorizontal size={14} />
              <span className="hide-sm">Studio</span>
            </button>
          )}

          {/* Subtle 1-tap Drive sync chip shown only when 1-hr Drive token paused or actively syncing */}
          {(!hasFreshToken || isSyncingDrive) && (
            <button
              type="button"
              className={`btn-quiet nav-sync-pill ${
                progress.pendingDriveSync ? 'has-pending' : ''
              }`}
              onClick={handleSyncDriveNow}
              disabled={isSyncingDrive}
              title={
                isSyncingDrive
                  ? 'Syncing encrypted vault with Google Drive...'
                  : 'Tap once to check for new cards & sync progress to Google Drive'
              }
            >
              <RefreshCw
                size={13}
                className={isSyncingDrive ? 'is-spinning' : ''}
              />
              <span className="hide-sm">
                {isSyncingDrive ? 'Syncing' : 'Sync'}
              </span>
            </button>
          )}

          {/* Help & Interactive Mini-Tutorial Button */}
          <button
            type="button"
            className="btn-quiet nav-help-btn"
            onClick={() => setHelpOpen(true)}
            aria-label="Help & Mini-Tutorial"
            title="How Pocket Memories Works"
          >
            <CircleHelp size={15} />
            <span className="hide-sm">Help</span>
          </button>

          <button
            type="button"
            className="nav-icon-btn"
            onClick={() => setMuted(soundEngine.toggleMute())}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          >
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>

          {/* Account & 30-Day Remembered Session Popover Menu */}
          <div className="session-menu-wrap" ref={sessionMenuRef}>
            <button
              type="button"
              className={`nav-account-btn ${sessionMenuOpen ? 'is-open' : ''}`}
              onClick={() => setSessionMenuOpen((s) => !s)}
              aria-label="Account & 30-Day Session"
              title={`Signed in as ${googleUser.email} (Remembered for ${rememberDays}d)`}
            >
              {googleUser.picture ? (
                <img
                  src={googleUser.picture}
                  alt=""
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span>{googleUser.email[0].toUpperCase()}</span>
              )}
              <span
                className={`account-status-dot ${
                  hasFreshToken ? 'is-online' : 'is-cached'
                }`}
              />
            </button>

            {sessionMenuOpen && (
              <div className="session-popover">
                <div className="session-popover__head">
                  <strong>{googleUser.name || 'Collector'}</strong>
                  <span>{googleUser.email}</span>
                </div>

                <div className="session-status-box">
                  <div className="session-status-line">
                    <ShieldCheck size={13} />
                    <span>
                      Remembered for <b>{rememberDays}d</b> (Google &amp; Passcode)
                    </span>
                  </div>
                  <div className="session-status-line">
                    {hasFreshToken ? <Check size={13} /> : <Cloud size={13} />}
                    <span>
                      {hasFreshToken
                        ? 'Google Drive live sync active'
                        : progress.pendingDriveSync
                        ? 'Saved locally · Tap Sync to push to Drive'
                        : '30-day instant cache active'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  className="session-menu-item"
                  onClick={handleSyncDriveNow}
                >
                  <RefreshCw size={14} />
                  <span>Sync with Google Drive Now</span>
                </button>

                <button
                  type="button"
                  className="session-menu-item"
                  onClick={() => {
                    setSessionMenuOpen(false);
                    setHelpOpen(true);
                  }}
                >
                  <BookOpen size={14} />
                  <span>How It Works (Mini-Tutorial)</span>
                </button>

                <div className="session-menu-divider" />

                <button
                  type="button"
                  className="session-menu-item"
                  onClick={handleLockVault}
                >
                  <Lock size={14} />
                  <span>Lock Vault (Forget Saved Passcode)</span>
                </button>

                <button
                  type="button"
                  className="session-menu-item is-danger"
                  onClick={handleGoogleSignOut}
                >
                  <LogOut size={14} />
                  <span>Sign Out of Google</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="app-stage">
        {activeView === 'packs' ? (
          <PackOpener
            vault={vault}
            progress={progress}
            quota={quota}
            todayKey={todayKey}
            resolvePhotoUrl={resolvePhotoUrl}
            onRecordPackPull={handleRecordPackPull}
            onRedeemCode={handleRedeemCode}
            onUnsealDailyNote={handleUnsealDailyNote}
            onToggleFavorite={handleToggleFavorite}
            onInspectCard={(c) => setInspectedCard(c)}
            onOpenBinder={() => setActiveView('binder')}
          />
        ) : (
          <DigitalBinder
            vault={vault}
            progress={progress}
            resolvePhotoUrl={resolvePhotoUrl}
            onInspectCard={(c) => setInspectedCard(c)}
            onGoToPacks={() => setActiveView('packs')}
          />
        )}
      </main>

      {inspectedCard && (
        <CardModal
          card={inspectedCard}
          resolvePhotoUrl={resolvePhotoUrl}
          pullCount={progress.pullCounts?.[inspectedCard.id] || 1}
          isFavorite={favSet.has(inspectedCard.id)}
          isPinnedShowcase={showcaseSet.has(inspectedCard.id)}
          reaction={reactions[inspectedCard.id] || ''}
          onToggleFavorite={handleToggleFavorite}
          onToggleShowcase={handleToggleShowcase}
          onSetReaction={handleSetReaction}
          onClose={() => setInspectedCard(null)}
        />
      )}

      <HelpTutorialModal
        isOpen={helpOpen}
        isOwner={isOwner}
        dailyPackLimit={
          typeof vault.dailyPackLimit === 'number' ? vault.dailyPackLimit : 2
        }
        cardsPerPack={vault.cardsPerPack || 4}
        onClose={() => setHelpOpen(false)}
      />

      {isOwner && studioOpen && (
        <Suspense fallback={null}>
          <CreatorStudio
            vault={vault}
            keyEnvelope={keyEnvelope}
            rawDekBytes={dekRef.current}
            accessToken={accessToken}
            driveStructure={driveStructure}
            resolvePhotoUrl={resolvePhotoUrl}
            onSaveManifestToDrive={handleSaveManifestFromStudio}
            onResetLocalProgress={handleResetAccountProgress}
            onRefillLocalPacks={handleRefillLocalDailyPacks}
            onClose={() => setStudioOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
