import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckSquare,
  CloudUpload,
  Copy,
  FolderUp,
  ImagePlus,
  KeyRound,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Square,
  Ticket,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { HoloCard } from './HoloCard';
import {
  CARD_TYPES,
  FOIL_SHADERS,
} from '../data/cardTypes';
import {
  ALL_BORDERS_MAP,
  BORDERS_BY_RARITY,
  RARITY_ORDER,
  RARITY_TIERS,
  createRarityBorderDealer,
  resolveCardBorderConfig,
} from '../data/aestheticPresets';
import {
  PHOTO_FILTERS,
  normalizeVault,
} from '../utils/vaultDefaults';
import {
  PRIMARY_OWNER_EMAIL,
  buildShareableInviteLink,
  isOwnerEmail,
} from '../config/cloudConfig';
import {
  base64ToBytes,
  compressPhotoToBinary,
  createKeyEnvelope,
  decryptLegacyV1VaultFile,
  generateRandomId,
} from '../crypto/envelopeCrypto';
import {
  deleteDrivePhotoFile,
  fetchCollectorActivityForOwner,
  grantGoogleAccountVaultAccess,
  revokeGoogleAccountVaultAccess,
  uploadEncryptedPhotoToDrive,
} from '../services/googleDriveVault';
import { photoCache } from '../services/photoCache';
import { extractPhotoDate } from '../utils/exifDate';

function dataUrlToBytes(dataUrl) {
  const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl || '');
  if (!match) return null;
  return {
    mimeType: match[1],
    bytes: base64ToBytes(match[2]),
  };
}

function ContactThumb({ card, resolvePhotoUrl }) {
  const [src, setSrc] = useState(() => {
    if (card.image) return card.image;
    if (card.photoId) return photoCache.getRamUrl(card.photoId) || '';
    return '';
  });

  useEffect(() => {
    let cancelled = false;
    if (card.image) {
      setSrc(card.image);
      return undefined;
    }
    if (card.photoId) {
      const cached = photoCache.getRamUrl(card.photoId);
      if (cached) {
        setSrc(cached);
        return undefined;
      }
      if (card.driveFileId && resolvePhotoUrl) {
        resolvePhotoUrl(card)
          .then((url) => {
            if (!cancelled && url) setSrc(url);
          })
          .catch(() => {});
      }
    }
    return () => {
      cancelled = true;
    };
  }, [card, resolvePhotoUrl]);

  if (!src) return <div className="holo-card__art-skeleton" />;
  return (
    <img
      src={src}
      alt={card.name || `#${card.number}`}
      loading="lazy"
      decoding="async"
    />
  );
}

export default function CreatorStudio({
  vault,
  keyEnvelope,
  rawDekBytes,
  accessToken,
  driveStructure,
  resolvePhotoUrl,
  onSaveManifestToDrive,
  onResetLocalProgress,
  onRefillLocalPacks,
  onClose,
}) {
  const [draft, setDraft] = useState(() =>
    normalizeVault(JSON.parse(JSON.stringify(vault)))
  );
  const [activeTab, setActiveTab] = useState('cards');

  // Clean 4-Rarity × 4-Border Upload Selectors
  const [uploadRarity, setUploadRarity] = useState('auto'); // 'auto' | 'holo' | 'ir' | 'sir' | 'gold'
  const [uploadBorder, setUploadBorder] = useState('auto'); // 'auto' | borderId
  const [uploadTargetPackId, setUploadTargetPackId] = useState('all');
  const [uploadProgress, setUploadProgress] = useState(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isSavingManifest, setIsSavingManifest] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // Contact-sheet Grid & Multi-Select
  const [gridFilter, setGridFilter] = useState('all');
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => new Set());

  // Single Card Slide-Over Drawer
  const [editingCardId, setEditingCardId] = useState(null);
  const [previewFlipped, setPreviewFlipped] = useState(false);
  const [showCustomTextFields, setShowCustomTextFields] = useState(false);

  // Accounts & Activity
  const [newAuthEmail, setNewAuthEmail] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [collectorActivities, setCollectorActivities] = useState([]);
  const [loadingActivities, setLoadingActivities] = useState(false);

  // Rituals
  const [schedDate, setSchedDate] = useState('');
  const [schedLabel, setSchedLabel] = useState('Special Note');
  const [schedText, setSchedText] = useState('');
  const [newDailyNote, setNewDailyNote] = useState('');

  // Security
  const [newPasscode, setNewPasscode] = useState('');
  const [legacyPw, setLegacyPw] = useState('');
  const [confirmClearDeck, setConfirmClearDeck] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  const batchInputRef = useRef(null);
  const singleInputRef = useRef(null);
  const legacyFileRef = useRef(null);

  const notify = (msg) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? '' : curr));
    }, 3400);
  };

  const updateDraft = (updater) => {
    setDraft((prev) => (typeof updater === 'function' ? updater(prev) : updater));
    setHasUnsavedChanges(true);
  };

  const cards = draft.cards || [];
  const packs = draft.packs || [];
  const codes = draft.redeemCodes || [];
  const vaultId = keyEnvelope.vaultId;

  const editingCard = useMemo(
    () => cards.find((c) => c.id === editingCardId) || null,
    [cards, editingCardId]
  );

  const cardPackNamesMap = useMemo(() => {
    const map = {};
    cards.forEach((c) => {
      map[c.id] = packs
        .filter((p) => !p.allCardsPool && (p.cardIds || []).includes(c.id))
        .map((p) => p.name);
    });
    return map;
  }, [cards, packs]);

  const filteredCards = useMemo(() => {
    return cards.filter((c) => {
      if (gridFilter === 'unassigned') {
        return (cardPackNamesMap[c.id]?.length || 0) === 0;
      }
      if (gridFilter.startsWith('rarity:')) {
        return c.rarity === gridFilter.slice(7);
      }
      if (gridFilter.startsWith('pack:')) {
        const pk = packs.find((p) => p.id === gridFilter.slice(5));
        if (!pk) return true;
        return pk.allCardsPool ? true : (pk.cardIds || []).includes(c.id);
      }
      return true;
    });
  }, [cards, packs, gridFilter, cardPackNamesMap]);

  const refreshCollectorActivity = async () => {
    setLoadingActivities(true);
    try {
      const list = await fetchCollectorActivityForOwner({
        accessToken,
        usersFolderId: driveStructure.usersFolderId,
        vaultId,
        authorizedEmails: draft.authorizedEmails || [],
        rawDekBytes,
      });
      setCollectorActivities(list);
    } catch {
      // ignore
    } finally {
      setLoadingActivities(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'accounts') {
      refreshCollectorActivity();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  const handleSaveToDrive = async (
    overrideDraft = null,
    overrideEnvelope = null,
    updatedPasscode = ''
  ) => {
    const targetDraft = overrideDraft || draft;
    const targetEnvelope = overrideEnvelope || keyEnvelope;
    setIsSavingManifest(true);
    try {
      await onSaveManifestToDrive(targetDraft, targetEnvelope, updatedPasscode);
      setHasUnsavedChanges(false);
      notify('Synced encrypted vault to Google Drive');
    } catch (err) {
      notify(err.message || 'Failed to sync to Google Drive.');
    } finally {
      setIsSavingManifest(false);
    }
  };

  const processUploadedFiles = async (fileList) => {
    const files = Array.from(fileList || []).filter((f) =>
      f.type.startsWith('image/')
    );
    if (!files.length) return;

    const dealer = createRarityBorderDealer(uploadRarity, uploadBorder);
    setUploadProgress({ done: 0, total: files.length });

    try {
      const createdCards = [];
      let startNum = cards.length + 1;

      for (let i = 0; i < files.length; i += 3) {
        const slice = files.slice(i, i + 3);
        const batchResults = await Promise.all(
          slice.map(async (file, offset) => {
            const idxNum = startNum + i + offset;
            const [{ bytes, mimeType }, photoDate] = await Promise.all([
              compressPhotoToBinary(file, 960, 0.83),
              extractPhotoDate(file),
            ]);

            const photoId = generateRandomId('photo');
            const uploaded = await uploadEncryptedPhotoToDrive({
              accessToken,
              photosFolderId: driveStructure.photosFolderId,
              vaultId,
              photoId,
              plainBytes: bytes,
              mimeType,
              rawDekBytes,
            });

            const dealt = dealer.next(photoDate, '');
            return {
              id: generateRandomId('card'),
              number: String(idxNum).padStart(3, '0'),
              photoId: uploaded.photoId,
              driveFileId: uploaded.driveFileId,
              mimeType: uploaded.mimeType,
              focalX: 50,
              focalY: 50,
              zoom: 1,
              photoFilter: 'none',
              showStats: true,
              caption: '',
              specialBadge: '',
              backNote: '',
              ...dealt,
            };
          })
        );

        createdCards.push(...batchResults);
        setUploadProgress({
          done: Math.min(files.length, i + slice.length),
          total: files.length,
        });
      }

      const newIds = createdCards.map((c) => c.id);
      const updatedVault = {
        ...draft,
        cards: [...cards, ...createdCards],
        packs:
          uploadTargetPackId && uploadTargetPackId !== 'all'
            ? packs.map((p) =>
                p.id === uploadTargetPackId
                  ? {
                      ...p,
                      allCardsPool: false,
                      cardIds: Array.from(new Set([...(p.cardIds || []), ...newIds])),
                    }
                  : p
              )
            : packs,
      };

      setDraft(updatedVault);
      await handleSaveToDrive(updatedVault);
      notify(`Uploaded ${createdCards.length} encrypted photos to Drive`);
    } catch (err) {
      notify(err.message || 'Drive upload failed.');
    } finally {
      setUploadProgress(null);
    }
  };

  const updateSingleCard = (cardId, patch) => {
    updateDraft((prev) => ({
      ...prev,
      cards: prev.cards.map((c) => (c.id === cardId ? { ...c, ...patch } : c)),
    }));
  };

  // Switch a card's Rarity -> picks first border of that rarity + matching HP
  const setCardRarity = (card, newRarity) => {
    const tier = RARITY_TIERS[newRarity];
    const firstBorder = BORDERS_BY_RARITY[newRarity][0];
    const hp = tier.hps[Math.floor(Math.random() * tier.hps.length)];
    updateSingleCard(card.id, {
      rarity: newRarity,
      borderStyle: firstBorder.id,
      shader: firstBorder.shader,
      hp,
    });
  };

  // Switch a card's Border within its Rarity
  const setCardBorder = (card, borderObj) => {
    updateSingleCard(card.id, {
      rarity: borderObj.rarity,
      borderStyle: borderObj.id,
      shader: borderObj.shader,
    });
  };

  const toggleCardInPack = (cardId, packId) => {
    updateDraft((prev) => ({
      ...prev,
      packs: prev.packs.map((p) => {
        if (p.id !== packId) return p;
        const set = new Set(p.cardIds || []);
        if (set.has(cardId)) set.delete(cardId);
        else set.add(cardId);
        return { ...p, allCardsPool: false, cardIds: Array.from(set) };
      }),
    }));
  };

  const applyBatchPatch = (patchFn, label) => {
    if (!selectedIds.size) return;
    updateDraft((prev) => ({
      ...prev,
      cards: prev.cards.map((c) => (selectedIds.has(c.id) ? patchFn(c) : c)),
    }));
    notify(`${label} (${selectedIds.size} cards) — click Save Changes to Drive`);
  };

  const handleBatchAssignPack = (packId) => {
    if (!packId || !selectedIds.size) return;
    if (packId === '__unassign_all__') {
      updateDraft((prev) => ({
        ...prev,
        packs: prev.packs.map((p) => ({
          ...p,
          cardIds: (p.cardIds || []).filter((id) => !selectedIds.has(id)),
        })),
      }));
      notify(`Unassigned ${selectedIds.size} cards`);
      return;
    }
    updateDraft((prev) => ({
      ...prev,
      packs: prev.packs.map((p) => {
        if (p.id !== packId) return p;
        return {
          ...p,
          allCardsPool: false,
          cardIds: Array.from(new Set([...(p.cardIds || []), ...selectedIds])),
        };
      }),
    }));
    notify(`Assigned ${selectedIds.size} cards to pack`);
  };

  const handleBatchDelete = async () => {
    if (!selectedIds.size) return;
    const toDelete = cards.filter((c) => selectedIds.has(c.id));
    const remaining = cards.filter((c) => !selectedIds.has(c.id));
    remaining.forEach((c, i) => {
      c.number = String(i + 1).padStart(3, '0');
    });

    const nextVault = {
      ...draft,
      cards: remaining,
      packs: packs.map((p) => ({
        ...p,
        cardIds: (p.cardIds || []).filter((id) => !selectedIds.has(id)),
      })),
    };
    setDraft(nextVault);
    setSelectedIds(new Set());
    if (editingCardId && selectedIds.has(editingCardId)) setEditingCardId(null);

    Promise.all(
      toDelete.map((c) =>
        c.driveFileId ? deleteDrivePhotoFile(accessToken, c.driveFileId) : null
      )
    ).catch(() => {});

    await handleSaveToDrive(nextVault);
    notify(`Deleted ${toDelete.length} cards from Drive`);
  };

  const handleDeleteSingleCard = async (card) => {
    const remaining = cards.filter((c) => c.id !== card.id);
    remaining.forEach((c, i) => {
      c.number = String(i + 1).padStart(3, '0');
    });
    const nextVault = {
      ...draft,
      cards: remaining,
      packs: packs.map((p) => ({
        ...p,
        cardIds: (p.cardIds || []).filter((id) => id !== card.id),
      })),
    };
    setDraft(nextVault);
    setEditingCardId(null);
    if (card.driveFileId) {
      deleteDrivePhotoFile(accessToken, card.driveFileId).catch(() => {});
    }
    await handleSaveToDrive(nextVault);
    notify('Deleted card from Drive');
  };

  const handleAddAuthorizedAccount = async (e) => {
    e.preventDefault();
    const clean = newAuthEmail.trim().toLowerCase();
    if (!clean || !clean.includes('@')) return;
    setAuthBusy(true);
    try {
      await grantGoogleAccountVaultAccess({
        accessToken,
        structure: driveStructure,
        targetEmail: clean,
      });
      const merged = Array.from(
        new Set([...(draft.authorizedEmails || []), clean])
      );
      const nextRevoked = (draft.revokedEmails || []).filter(
        (x) => x.toLowerCase() !== clean
      );
      const nextVault = {
        ...draft,
        authorizedEmails: merged,
        revokedEmails: nextRevoked,
      };
      setDraft(nextVault);
      setNewAuthEmail('');
      await handleSaveToDrive(nextVault);
      notify(`Authorized ${clean}`);
      refreshCollectorActivity();
    } catch (err) {
      notify(err.message || 'Could not share Drive folder with that email.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRevokeAccount = async (email) => {
    if (isOwnerEmail(email)) return;
    setAuthBusy(true);
    try {
      await revokeGoogleAccountVaultAccess({
        accessToken,
        structure: driveStructure,
        targetEmail: email,
      });
      const nextEmails = (draft.authorizedEmails || []).filter(
        (e) => e.toLowerCase() !== email.toLowerCase()
      );
      const nextRevoked = Array.from(
        new Set([...(draft.revokedEmails || []), email.toLowerCase()])
      );
      const nextVault = {
        ...draft,
        authorizedEmails: nextEmails,
        revokedEmails: nextRevoked,
      };
      setDraft(nextVault);
      await handleSaveToDrive(nextVault);
      notify(`Revoked ${email}`);
      refreshCollectorActivity();
    } catch (err) {
      notify(err.message || 'Failed to revoke permission.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleChangeVaultPasscode = async (e) => {
    e.preventDefault();
    if (newPasscode.trim().length < 6) {
      notify('Use at least 6 characters.');
      return;
    }
    setIsSavingManifest(true);
    try {
      const freshEnvelope = await createKeyEnvelope(
        rawDekBytes,
        newPasscode.trim(),
        vaultId
      );
      await handleSaveToDrive(draft, freshEnvelope, newPasscode.trim());
      setNewPasscode('');
      notify('Re-wrapped DEK with new Argon2id passcode!');
    } catch (err) {
      notify(err.message || 'Passcode update failed.');
    } finally {
      setIsSavingManifest(false);
    }
  };

  const handleImportLegacyVault = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!legacyPw.trim()) {
      notify('Enter your old backup passcode first.');
      return;
    }

    setUploadProgress({ done: 0, total: 1 });
    try {
      const text = await file.text();
      const legacyEnv = JSON.parse(text);
      const oldVault = normalizeVault(
        await decryptLegacyV1VaultFile(legacyEnv, legacyPw.trim())
      );

      const oldCards = (oldVault.cards || []).filter(
        (c) => c.image && !c.image.startsWith('data:image/svg+xml')
      );
      if (!oldCards.length) {
        notify('No personal photos found in backup.');
        setUploadProgress(null);
        return;
      }

      const dealer = createRarityBorderDealer('auto', 'auto');
      const migrated = [];
      setUploadProgress({ done: 0, total: oldCards.length });

      for (let i = 0; i < oldCards.length; i++) {
        const oc = oldCards[i];
        const parsed = dataUrlToBytes(oc.image);
        if (!parsed) continue;

        const photoId = generateRandomId('photo');
        const uploaded = await uploadEncryptedPhotoToDrive({
          accessToken,
          photosFolderId: driveStructure.photosFolderId,
          vaultId,
          photoId,
          plainBytes: parsed.bytes,
          mimeType: parsed.mimeType,
          rawDekBytes,
        });

        const dealt = dealer.next(oc.caughtDate, '');
        migrated.push({
          ...dealt,
          id: generateRandomId('card'),
          number: String(cards.length + migrated.length + 1).padStart(3, '0'),
          photoId: uploaded.photoId,
          driveFileId: uploaded.driveFileId,
          mimeType: uploaded.mimeType,
          focalX: oc.focalX ?? 50,
          focalY: oc.focalY ?? 50,
          zoom: oc.zoom || 1,
          photoFilter: 'none',
          showStats: true,
          caption: oc.caption || '',
          specialBadge: oc.specialBadge || '',
          backNote: oc.backNote || '',
        });

        setUploadProgress({ done: i + 1, total: oldCards.length });
      }

      const nextVault = { ...draft, cards: [...cards, ...migrated] };
      setDraft(nextVault);
      await handleSaveToDrive(nextVault);
      setLegacyPw('');
      notify(`Migrated ${migrated.length} photos into Google Drive!`);
    } catch (err) {
      notify(err.message || 'Could not decrypt legacy backup.');
    } finally {
      setUploadProgress(null);
    }
  };

  const inviteUrl = buildShareableInviteLink();
  const editingBorderCfg = editingCard ? resolveCardBorderConfig(editingCard) : null;
  const activeUploadBorders =
    uploadRarity !== 'auto' ? BORDERS_BY_RARITY[uploadRarity] || [] : [];

  return (
    <div className="studio-backdrop">
      <div className="studio-window">
        <header className="studio-topbar">
          <div className="studio-brand">
            <h2>Drive Studio</h2>
            <span className="studio-count-pill">{cards.length} cards</span>
            {toastMsg && <span className="studio-toast">{toastMsg}</span>}
          </div>

          <div className="studio-topbar-actions">
            <button
              type="button"
              className="btn-primary"
              disabled={isSavingManifest}
              onClick={() => handleSaveToDrive()}
            >
              <CloudUpload size={14} />
              <span>
                {isSavingManifest
                  ? 'Syncing...'
                  : hasUnsavedChanges
                  ? 'Save Changes to Drive *'
                  : 'Saved to Drive'}
              </span>
            </button>
            <button
              type="button"
              className="modal-close-btn"
              onClick={onClose}
              aria-label="Close Studio"
            >
              <X size={17} />
            </button>
          </div>
        </header>

        <nav className="studio-nav">
          {[
            { id: 'cards', label: `Cards (${cards.length})` },
            { id: 'packs', label: `Packs (${packs.length})` },
            { id: 'rituals', label: 'Daily Notes & Codes' },
            { id: 'accounts', label: 'Accounts & Activity' },
            { id: 'security', label: 'Security & Reset' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              className={`studio-nav-btn ${activeTab === t.id ? 'is-active' : ''}`}
              onClick={() => setActiveTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <div className="studio-content">
          {/* =================================================================
              TAB 1: 4 RARITIES × 4 BORDERS UPLOAD & CONTACT GRID
             ================================================================= */}
          {activeTab === 'cards' && (
            <div className="cards-manager-layout">
              {/* Simple, Crystal-Clear Upload Box: 1. Rarity -> 2. Border -> 3. Pack */}
              <div
                className={`fast-upload-box ${isDragOver ? 'is-dragover' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragOver(true);
                }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragOver(false);
                  processUploadedFiles(e.dataTransfer.files);
                }}
              >
                <div className="rarity-upload-bar">
                  <div className="rarity-pill-group">
                    <span className="compact-label">1. Select Rarity for Upload</span>
                    <div className="rarity-5-tabs">
                      <button
                        type="button"
                        className={`rtab ${uploadRarity === 'auto' ? 'is-on' : ''}`}
                        onClick={() => {
                          setUploadRarity('auto');
                          setUploadBorder('auto');
                        }}
                      >
                        Auto Mix
                      </button>
                      {RARITY_ORDER.map((rKey) => (
                        <button
                          key={rKey}
                          type="button"
                          className={`rtab rtab--${rKey} ${
                            uploadRarity === rKey ? 'is-on' : ''
                          }`}
                          onClick={() => {
                            setUploadRarity(rKey);
                            setUploadBorder('auto');
                          }}
                        >
                          {RARITY_TIERS[rKey].stars} {RARITY_TIERS[rKey].name}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* If a specific rarity is picked, show its 4 visual border options! */}
                  {uploadRarity !== 'auto' && (
                    <div className="upload-border-picker">
                      <span className="compact-label">
                        2. {RARITY_TIERS[uploadRarity].name} Border (4 Styles)
                      </span>
                      <div className="upload-border-chips">
                        <button
                          type="button"
                          className={`ub-chip ${uploadBorder === 'auto' ? 'is-on' : ''}`}
                          onClick={() => setUploadBorder('auto')}
                        >
                          Cycle All 4
                        </button>
                        {activeUploadBorders.map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            className={`ub-chip ${uploadBorder === b.id ? 'is-on' : ''}`}
                            onClick={() => setUploadBorder(b.id)}
                          >
                            <span
                              className="ub-swatch-dot"
                              style={{ background: b.swatch }}
                            />
                            <span>{b.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="upload-bottom-row">
                    <label className="compact-ctl" style={{ minWidth: 210 }}>
                      <span>Assign Uploads To Pack</span>
                      <select
                        value={uploadTargetPackId}
                        onChange={(e) => setUploadTargetPackId(e.target.value)}
                      >
                        <option value="all">All Packs (Shared Pool)</option>
                        {packs.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <input
                      ref={batchInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      hidden
                      onChange={(e) => {
                        processUploadedFiles(e.target.files);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      className="btn-primary upload-main-btn"
                      disabled={Boolean(uploadProgress)}
                      onClick={() => batchInputRef.current?.click()}
                    >
                      <ImagePlus size={15} />
                      <span>
                        {uploadProgress
                          ? `Encrypting ${uploadProgress.done}/${uploadProgress.total}...`
                          : `Upload Photos (${
                              uploadRarity === 'auto'
                                ? 'Auto Mix'
                                : RARITY_TIERS[uploadRarity].badge
                            })`}
                      </span>
                    </button>
                  </div>
                </div>

                {uploadProgress && (
                  <div className="upload-prog-track">
                    <div
                      className="upload-prog-fill"
                      style={{
                        width: `${Math.round(
                          (uploadProgress.done / uploadProgress.total) * 100
                        )}%`,
                      }}
                    />
                  </div>
                )}
              </div>

              {/* Filter & Multi-Select Toolbar */}
              <div className="grid-toolbar">
                <div className="grid-filters">
                  <button
                    type="button"
                    className={`filter-tab ${gridFilter === 'all' ? 'is-active' : ''}`}
                    onClick={() => setGridFilter('all')}
                  >
                    All · {cards.length}
                  </button>

                  {RARITY_ORDER.map((rKey) => {
                    const cnt = cards.filter((c) => c.rarity === rKey).length;
                    return (
                      <button
                        key={rKey}
                        type="button"
                        className={`filter-tab ${
                          gridFilter === `rarity:${rKey}` ? 'is-active' : ''
                        }`}
                        onClick={() => setGridFilter(`rarity:${rKey}`)}
                      >
                        {RARITY_TIERS[rKey].stars} {RARITY_TIERS[rKey].name} · {cnt}
                      </button>
                    );
                  })}

                  {packs
                    .filter((p) => !p.allCardsPool)
                    .map((pk) => {
                      const cnt = (pk.cardIds || []).filter((id) =>
                        cards.some((c) => c.id === id)
                      ).length;
                      return (
                        <button
                          key={pk.id}
                          type="button"
                          className={`filter-tab ${
                            gridFilter === `pack:${pk.id}` ? 'is-active' : ''
                          }`}
                          onClick={() => setGridFilter(`pack:${pk.id}`)}
                        >
                          {pk.name} · {cnt}
                        </button>
                      );
                    })}
                </div>

                <div className="grid-select-actions">
                  <button
                    type="button"
                    className={`btn-secondary ${selectMode ? 'is-active' : ''}`}
                    onClick={() => {
                      setSelectMode((s) => !s);
                      setSelectedIds(new Set());
                    }}
                  >
                    {selectMode ? <CheckSquare size={14} /> : <Square size={14} />}
                    <span>{selectMode ? 'Done' : 'Batch Select'}</span>
                  </button>

                  {selectMode && filteredCards.length > 0 && (
                    <button
                      type="button"
                      className="btn-quiet"
                      onClick={() => {
                        if (selectedIds.size === filteredCards.length) {
                          setSelectedIds(new Set());
                        } else {
                          setSelectedIds(new Set(filteredCards.map((c) => c.id)));
                        }
                      }}
                    >
                      {selectedIds.size === filteredCards.length
                        ? 'Deselect All'
                        : `Select All (${filteredCards.length})`}
                    </button>
                  )}
                </div>
              </div>

              {/* Clean Batch Toolbar: Rarity, Border, Pack, Delete */}
              {selectMode && selectedIds.size > 0 && (
                <div className="batch-action-bar">
                  <strong className="batch-count">{selectedIds.size} selected</strong>

                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const rChoice = e.target.value;
                      const dealer = createRarityBorderDealer(rChoice, 'auto');
                      applyBatchPatch(
                        (c) => ({
                          ...c,
                          ...dealer.next(c.caughtDate, c.name),
                        }),
                        `Set Rarity → ${
                          rChoice === 'auto'
                            ? 'Auto Mix'
                            : RARITY_TIERS[rChoice]?.name
                        }`
                      );
                      e.target.value = '';
                    }}
                  >
                    <option value="" disabled>
                      Set Rarity (4 Tiers)...
                    </option>
                    <option value="auto">Auto Mix All 4 Rarities</option>
                    {RARITY_ORDER.map((rKey) => (
                      <option key={rKey} value={rKey}>
                        {RARITY_TIERS[rKey].badge} (Cycles its 4 borders)
                      </option>
                    ))}
                  </select>

                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const bObj = ALL_BORDERS_MAP[e.target.value];
                      if (!bObj) return;
                      const tier = RARITY_TIERS[bObj.rarity];
                      applyBatchPatch(
                        (c) => ({
                          ...c,
                          rarity: bObj.rarity,
                          borderStyle: bObj.id,
                          shader: bObj.shader,
                          hp: tier.hps[Math.floor(Math.random() * tier.hps.length)],
                        }),
                        `Border → ${bObj.name}`
                      );
                      e.target.value = '';
                    }}
                  >
                    <option value="" disabled>
                      Pick Exact Border (16)...
                    </option>
                    {RARITY_ORDER.map((rKey) => (
                      <optgroup key={rKey} label={RARITY_TIERS[rKey].badge}>
                        {BORDERS_BY_RARITY[rKey].map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name} — {b.tag}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>

                  <select
                    defaultValue=""
                    onChange={(e) => {
                      handleBatchAssignPack(e.target.value);
                      e.target.value = '';
                    }}
                  >
                    <option value="" disabled>
                      Assign to Pack...
                    </option>
                    {packs.map((p) => (
                      <option key={p.id} value={p.id}>
                        + {p.name}
                      </option>
                    ))}
                    <option value="__unassign_all__">Unassign from packs</option>
                  </select>

                  <button
                    type="button"
                    className="btn-secondary btn-danger-subtle"
                    onClick={handleBatchDelete}
                  >
                    <Trash2 size={13} />
                    <span>Delete</span>
                  </button>
                </div>
              )}

              {/* Contact Grid */}
              {filteredCards.length > 0 ? (
                <div className="contact-grid">
                  {filteredCards.map((c) => {
                    const isChecked = selectedIds.has(c.id);
                    const bCfg = resolveCardBorderConfig(c);
                    const rTier = RARITY_TIERS[bCfg.rarity] || RARITY_TIERS.holo;

                    return (
                      <div
                        key={c.id}
                        className={`contact-tile ${isChecked ? 'is-selected' : ''}`}
                        onClick={() => {
                          if (selectMode) {
                            setSelectedIds((prev) => {
                              const next = new Set(prev);
                              if (next.has(c.id)) next.delete(c.id);
                              else next.add(c.id);
                              return next;
                            });
                          } else {
                            setEditingCardId(c.id);
                            setPreviewFlipped(false);
                            setShowCustomTextFields(
                              Boolean(c.caption || c.specialBadge || c.backNote)
                            );
                          }
                        }}
                      >
                        <div className="contact-tile__img-wrap">
                          <ContactThumb
                            card={c}
                            resolvePhotoUrl={resolvePhotoUrl}
                          />

                          <span
                            className="contact-tile__num"
                            style={{ color: rTier.accentColor }}
                          >
                            #{c.number} · {rTier.stars}
                          </span>

                          {selectMode && (
                            <span
                              className={`contact-tile__check ${
                                isChecked ? 'is-on' : ''
                              }`}
                            >
                              {isChecked ? '✓' : ''}
                            </span>
                          )}
                        </div>

                        <div className="contact-tile__meta">
                          <span className="contact-tile__frame">{bCfg.name}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="empty-deck-prompt">
                  <p>
                    Pick one of the 4 Rarities above and drop your photos to encrypt &amp; upload to <b>{PRIMARY_OWNER_EMAIL}</b>&apos;s Google Drive.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* =================================================================
              TAB 2: BOOSTER PACKS
             ================================================================= */}
          {activeTab === 'packs' && (
            <div className="studio-narrow">
              <div className="panel-block">
                <h3>Collection Header &amp; Pack Size</h3>
                <div className="field-grid-3">
                  <label className="field-box">
                    <span>Collection Title</span>
                    <input
                      type="text"
                      value={draft.collectionTitle || ''}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          collectionTitle: e.target.value,
                        }))
                      }
                    />
                  </label>
                  <label className="field-box">
                    <span>Wrapper Series Label</span>
                    <input
                      type="text"
                      value={draft.coupleNames || ''}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          coupleNames: e.target.value,
                        }))
                      }
                    />
                  </label>
                  <label className="field-box">
                    <span>Cards Pulled Per Pack</span>
                    <select
                      value={draft.cardsPerPack || 4}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          cardsPerPack: Number(e.target.value),
                        }))
                      }
                    >
                      {[3, 4, 5, 6].map((n) => (
                        <option key={n} value={n}>
                          {n} Cards / Pack
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>

              <div className="panel-block">
                <div className="row-between">
                  <div>
                    <h3>Booster Packs ({packs.length})</h3>
                    <p className="muted-copy" style={{ margin: 0 }}>
                      Create themed packs and assign specific photos to each pack.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() =>
                      updateDraft((p) => ({
                        ...p,
                        packs: [
                          ...(p.packs || []),
                          {
                            id: generateRandomId('pack'),
                            name: `Pack ${(p.packs?.length || 0) + 1}`,
                            subtitle: 'Special Edition',
                            accentPrimary: '#f472b6',
                            accentSecondary: '#38bdf8',
                            badgeText: 'FIRST EDITION',
                            emblemType: 'fairy',
                            allCardsPool: false,
                            cardIds: [],
                          },
                        ],
                      }))
                    }
                  >
                    <Plus size={14} />
                    <span>New Pack</span>
                  </button>
                </div>

                {packs.map((pk, pIdx) => {
                  const assignedCount = (pk.cardIds || []).filter((id) =>
                    cards.some((c) => c.id === id)
                  ).length;

                  return (
                    <div key={pk.id} className="pack-row-card">
                      <div className="row-between">
                        <strong>
                          {pk.name}{' '}
                          <span className="mono-tag">
                            (
                            {pk.allCardsPool
                              ? `All ${cards.length} cards`
                              : `${assignedCount} assigned`}
                            )
                          </span>
                        </strong>

                        <div style={{ display: 'flex', gap: 6 }}>
                          {!pk.allCardsPool && (
                            <button
                              type="button"
                              className="btn-quiet"
                              onClick={() => {
                                setGridFilter(`pack:${pk.id}`);
                                setActiveTab('cards');
                              }}
                            >
                              View Cards →
                            </button>
                          )}
                          {packs.length > 1 && (
                            <button
                              type="button"
                              className="btn-quiet btn-danger-subtle"
                              onClick={() =>
                                updateDraft((d) => ({
                                  ...d,
                                  packs: d.packs.filter((_, i) => i !== pIdx),
                                }))
                              }
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="field-grid-3">
                        <label className="field-box">
                          <span>Pack Name</span>
                          <input
                            type="text"
                            value={pk.name}
                            onChange={(e) => {
                              const next = [...packs];
                              next[pIdx] = { ...pk, name: e.target.value };
                              updateDraft((d) => ({ ...d, packs: next }));
                            }}
                          />
                        </label>
                        <label className="field-box">
                          <span>Subtitle</span>
                          <input
                            type="text"
                            value={pk.subtitle}
                            onChange={(e) => {
                              const next = [...packs];
                              next[pIdx] = { ...pk, subtitle: e.target.value };
                              updateDraft((d) => ({ ...d, packs: next }));
                            }}
                          />
                        </label>
                        <label className="field-box">
                          <span>Card Pool Mode</span>
                          <select
                            value={pk.allCardsPool ? 'all' : 'assigned'}
                            onChange={(e) => {
                              const next = [...packs];
                              next[pIdx] = {
                                ...pk,
                                allCardsPool: e.target.value === 'all',
                              };
                              updateDraft((d) => ({ ...d, packs: next }));
                            }}
                          >
                            <option value="all">All Cards in Collection</option>
                            <option value="assigned">
                              Only Cards Assigned to This Pack
                            </option>
                          </select>
                        </label>
                      </div>

                      <div className="field-grid-3" style={{ marginTop: 10 }}>
                        <label className="field-box">
                          <span>Emblem</span>
                          <select
                            value={pk.emblemType || 'fairy'}
                            onChange={(e) => {
                              const next = [...packs];
                              next[pIdx] = { ...pk, emblemType: e.target.value };
                              updateDraft((d) => ({ ...d, packs: next }));
                            }}
                          >
                            {Object.values(CARD_TYPES).map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="field-box">
                          <span>Foil Tint A</span>
                          <input
                            type="color"
                            value={pk.accentPrimary || '#f472b6'}
                            onChange={(e) => {
                              const next = [...packs];
                              next[pIdx] = {
                                ...pk,
                                accentPrimary: e.target.value,
                              };
                              updateDraft((d) => ({ ...d, packs: next }));
                            }}
                          />
                        </label>
                        <label className="field-box">
                          <span>Foil Tint B</span>
                          <input
                            type="color"
                            value={pk.accentSecondary || '#38bdf8'}
                            onChange={(e) => {
                              const next = [...packs];
                              next[pIdx] = {
                                ...pk,
                                accentSecondary: e.target.value,
                              };
                              updateDraft((d) => ({ ...d, packs: next }));
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* =================================================================
              TAB 3: DAILY NOTES, 2-PACK LIMIT & SECRET CODES
             ================================================================= */}
          {activeTab === 'rituals' && (
            <div className="studio-narrow">
              <div className="panel-block">
                <h3>Daily Pack Limit</h3>
                <div className="field-grid-2">
                  <label className="field-box">
                    <span>Free Packs Per Day</span>
                    <select
                      value={draft.dailyPackLimit ?? 2}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          dailyPackLimit: Number(e.target.value),
                        }))
                      }
                    >
                      <option value={1}>1 Pack per Day</option>
                      <option value={2}>2 Packs per Day (Default)</option>
                      <option value={3}>3 Packs per Day</option>
                      <option value={4}>4 Packs per Day</option>
                      <option value={5}>5 Packs per Day</option>
                      <option value={-1}>Unlimited</option>
                    </select>
                  </label>
                  <div className="field-box" style={{ justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => {
                        onRefillLocalPacks?.();
                        notify('Refilled daily packs on your account');
                      }}
                    >
                      <RotateCcw size={14} />
                      <span>Refill My Daily Packs</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="panel-block">
                <h3>Pin a Special Note for a Specific Date</h3>
                <div className="field-grid-3">
                  <label className="field-box">
                    <span>Date</span>
                    <input
                      type="date"
                      value={schedDate}
                      onChange={(e) => setSchedDate(e.target.value)}
                      className="date-input"
                    />
                  </label>
                  <label className="field-box">
                    <span>Header Tag</span>
                    <input
                      type="text"
                      value={schedLabel}
                      onChange={(e) => setSchedLabel(e.target.value)}
                      placeholder="Happy Anniversary ♥"
                    />
                  </label>
                  <div className="field-box" style={{ justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={!schedDate || !schedText.trim()}
                      onClick={() => {
                        updateDraft((p) => ({
                          ...p,
                          scheduledNotes: [
                            {
                              id: generateRandomId('sched'),
                              date: schedDate,
                              label: schedLabel || 'Special Today',
                              text: schedText.trim(),
                            },
                            ...(p.scheduledNotes || []).filter(
                              (n) => n.date !== schedDate
                            ),
                          ],
                        }));
                        setSchedText('');
                        notify(`Scheduled note for ${schedDate}`);
                      }}
                    >
                      <Plus size={14} />
                      <span>Pin Date Note</span>
                    </button>
                  </div>
                </div>

                <label className="field-box" style={{ marginTop: 8 }}>
                  <span>Note Message</span>
                  <input
                    type="text"
                    value={schedText}
                    onChange={(e) => setSchedText(e.target.value)}
                    placeholder="Write a special note she'll unseal on that morning..."
                  />
                </label>

                {(draft.scheduledNotes || []).length > 0 && (
                  <div className="codes-list" style={{ marginTop: 12 }}>
                    {draft.scheduledNotes.map((sn) => (
                      <div key={sn.id || sn.date} className="code-item-row">
                        <div className="row-between" style={{ margin: 0 }}>
                          <strong>
                            {sn.date} · <span className="mono-tag">{sn.label}</span>
                          </strong>
                          <button
                            type="button"
                            className="btn-quiet btn-danger-subtle"
                            onClick={() =>
                              updateDraft((p) => ({
                                ...p,
                                scheduledNotes: p.scheduledNotes.filter(
                                  (x) => x.date !== sn.date
                                ),
                              }))
                            }
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                        <span style={{ fontSize: '0.8rem', color: '#d4d4d8' }}>
                          “{sn.text}”
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="panel-block">
                <h3>Daily Rotating Morning Notes ({draft.dailyNotes?.length || 0})</h3>
                <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                  <input
                    type="text"
                    value={newDailyNote}
                    onChange={(e) => setNewDailyNote(e.target.value)}
                    placeholder="Add a new daily morning note..."
                    className="redeem-input"
                    style={{ textTransform: 'none', fontFamily: 'inherit' }}
                  />
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={!newDailyNote.trim()}
                    onClick={() => {
                      updateDraft((p) => ({
                        ...p,
                        dailyNotes: [newDailyNote.trim(), ...(p.dailyNotes || [])],
                      }));
                      setNewDailyNote('');
                    }}
                  >
                    Add
                  </button>
                </div>

                <div className="notes-scroll-box">
                  {(draft.dailyNotes || []).map((note, idx) => (
                    <div key={idx} className="note-pool-item">
                      <input
                        type="text"
                        value={note}
                        onChange={(e) => {
                          const next = [...draft.dailyNotes];
                          next[idx] = e.target.value;
                          updateDraft((p) => ({ ...p, dailyNotes: next }));
                        }}
                      />
                      <button
                        type="button"
                        className="btn-quiet btn-danger-subtle"
                        onClick={() =>
                          updateDraft((p) => ({
                            ...p,
                            dailyNotes: p.dailyNotes.filter((_, i) => i !== idx),
                          }))
                        }
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="panel-block">
                <div className="row-between">
                  <div>
                    <h3>Secret Bonus-Pack Codes ({codes.length})</h3>
                    <p className="muted-copy" style={{ margin: 0 }}>
                      Send her any code below when she wants to open more than 2 packs today.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => {
                      const rand = Math.floor(100 + Math.random() * 900);
                      updateDraft((p) => ({
                        ...p,
                        redeemCodes: [
                          {
                            id: generateRandomId('code'),
                            code: `EXTRA${rand}`,
                            packs: 2,
                            note: 'Surprise bonus packs unlocked ♥',
                          },
                          ...(p.redeemCodes || []),
                        ],
                      }));
                    }}
                  >
                    <Plus size={14} />
                    <span>Add Code</span>
                  </button>
                </div>

                <div className="codes-list">
                  {codes.map((c, idx) => (
                    <div key={c.id || idx} className="code-item-row">
                      <div className="code-row-top">
                        <div className="code-word-box">
                          <Ticket size={14} />
                          <input
                            type="text"
                            value={c.code}
                            onChange={(e) => {
                              const next = [...codes];
                              next[idx] = {
                                ...c,
                                code: e.target.value
                                  .toUpperCase()
                                  .replace(/\s+/g, ''),
                              };
                              updateDraft((d) => ({ ...d, redeemCodes: next }));
                            }}
                            className="code-word-input"
                          />
                          <button
                            type="button"
                            className="btn-quiet"
                            onClick={() => {
                              navigator.clipboard?.writeText(c.code);
                              notify(`Copied ${c.code}`);
                            }}
                          >
                            <Copy size={13} />
                          </button>
                        </div>

                        <div className="code-packs-ctl">
                          <select
                            value={c.packs || 2}
                            onChange={(e) => {
                              const next = [...codes];
                              next[idx] = {
                                ...c,
                                packs: Number(e.target.value),
                              };
                              updateDraft((d) => ({ ...d, redeemCodes: next }));
                            }}
                          >
                            {[1, 2, 3, 4, 5, 8, 10, 15].map((n) => (
                              <option key={n} value={n}>
                                +{n} {n === 1 ? 'Pack' : 'Packs'}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            className="btn-quiet btn-danger-subtle"
                            onClick={() =>
                              updateDraft((d) => ({
                                ...d,
                                redeemCodes: d.redeemCodes.filter(
                                  (_, i) => i !== idx
                                ),
                              }))
                            }
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>

                      <input
                        type="text"
                        className="code-note-input"
                        value={c.note || ''}
                        onChange={(e) => {
                          const next = [...codes];
                          next[idx] = { ...c, note: e.target.value };
                          updateDraft((d) => ({ ...d, redeemCodes: next }));
                        }}
                        placeholder="Sweet message shown when redeemed..."
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* =================================================================
              TAB 4: AUTHORIZED ACCOUNTS & COLLECTOR ACTIVITY
             ================================================================= */}
          {activeTab === 'accounts' && (
            <div className="studio-narrow">
              <div className="panel-block">
                <h3>1. Shareable Link</h3>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="text"
                    readOnly
                    value={inviteUrl}
                    className="redeem-input"
                    style={{ textTransform: 'none', fontSize: '0.78rem' }}
                  />
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => {
                      navigator.clipboard?.writeText(inviteUrl);
                      notify('Copied link!');
                    }}
                  >
                    <Copy size={14} />
                    <span>Copy</span>
                  </button>
                </div>
              </div>

              <div className="panel-block">
                <h3>2. Authorized Google Accounts</h3>
                <form
                  onSubmit={handleAddAuthorizedAccount}
                  style={{ display: 'flex', gap: 8, marginBottom: 14 }}
                >
                  <input
                    type="email"
                    value={newAuthEmail}
                    onChange={(e) => setNewAuthEmail(e.target.value)}
                    placeholder="collector.email@gmail.com"
                    className="redeem-input"
                    style={{ textTransform: 'none', fontFamily: 'inherit' }}
                  />
                  <button
                    type="submit"
                    className="btn-primary"
                    disabled={authBusy || !newAuthEmail.trim()}
                  >
                    <UserPlus size={14} />
                    <span>{authBusy ? 'Authorizing...' : 'Authorize'}</span>
                  </button>
                </form>

                <div className="codes-list">
                  {(draft.authorizedEmails || []).map((em) => {
                    const owner = isOwnerEmail(em);
                    return (
                      <div key={em} className="code-item-row">
                        <div className="row-between" style={{ margin: 0 }}>
                          <div
                            style={{ display: 'flex', alignItems: 'center', gap: 8 }}
                          >
                            <UserCheck
                              size={15}
                              color={owner ? '#fde68a' : '#a7f3d0'}
                            />
                            <strong>{em}</strong>
                            <span className="mono-tag">
                              {owner ? 'OWNER (ADMIN)' : 'COLLECTOR'}
                            </span>
                          </div>
                          {!owner && (
                            <button
                              type="button"
                              className="btn-quiet btn-danger-subtle"
                              disabled={authBusy}
                              onClick={() => handleRevokeAccount(em)}
                            >
                              Revoke
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="panel-block">
                <div className="row-between">
                  <h3>3. Synced Collector Activity</h3>
                  <button
                    type="button"
                    className="btn-quiet"
                    onClick={refreshCollectorActivity}
                  >
                    <RefreshCw size={13} />
                    <span>Refresh</span>
                  </button>
                </div>

                {loadingActivities ? (
                  <p className="muted-copy">Loading synced account progress...</p>
                ) : (
                  collectorActivities.map(({ email, progress: uProg }) => {
                    if (!uProg) {
                      return (
                        <div key={email} className="code-item-row">
                          <strong>{email}</strong>
                          <span className="muted-copy" style={{ margin: 0 }}>
                            No packs opened yet.
                          </span>
                        </div>
                      );
                    }
                    const pulledIds = Object.keys(uProg.pullCounts || {}).filter(
                      (id) => uProg.pullCounts[id] > 0 && cards.some((c) => c.id === id)
                    );
                    const reactedEntries = Object.entries(
                      uProg.reactions || {}
                    ).filter(([id, em]) => em && cards.some((c) => c.id === id));

                    return (
                      <div key={email} className="code-item-row">
                        <div className="row-between" style={{ margin: 0 }}>
                          <strong>{email}</strong>
                          <span className="mono-tag">
                            {uProg.syncedAt
                              ? new Date(uProg.syncedAt).toLocaleString()
                              : 'Synced'}
                          </span>
                        </div>
                        <div className="activity-stats-row">
                          <span>
                            Collected: <b>{pulledIds.length}/{cards.length}</b>
                          </span>
                          <span>
                            Packs: <b>{uProg.packsOpened || 0}</b>
                          </span>
                          <span>
                            Streak: <b>Day {uProg.currentStreak || 1}</b>
                          </span>
                          <span>
                            Loved: <b>{(uProg.favorites || []).length}</b>
                          </span>
                        </div>
                        {reactedEntries.length > 0 && (
                          <div style={{ fontSize: '0.78rem', color: '#d4d4d8' }}>
                            Reactions:{' '}
                            {reactedEntries
                              .slice(0, 12)
                              .map(([id, em]) => {
                                const c = cards.find((x) => x.id === id);
                                return c ? `${em} #${c.number}` : null;
                              })
                              .filter(Boolean)
                              .join('  ')}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* =================================================================
              TAB 5: SECURITY & RESET
             ================================================================= */}
          {activeTab === 'security' && (
            <div className="studio-narrow">
              <div className="panel-block">
                <h3>1. Change Vault Passcode (Instant Argon2id DEK Re-Wrap)</h3>
                <form
                  onSubmit={handleChangeVaultPasscode}
                  style={{ display: 'flex', gap: 8 }}
                >
                  <input
                    type="password"
                    value={newPasscode}
                    onChange={(e) => setNewPasscode(e.target.value)}
                    placeholder="New shared passcode (6+ chars)..."
                    className="redeem-input"
                    style={{ textTransform: 'none', fontFamily: 'inherit' }}
                  />
                  <button
                    type="submit"
                    className="btn-primary"
                    disabled={isSavingManifest || newPasscode.trim().length < 6}
                  >
                    <KeyRound size={14} />
                    <span>Re-Wrap Key</span>
                  </button>
                </form>
              </div>

              <div className="panel-block">
                <h3>2. Import Local Backup (<code>backup/legacy-vault.enc.json</code>)</h3>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  <input
                    type="password"
                    value={legacyPw}
                    onChange={(e) => setLegacyPw(e.target.value)}
                    placeholder="Old backup passcode..."
                    className="redeem-input"
                    style={{
                      textTransform: 'none',
                      fontFamily: 'inherit',
                      maxWidth: 220,
                    }}
                  />
                  <input
                    ref={legacyFileRef}
                    type="file"
                    accept=".json,application/json"
                    hidden
                    onChange={handleImportLegacyVault}
                  />
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={Boolean(uploadProgress)}
                    onClick={() => legacyFileRef.current?.click()}
                  >
                    <FolderUp size={14} />
                    <span>Select legacy-vault.enc.json &amp; Migrate</span>
                  </button>
                </div>
              </div>

              <div className="panel-block">
                <h3>3. 100% Completion Golden Voucher</h3>
                <label className="vault-check" style={{ marginBottom: 10 }}>
                  <input
                    type="checkbox"
                    checked={Boolean(draft.completionReward?.enabled)}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        completionReward: {
                          ...(p.completionReward || {}),
                          enabled: e.target.checked,
                        },
                      }))
                    }
                  />
                  <span>Enable Golden Voucher at 100% binder completion</span>
                </label>

                <div className="field-grid-2">
                  <label className="field-box">
                    <span>Title</span>
                    <input
                      type="text"
                      value={draft.completionReward?.title || ''}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          completionReward: {
                            ...(p.completionReward || {}),
                            title: e.target.value,
                          },
                        }))
                      }
                    />
                  </label>
                  <label className="field-box">
                    <span>Sign-off</span>
                    <input
                      type="text"
                      value={draft.completionReward?.signoff || ''}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          completionReward: {
                            ...(p.completionReward || {}),
                            signoff: e.target.value,
                          },
                        }))
                      }
                    />
                  </label>
                </div>

                <label className="field-box" style={{ marginTop: 8 }}>
                  <span>Voucher Message</span>
                  <textarea
                    rows={3}
                    value={draft.completionReward?.message || ''}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        completionReward: {
                          ...(p.completionReward || {}),
                          message: e.target.value,
                        },
                      }))
                    }
                  />
                </label>
              </div>

              <div className="panel-block">
                <h3>4. Reset Tools</h3>
                <div className="reset-tools-grid">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      onResetLocalProgress();
                      notify('Reset your account progress');
                    }}
                  >
                    Reset My Account Progress
                  </button>

                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      updateDraft((prev) => ({
                        ...prev,
                        collectionId: `season-${Date.now().toString(36)}`,
                      }));
                      notify('New season queued — click Save Changes to Drive');
                    }}
                  >
                    Start Fresh Season for All Accounts
                  </button>

                  {!confirmClearDeck ? (
                    <button
                      type="button"
                      className="btn-secondary btn-danger-subtle"
                      onClick={() => setConfirmClearDeck(true)}
                    >
                      Delete All Cards ({cards.length})
                    </button>
                  ) : (
                    <div className="reset-inline-confirm">
                      <span>Delete all {cards.length} cards from Drive?</span>
                      <button
                        type="button"
                        className="reset-confirm-yes"
                        onClick={async () => {
                          const old = [...cards];
                          const nextVault = {
                            ...draft,
                            cards: [],
                            packs: packs.map((p) => ({ ...p, cardIds: [] })),
                          };
                          setDraft(nextVault);
                          setConfirmClearDeck(false);
                          Promise.all(
                            old.map((c) =>
                              c.driveFileId
                                ? deleteDrivePhotoFile(accessToken, c.driveFileId)
                                : null
                            )
                          ).catch(() => {});
                          await handleSaveToDrive(nextVault);
                        }}
                      >
                        Yes, Delete All
                      </button>
                      <button
                        type="button"
                        className="reset-confirm-no"
                        onClick={() => setConfirmClearDeck(false)}
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* =================================================================
            SLIDE-OVER CARD EDITOR: 1. PICK RARITY (4) -> 2. PICK BORDER (4)
           ================================================================= */}
        {editingCard && editingBorderCfg && (
          <div
            className="card-drawer-backdrop"
            onClick={(e) => {
              if (e.target === e.currentTarget) setEditingCardId(null);
            }}
          >
            <div className="card-drawer">
              <header className="card-drawer__head">
                <div>
                  <span className="mono-tag">CARD #{editingCard.number}</span>
                  <h3>
                    {RARITY_TIERS[editingBorderCfg.rarity]?.badge} ·{' '}
                    {editingBorderCfg.name}
                  </h3>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="btn-secondary btn-danger-subtle"
                    onClick={() => handleDeleteSingleCard(editingCard)}
                  >
                    <Trash2 size={14} />
                  </button>
                  <button
                    type="button"
                    className="modal-close-btn"
                    onClick={() => setEditingCardId(null)}
                  >
                    <X size={17} />
                  </button>
                </div>
              </header>

              <div className="card-drawer__body">
                {/* Live 3D Card Preview */}
                <div className="drawer-preview-box">
                  <HoloCard
                    card={editingCard}
                    resolvePhotoUrl={resolvePhotoUrl}
                    size="md"
                    maxTilt={15}
                    flipped={previewFlipped}
                    showBackNote={true}
                  />
                  <div className="drawer-preview-btns">
                    <input
                      ref={singleInputRef}
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        const [{ bytes, mimeType }, photoDate] = await Promise.all([
                          compressPhotoToBinary(file, 960, 0.83),
                          extractPhotoDate(file),
                        ]);
                        const photoId = generateRandomId('photo');
                        const uploaded = await uploadEncryptedPhotoToDrive({
                          accessToken,
                          photosFolderId: driveStructure.photosFolderId,
                          vaultId,
                          photoId,
                          plainBytes: bytes,
                          mimeType,
                          rawDekBytes,
                        });
                        if (editingCard.driveFileId) {
                          deleteDrivePhotoFile(
                            accessToken,
                            editingCard.driveFileId
                          ).catch(() => {});
                        }
                        updateSingleCard(editingCard.id, {
                          image: undefined,
                          photoId: uploaded.photoId,
                          driveFileId: uploaded.driveFileId,
                          mimeType: uploaded.mimeType,
                          caughtDate: photoDate,
                        });
                        notify('Uploaded replacement photo — click Save');
                      }}
                    />
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => singleInputRef.current?.click()}
                    >
                      <ImagePlus size={13} />
                      <span>Swap Photo</span>
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => setPreviewFlipped((f) => !f)}
                    >
                      <RotateCw size={13} />
                      <span>{previewFlipped ? 'Front' : 'Back'}</span>
                    </button>
                  </div>
                </div>

                {/* STEP 1: CHOOSE ONE OF THE 4 RARITIES */}
                <div className="drawer-group">
                  <span className="drawer-label">1. Rarity (4 Tiers)</span>
                  <div className="drawer-rarity-grid">
                    {RARITY_ORDER.map((rKey) => {
                      const rt = RARITY_TIERS[rKey];
                      const active = editingBorderCfg.rarity === rKey;
                      return (
                        <button
                          key={rKey}
                          type="button"
                          className={`rarity-tier-btn rtier--${rKey} ${
                            active ? 'is-active' : ''
                          }`}
                          onClick={() => setCardRarity(editingCard, rKey)}
                        >
                          <span className="rt-stars">{rt.stars}</span>
                          <span className="rt-name">{rt.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* STEP 2: CHOOSE ONE OF THE 4 BORDERS FOR THIS RARITY */}
                <div className="drawer-group">
                  <span className="drawer-label">
                    2. {RARITY_TIERS[editingBorderCfg.rarity]?.name} Border (4 Styles)
                  </span>
                  <div className="border-4-grid">
                    {(BORDERS_BY_RARITY[editingBorderCfg.rarity] || []).map((b) => {
                      const active = editingBorderCfg.id === b.id;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          className={`border-swatch-card ${active ? 'is-active' : ''}`}
                          onClick={() => setCardBorder(editingCard, b)}
                        >
                          <span
                            className="border-swatch-bar"
                            style={{ background: b.swatch }}
                          />
                          <div className="border-swatch-text">
                            <strong>{b.name}</strong>
                            <span>{b.tag}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Assigned Packs */}
                <div className="drawer-group">
                  <span className="drawer-label">Assigned Booster Packs</span>
                  <div className="pill-choice-row">
                    {packs.map((pk) => {
                      const included =
                        pk.allCardsPool ||
                        (pk.cardIds || []).includes(editingCard.id);
                      return (
                        <button
                          key={pk.id}
                          type="button"
                          className={`choice-chip ${included ? 'is-on' : ''}`}
                          onClick={() => {
                            if (pk.allCardsPool) {
                              notify(`${pk.name} includes all cards`);
                            } else {
                              toggleCardInPack(editingCard.id, pk.id);
                            }
                          }}
                        >
                          {included ? '✓ ' : '+ '}
                          {pk.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Optional Foil Shader Override & Photo Filter */}
                <div className="drawer-group">
                  <span className="drawer-label">Photo Filter</span>
                  <div className="pill-choice-row" style={{ marginBottom: 10 }}>
                    {Object.values(PHOTO_FILTERS).map((pf) => (
                      <button
                        key={pf.id}
                        type="button"
                        className={`choice-chip ${
                          (editingCard.photoFilter || 'none') === pf.id ? 'is-on' : ''
                        }`}
                        onClick={() =>
                          updateSingleCard(editingCard.id, { photoFilter: pf.id })
                        }
                      >
                        {pf.label}
                      </button>
                    ))}
                  </div>

                  <span className="drawer-label">Foil Glare Effect</span>
                  <div className="pill-choice-row">
                    {Object.values(FOIL_SHADERS).map((sh) => (
                      <button
                        key={sh.id}
                        type="button"
                        className={`choice-chip ${
                          (editingCard.shader || editingBorderCfg.shader) === sh.id
                            ? 'is-on'
                            : ''
                        }`}
                        onClick={() =>
                          updateSingleCard(editingCard.id, { shader: sh.id })
                        }
                      >
                        {sh.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Crop & Zoom */}
                <div className="drawer-group">
                  <span className="drawer-label">Crop &amp; Zoom</span>
                  <div className="field-grid-3">
                    <label className="field-box">
                      <span>X ({editingCard.focalX ?? 50}%)</span>
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={editingCard.focalX ?? 50}
                        onChange={(e) =>
                          updateSingleCard(editingCard.id, {
                            focalX: Number(e.target.value),
                          })
                        }
                      />
                    </label>
                    <label className="field-box">
                      <span>Y ({editingCard.focalY ?? 50}%)</span>
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={editingCard.focalY ?? 50}
                        onChange={(e) =>
                          updateSingleCard(editingCard.id, {
                            focalY: Number(e.target.value),
                          })
                        }
                      />
                    </label>
                    <label className="field-box">
                      <span>Zoom ({(editingCard.zoom || 1).toFixed(2)}×)</span>
                      <input
                        type="range"
                        min="1"
                        max="2.2"
                        step="0.05"
                        value={editingCard.zoom || 1}
                        onChange={(e) =>
                          updateSingleCard(editingCard.id, {
                            zoom: Number(e.target.value),
                          })
                        }
                      />
                    </label>
                  </div>
                </div>

                {/* Stats & Optional Notes */}
                <div className="drawer-group">
                  <div className="row-between" style={{ marginBottom: 6 }}>
                    <span className="drawer-label" style={{ margin: 0 }}>
                      Stats &amp; Date
                    </span>
                    <label className="vault-check" style={{ margin: 0 }}>
                      <input
                        type="checkbox"
                        checked={editingCard.showStats !== false}
                        onChange={(e) =>
                          updateSingleCard(editingCard.id, {
                            showStats: e.target.checked,
                          })
                        }
                      />
                      <span>Show HP &amp; Emblem</span>
                    </label>
                  </div>

                  <div className="field-grid-2">
                    <label className="field-box">
                      <span>Emblem</span>
                      <select
                        value={editingCard.type}
                        onChange={(e) =>
                          updateSingleCard(editingCard.id, {
                            type: e.target.value,
                          })
                        }
                      >
                        {Object.values(CARD_TYPES).map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="field-box">
                      <span>HP</span>
                      <input
                        type="text"
                        value={editingCard.hp || ''}
                        onChange={(e) =>
                          updateSingleCard(editingCard.id, { hp: e.target.value })
                        }
                      />
                    </label>
                  </div>

                  <div className="field-grid-2" style={{ marginTop: 8 }}>
                    <label className="field-box">
                      <span>Date</span>
                      <input
                        type="text"
                        value={editingCard.caughtDate || ''}
                        onChange={(e) =>
                          updateSingleCard(editingCard.id, {
                            caughtDate: e.target.value,
                          })
                        }
                      />
                    </label>
                    <label className="field-box">
                      <span>Optional Title</span>
                      <input
                        type="text"
                        value={editingCard.name || ''}
                        onChange={(e) =>
                          updateSingleCard(editingCard.id, {
                            name: e.target.value,
                          })
                        }
                        placeholder="Blank for clean look"
                      />
                    </label>
                  </div>
                </div>

                <div className="drawer-group">
                  <button
                    type="button"
                    className="btn-quiet"
                    style={{ width: '100%', justifyContent: 'space-between' }}
                    onClick={() => setShowCustomTextFields((s) => !s)}
                  >
                    <span>
                      {showCustomTextFields
                        ? '− Hide Custom Note / Special Badge'
                        : '+ Add Custom Note / Special Badge (Optional)'}
                    </span>
                  </button>

                  {showCustomTextFields && (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                        marginTop: 8,
                      }}
                    >
                      <label className="field-box">
                        <span>Top Ribbon Tag (e.g. ANNIVERSARY)</span>
                        <input
                          type="text"
                          value={editingCard.specialBadge || ''}
                          onChange={(e) =>
                            updateSingleCard(editingCard.id, {
                              specialBadge: e.target.value,
                            })
                          }
                        />
                      </label>
                      <label className="field-box">
                        <span>Front Caption</span>
                        <input
                          type="text"
                          value={editingCard.caption || ''}
                          onChange={(e) =>
                            updateSingleCard(editingCard.id, {
                              caption: e.target.value,
                            })
                          }
                        />
                      </label>
                      <label className="field-box">
                        <span>Back-of-Card Handwritten Note (180° flip)</span>
                        <textarea
                          rows={2}
                          value={editingCard.backNote || ''}
                          onChange={(e) =>
                            updateSingleCard(editingCard.id, {
                              backNote: e.target.value,
                            })
                          }
                        />
                      </label>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
