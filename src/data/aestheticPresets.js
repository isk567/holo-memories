// ============================================================================
// 4 CLEAR RARITIES × 4 ESCALATING BORDERS PER RARITY (16 BORDERS TOTAL)
// Visual attractiveness, metallic depth, corner ornamentation & foil intensity
// escalate unmistakably with each rarity tier.
// ============================================================================

export const RARITY_ORDER = ['holo', 'ir', 'sir', 'gold'];

export const RARITY_TIERS = {
  holo: {
    id: 'holo',
    name: 'Common',
    stars: '★',
    badge: '★ Common',
    weight: 46,
    hps: ['100', '110', '120', '130', '140', '150'],
    accentColor: '#a1a1aa',
    description: 'Clean, understated matte & satin frames for everyday moments.',
  },
  ir: {
    id: 'ir',
    name: 'Rare',
    stars: '★★',
    badge: '★★ Rare',
    weight: 31,
    hps: ['210', '230', '250', '280', '300', '320'],
    accentColor: '#7dd3fc',
    description: 'Polished metallic bevels with soft holographic light refraction.',
  },
  sir: {
    id: 'sir',
    name: 'Special Art',
    stars: '★★★',
    badge: '★★★ Special Art',
    weight: 16,
    hps: ['480', '540', '600', '680', '750'],
    accentColor: '#f0abfc',
    description: 'Luminous multi-tone iridescent borders, corner filigree & etched SAR foil.',
  },
  gold: {
    id: 'gold',
    name: 'Mythic',
    stars: '♛',
    badge: '♛ Mythic',
    weight: 7,
    hps: ['999', '1430'],
    accentColor: '#fde047',
    description: 'Animated 24K liquid gold & crown filigree borders with radiant aura.',
  },
};

// 4 Distinct Borders per Rarity — escalating in luxury from Common (★) -> Mythic (♛)
export const BORDERS_BY_RARITY = {
  // ---------------- TIER 1: COMMON (★) — Minimal, Matte & Clean ----------------
  holo: [
    {
      id: 'c_slate',
      rarity: 'holo',
      name: 'Matte Slate',
      tag: 'Clean dark rim',
      swatch: 'linear-gradient(135deg, #27272a, #52525b, #18181b)',
      frameMode: 'full',
      paperBg: '#0f0f12',
      lightInk: false,
      shader: 'clean',
      ornament: 'none',
    },
    {
      id: 'c_polaroid',
      rarity: 'holo',
      name: 'Warm Polaroid',
      tag: 'Ivory instant film',
      swatch: 'linear-gradient(135deg, #e7e5e4, #fafaf9, #d6d3d1)',
      frameMode: 'polaroid',
      paperBg: '#f5f3ed',
      lightInk: true,
      shader: 'clean',
      ornament: 'none',
    },
    {
      id: 'c_silver',
      rarity: 'holo',
      name: 'Satin Silver',
      tag: 'Thin brushed rim',
      swatch: 'linear-gradient(135deg, #71717a, #e4e4e7, #71717a)',
      frameMode: 'full',
      paperBg: '#111115',
      lightInk: false,
      shader: 'clean',
      ornament: 'hairline',
    },
    {
      id: 'c_blush',
      rarity: 'holo',
      name: 'Soft Blush Mat',
      tag: 'Pastel gallery mat',
      swatch: 'linear-gradient(135deg, #fbcfe8, #fdf2f8, #e5e5e5)',
      frameMode: 'gallery',
      paperBg: '#fdf2f6',
      lightInk: true,
      shader: 'clean',
      ornament: 'none',
    },
  ],

  // ---------------- TIER 2: RARE (★★) — Polished Metallic & Soft Holo ----------------
  ir: [
    {
      id: 'r_champagne',
      rarity: 'ir',
      name: 'Champagne Rose',
      tag: 'Warm metallic holo',
      swatch: 'linear-gradient(135deg, #f5ebe0, #fda4af, #fef3c7)',
      frameMode: 'full',
      paperBg: '#121016',
      lightInk: false,
      shader: 'sunpillar',
      ornament: 'hairline',
    },
    {
      id: 'r_rose_film',
      rarity: 'ir',
      name: 'Rosewater Holo Film',
      tag: 'Blush film + hearts',
      swatch: 'linear-gradient(135deg, #f9a8d4, #fff1f2, #fde68a)',
      frameMode: 'polaroid',
      paperBg: '#fff1f5',
      lightInk: true,
      shader: 'hearts',
      ornament: 'none',
    },
    {
      id: 'r_chrome',
      rarity: 'ir',
      name: 'Mirror Chrome',
      tag: 'Polished silver prism',
      swatch: 'linear-gradient(135deg, #94a3b8, #ffffff, #38bdf8, #e2e8f0)',
      frameMode: 'full',
      paperBg: '#0d1117',
      lightInk: false,
      shader: 'sunpillar',
      ornament: 'brackets',
    },
    {
      id: 'r_sapphire',
      rarity: 'ir',
      name: 'Starlight Sapphire',
      tag: 'Midnight cosmos sheen',
      swatch: 'linear-gradient(135deg, #312e81, #7dd3fc, #c084fc)',
      frameMode: 'gallery',
      paperBg: '#0e1324',
      lightInk: false,
      shader: 'cosmos',
      ornament: 'hairline',
    },
  ],

  // ---------------- TIER 3: SPECIAL ART (★★★) — Iridescent Opal, Etched & Filigree ----------------
  sir: [
    {
      id: 's_opal',
      rarity: 'sir',
      name: 'Prismatic Opal',
      tag: 'Rainbow pearl + SAR etch',
      swatch: 'linear-gradient(135deg, #f472b6, #7dd3fc, #fde047, #c084fc)',
      frameMode: 'full',
      paperBg: '#100d18',
      lightInk: false,
      shader: 'etched',
      ornament: 'double_prism',
    },
    {
      id: 's_velvet_filigree',
      rarity: 'sir',
      name: 'Velvet Rose Filigree',
      tag: 'Rose-gold corner lace',
      swatch: 'linear-gradient(135deg, #be185d, #fbcfe8, #fbbf24, #fda4af)',
      frameMode: 'full',
      paperBg: '#1f101c',
      lightInk: false,
      shader: 'hearts',
      ornament: 'filigree_rose',
    },
    {
      id: 's_celestial',
      rarity: 'sir',
      name: 'Celestial Aurora',
      tag: 'Nebula foil + star corners',
      swatch: 'linear-gradient(135deg, #38bdf8, #a855f7, #34d399, #f472b6)',
      frameMode: 'full',
      paperBg: '#0c1021',
      lightInk: false,
      shader: 'cosmos',
      ornament: 'star_corners',
    },
    {
      id: 's_diamond',
      rarity: 'sir',
      name: 'Diamond Platinum',
      tag: 'Faceted crystal frame',
      swatch: 'linear-gradient(135deg, #ffffff, #bae6fd, #f5d0fe, #ffffff)',
      frameMode: 'gallery',
      paperBg: '#13111c',
      lightInk: false,
      shader: 'etched',
      ornament: 'diamond_frame',
    },
  ],

  // ---------------- TIER 4: MYTHIC (♛) — Animated 24K Liquid Gold & Crown Jewels ----------------
  gold: [
    {
      id: 'm_royal_gold',
      rarity: 'gold',
      name: '24K Royal Crown',
      tag: 'Molten gold + crown crests',
      swatch: 'linear-gradient(135deg, #fef08a, #d97706, #fffbeb, #b45309)',
      frameMode: 'full',
      paperBg: '#171108',
      lightInk: false,
      shader: 'gold',
      ornament: 'crown_gold',
    },
    {
      id: 'm_rose_tiara',
      rarity: 'gold',
      name: 'Imperial Rose-Gold',
      tag: 'Rose-gold tiara filigree',
      swatch: 'linear-gradient(135deg, #ffe4e6, #f43f5e, #fde68a, #fb7185)',
      frameMode: 'full',
      paperBg: '#1c0f16',
      lightInk: false,
      shader: 'hearts',
      ornament: 'crown_rose',
    },
    {
      id: 'm_astral_prism',
      rarity: 'gold',
      name: 'Astral Rainbow Gold',
      tag: '24K gold + full rainbow SAR',
      swatch: 'linear-gradient(135deg, #fde047, #f472b6, #38bdf8, #fde047)',
      frameMode: 'full',
      paperBg: '#120e1a',
      lightInk: false,
      shader: 'etched',
      ornament: 'crown_gold',
    },
    {
      id: 'm_black_gold',
      rarity: 'gold',
      name: 'Obsidian & 24K Grail',
      tag: 'Jet black + solid gold inlay',
      swatch: 'linear-gradient(135deg, #09090b, #fbbf24, #18181b, #fde047)',
      frameMode: 'full',
      paperBg: '#09090b',
      lightInk: false,
      shader: 'gold',
      ornament: 'crown_obsidian',
    },
  ],
};

export const ALL_BORDERS_MAP = Object.fromEntries(
  Object.values(BORDERS_BY_RARITY)
    .flat()
    .map((b) => [b.id, b])
);

const ALL_TYPES = [
  'fairy',
  'rotary',
  'miata',
  'flying',
  'midnight',
  'cafe',
  'electric',
  'fire',
];

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function rollWeightedRarity() {
  const r = Math.random() * 100;
  if (r < 46) return 'holo';
  if (r < 77) return 'ir';
  if (r < 93) return 'sir';
  return 'gold';
}

/**
 * Deals cards for a chosen rarity ('auto' or 'holo' | 'ir' | 'sir' | 'gold')
 * and chosen border ('auto' cycles evenly across all 4 borders of that rarity, or a specific borderId).
 */
export function createRarityBorderDealer(
  rarityChoice = 'auto',
  borderChoice = 'auto'
) {
  const queues = {
    holo: shuffle(BORDERS_BY_RARITY.holo),
    ir: shuffle(BORDERS_BY_RARITY.ir),
    sir: shuffle(BORDERS_BY_RARITY.sir),
    gold: shuffle(BORDERS_BY_RARITY.gold),
  };

  function nextBorderForRarity(rarityKey) {
    if (
      borderChoice !== 'auto' &&
      ALL_BORDERS_MAP[borderChoice] &&
      ALL_BORDERS_MAP[borderChoice].rarity === rarityKey
    ) {
      return ALL_BORDERS_MAP[borderChoice];
    }
    if (!queues[rarityKey] || queues[rarityKey].length === 0) {
      queues[rarityKey] = shuffle(BORDERS_BY_RARITY[rarityKey]);
    }
    return queues[rarityKey].pop();
  }

  return {
    next(caughtDate = null, keepTitle = '') {
      const rarity =
        rarityChoice === 'auto' || !RARITY_TIERS[rarityChoice]
          ? rollWeightedRarity()
          : rarityChoice;

      const border = nextBorderForRarity(rarity);
      const tier = RARITY_TIERS[rarity];
      const hp = tier.hps[Math.floor(Math.random() * tier.hps.length)];
      const type = ALL_TYPES[Math.floor(Math.random() * ALL_TYPES.length)];

      return {
        name: keepTitle || '',
        rarity,
        borderStyle: border.id,
        shader: border.shader,
        hp,
        type,
        caughtDate:
          caughtDate ||
          new Date().toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          }),
      };
    },
  };
}

/**
 * Ensures any card (including migrated or older cards) maps cleanly to a valid Rarity + 1 of its 4 Borders.
 */
export function resolveCardBorderConfig(card) {
  const rarity = RARITY_TIERS[card?.rarity] ? card.rarity : 'holo';
  const validBorders = BORDERS_BY_RARITY[rarity];

  if (card?.borderStyle && ALL_BORDERS_MAP[card.borderStyle]?.rarity === rarity) {
    return ALL_BORDERS_MAP[card.borderStyle];
  }

  // Deterministic fallback mapping for older cards based on card id / number
  const seedStr = String(card?.id || card?.number || '0');
  let h = 0;
  for (let i = 0; i < seedStr.length; i++) {
    h = (h * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  return validBorders[h % validBorders.length];
}
