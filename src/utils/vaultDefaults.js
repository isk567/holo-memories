// Frame Aesthetics, Metallic Finishes, Photo Grades, Starter Redeem Codes & Vault Normalizer
import {
  DEFAULT_COLLECTOR_EMAILS,
  PRIMARY_OWNER_EMAIL,
} from '../config/cloudConfig';
import { resolveCardBorderConfig } from '../data/aestheticPresets';
import { DEFAULT_DAILY_NOTES } from '../data/dailyRituals';

export const FRAME_STYLES = {
  borderless: { id: 'borderless', label: 'Full-Bleed Glass', short: 'Full-Bleed' },
  gallery: { id: 'gallery', label: 'Museum Matte', short: 'Gallery' },
  polaroid: { id: 'polaroid', label: 'Instant Polaroid', short: 'Polaroid' },
  classic: { id: 'classic', label: 'Vintage TCG Window', short: 'Vintage TCG' },
  ornate: { id: 'ornate', label: 'Ornate Filigree', short: 'Filigree' },
  chrome: { id: 'chrome', label: 'JDM Technical Chrome', short: 'Chrome' },
};

export const BORDER_FINISHES = {
  silver: { id: 'silver', label: 'Brushed Silver' },
  iridescent: { id: 'iridescent', label: 'Prismatic Pearl' },
  champagne: { id: 'champagne', label: 'Champagne Rose' },
  gold: { id: 'gold', label: '24K Liquid Gold' },
  obsidian: { id: 'obsidian', label: 'Obsidian Black' },
};

export const PHOTO_FILTERS = {
  none: { id: 'none', label: 'Natural', css: 'none' },
  warm: {
    id: 'warm',
    label: 'Golden Hour',
    css: 'contrast(1.03) saturate(1.08) sepia(0.11)',
  },
  film: {
    id: 'film',
    label: 'Analog Film',
    css: 'contrast(0.96) brightness(1.03) saturate(0.9) sepia(0.15)',
  },
  vivid: {
    id: 'vivid',
    label: 'Crisp Vivid',
    css: 'contrast(1.07) saturate(1.16)',
  },
  mono: {
    id: 'mono',
    label: 'Fine B&W',
    css: 'grayscale(1) contrast(1.12)',
  },
};

export const DEFAULT_REDEEM_CODES = [
  { id: 'code-1', code: 'GOODMORNING', packs: 2, note: 'Good morning ♥ Here are 2 extra booster packs to start your day.' },
  { id: 'code-2', code: 'LATEDRIVE', packs: 3, note: 'Late night drive bonus unlocked — +3 packs.' },
  { id: 'code-3', code: 'POPUPS', packs: 2, note: 'Miata pop-up headlight wink accepted — +2 bonus packs.' },
  { id: 'code-4', code: 'ROTARY143', packs: 3, note: '13B boost kicked in — +3 bonus packs unlocked.' },
  { id: 'code-5', code: 'SWEETTREAT', packs: 2, note: 'Sweet treat & drink tax paid — +2 packs.' },
  { id: 'code-6', code: 'CUTIE', packs: 2, note: 'Verified cutie — +2 extra packs unlocked.' },
  { id: 'code-7', code: 'MISSYOU', packs: 3, note: 'Missing you extra today ♥ Enjoy 3 bonus packs.' },
  { id: 'code-8', code: 'PASSENGER', packs: 2, note: 'Passenger Princess privileges — +2 packs.' },
  { id: 'code-9', code: 'HOODIE', packs: 2, note: 'You can keep the stolen hoodie AND these 2 packs.' },
  { id: 'code-10', code: 'DATENIGHT', packs: 4, note: 'Date night special edition — +4 bonus packs!' },
  { id: 'code-11', code: 'JACKPOT777', packs: 5, note: 'Lucky jackpot code! +5 bonus packs unlocked.' },
  { id: 'code-12', code: 'ILOVEYOU', packs: 5, note: 'I love you endlessly ♥ Enjoy 5 bonus packs.' },
];

export function createEmptyVaultManifest() {
  return normalizeVault({
    collectionId: `pocket-memories-${Date.now().toString(36)}`,
    collectionTitle: 'Pocket Memories',
    subtitle: 'First Edition Archive',
    coupleNames: 'Me & You ♥',
    cardsPerPack: 4,
    dailyPackLimit: 2,
    guaranteeGodPackFirst: true,
    authorizedEmails: [PRIMARY_OWNER_EMAIL, ...DEFAULT_COLLECTOR_EMAILS],
    revokedEmails: [],
    dailyNotes: [...DEFAULT_DAILY_NOTES],
    scheduledNotes: [],
    redeemCodes: DEFAULT_REDEEM_CODES.map((c) => ({ ...c })),
    completionReward: {
      enabled: true,
      title: 'Grand Collector Voucher',
      badge: '100% COLLECTION COMPLETE',
      message:
        'You collected every single memory in our binder! Screenshot this Golden Ticket anytime to redeem: One late-night drive, your favorite drink, and dinner anywhere you pick.',
      signoff: 'Forever yours ♥',
    },
    packs: [
      {
        id: 'pack-all',
        name: 'Our Memories',
        subtitle: 'First Edition Foil Pack',
        accentPrimary: '#f472b6',
        accentSecondary: '#38bdf8',
        badgeText: 'FIRST EDITION',
        emblemType: 'fairy',
        allCardsPool: true,
        cardIds: [],
      },
    ],
    cards: [],
  });
}

export function normalizeVault(rawVault) {
  if (!rawVault) return null;
  const v = { ...rawVault };

  if (typeof v.dailyPackLimit !== 'number') v.dailyPackLimit = 2;
  if (!Array.isArray(v.redeemCodes)) {
    v.redeemCodes = DEFAULT_REDEEM_CODES.map((c) => ({ ...c }));
  }

  const revoked = new Set(
    (Array.isArray(v.revokedEmails) ? v.revokedEmails : [])
      .map((e) => String(e || '').trim().toLowerCase())
      .filter(Boolean)
  );
  v.revokedEmails = Array.from(revoked);

  const emails = new Set(
    [
      PRIMARY_OWNER_EMAIL,
      ...DEFAULT_COLLECTOR_EMAILS.filter((e) => !revoked.has(e.toLowerCase())),
      ...(Array.isArray(v.authorizedEmails) ? v.authorizedEmails : []),
    ]
      .map((e) => String(e || '').trim().toLowerCase())
      .filter(Boolean)
  );
  v.authorizedEmails = Array.from(emails);

  if (!Array.isArray(v.dailyNotes) || v.dailyNotes.length === 0) {
    v.dailyNotes = [...DEFAULT_DAILY_NOTES];
  }
  if (!Array.isArray(v.scheduledNotes)) {
    v.scheduledNotes = [];
  }

  if (!Array.isArray(v.packs) || v.packs.length === 0) {
    v.packs = [
      {
        id: 'pack-all',
        name: v.collectionTitle || 'Our Memories',
        subtitle: 'First Edition Foil Pack',
        accentPrimary: '#f472b6',
        accentSecondary: '#38bdf8',
        badgeText: 'FIRST EDITION',
        emblemType: 'fairy',
        allCardsPool: true,
        cardIds: [],
      },
    ];
  } else {
    v.packs = v.packs.map((p) => ({
      ...p,
      cardIds: Array.isArray(p.cardIds) ? p.cardIds : [],
      allCardsPool:
        typeof p.allCardsPool === 'boolean'
          ? p.allCardsPool
          : !(Array.isArray(p.cardIds) && p.cardIds.length > 0),
    }));
  }

  v.cards = (v.cards || []).map((c, idx) => {
    const rarity = ['holo', 'ir', 'sir', 'gold'].includes(c.rarity)
      ? c.rarity
      : 'holo';
    const resolvedBorder = resolveCardBorderConfig({ ...c, rarity });

    return {
      ...c,
      rarity,
      borderStyle: resolvedBorder.id,
      shader: c.shader || resolvedBorder.shader,
      number: c.number || String(idx + 1).padStart(3, '0'),
      photoFilter: c.photoFilter || 'none',
      showStats: typeof c.showStats === 'boolean' ? c.showStats : true,
      caption: typeof c.caption === 'string' ? c.caption : '',
      specialBadge: typeof c.specialBadge === 'string' ? c.specialBadge : '',
      backNote:
        c.backNote === 'Write a secret love note for the back of this card!'
          ? ''
          : c.backNote || '',
    };
  });

  return v;
}
