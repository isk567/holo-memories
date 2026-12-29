import React from 'react';

export const CARD_TYPES = {
  rotary: {
    id: 'rotary',
    label: 'RX-7 Rotary',
    shortLabel: 'Rotary',
    accent: '#ff3b5c',
    accentSecondary: '#ff9a3c',
    surface: 'linear-gradient(145deg, #2a0c16 0%, #45141e 48%, #1a0910 100%)',
    frameBorder: '#ff6b81',
    glow: 'rgba(255, 59, 92, 0.5)',
    weaknessDefault: 'Speed Bumps ×2',
    resistanceDefault: 'Boring Cars -30',
  },
  miata: {
    id: 'miata',
    label: 'Miata Pop-Ups',
    shortLabel: 'Pop-Up',
    accent: '#ff5e8e',
    accentSecondary: '#ffd166',
    surface: 'linear-gradient(145deg, #2d1024 0%, #4a1936 50%, #1c0b18 100%)',
    frameBorder: '#ff85a8',
    glow: 'rgba(255, 94, 142, 0.5)',
    weaknessDefault: 'Potholes ×2',
    resistanceDefault: 'Bad Moods -30',
  },
  flying: {
    id: 'flying',
    label: 'Flying / Sky',
    shortLabel: 'Flying',
    accent: '#56ccf2',
    accentSecondary: '#a78bfa',
    surface: 'linear-gradient(145deg, #0d1f38 0%, #19375e 50%, #0d1629 100%)',
    frameBorder: '#7dd3fc',
    glow: 'rgba(86, 204, 242, 0.5)',
    weaknessDefault: 'Goodbyes ×2',
    resistanceDefault: 'Distance -30',
  },
  fairy: {
    id: 'fairy',
    label: 'Love / Fairy',
    shortLabel: 'Love',
    accent: '#ff6bb5',
    accentSecondary: '#f9a8d4',
    surface: 'linear-gradient(145deg, #2e1028 0%, #521b43 50%, #1d0a1a 100%)',
    frameBorder: '#f472b6',
    glow: 'rgba(255, 107, 181, 0.52)',
    weaknessDefault: 'Missing You ×2',
    resistanceDefault: 'Bad Vibes -30',
  },
  midnight: {
    id: 'midnight',
    label: 'Midnight Drive',
    shortLabel: 'Night',
    accent: '#a78bfa',
    accentSecondary: '#38bdf8',
    surface: 'linear-gradient(145deg, #120f2d 0%, #231c52 50%, #0b091c 100%)',
    frameBorder: '#c4b5fd',
    glow: 'rgba(167, 139, 250, 0.5)',
    weaknessDefault: 'Early Alarms ×2',
    resistanceDefault: 'Traffic -30',
  },
  cafe: {
    id: 'cafe',
    label: 'Sweet Treat',
    shortLabel: 'Treat',
    accent: '#fbbf24',
    accentSecondary: '#34d399',
    surface: 'linear-gradient(145deg, #291d0e 0%, #453016 50%, #1a1208 100%)',
    frameBorder: '#fcd34d',
    glow: 'rgba(251, 191, 36, 0.48)',
    weaknessDefault: 'Empty Cup ×2',
    resistanceDefault: 'Hangry -30',
  },
  fire: {
    id: 'fire',
    label: 'Chaos / Fire',
    shortLabel: 'Chaos',
    accent: '#fb7185',
    accentSecondary: '#fb923c',
    surface: 'linear-gradient(145deg, #2e110d 0%, #541e14 50%, #1c0a07 100%)',
    frameBorder: '#fdba74',
    glow: 'rgba(251, 146, 60, 0.5)',
    weaknessDefault: 'Iced Coffee ×2',
    resistanceDefault: 'Boredom -30',
  },
  electric: {
    id: 'electric',
    label: 'Core Spark',
    shortLabel: 'Spark',
    accent: '#facc15',
    accentSecondary: '#f472b6',
    surface: 'linear-gradient(145deg, #2b240b 0%, #4a3d12 50%, #1a1506 100%)',
    frameBorder: '#fde047',
    glow: 'rgba(250, 204, 21, 0.5)',
    weaknessDefault: 'Low Battery ×2',
    resistanceDefault: 'Dull Days -30',
  },
};

export const RARITIES = {
  holo: {
    id: 'holo',
    label: 'Common',
    code: 'C',
    stars: '★',
    weight: 46,
    badgeColor: '#a1a1aa',
  },
  ir: {
    id: 'ir',
    label: 'Rare',
    code: 'R',
    stars: '★★',
    goldStar: true,
    weight: 31,
    badgeColor: '#7dd3fc',
  },
  sir: {
    id: 'sir',
    label: 'Special Art',
    code: 'SAR',
    stars: '★★★',
    goldStar: true,
    weight: 16,
    badgeColor: '#f0abfc',
  },
  gold: {
    id: 'gold',
    label: 'Mythic',
    code: 'MYTHIC',
    stars: '♛',
    goldStar: true,
    weight: 7,
    badgeColor: '#fde047',
  },
};

export const FOIL_SHADERS = {
  sunpillar: {
    id: 'sunpillar',
    label: 'Rainbow Prism (IR)',
  },
  etched: {
    id: 'etched',
    label: 'Etched SAR Texture',
  },
  cosmos: {
    id: 'cosmos',
    label: 'Cosmos Starfield',
  },
  hearts: {
    id: 'hearts',
    label: 'Rose Aurora & Hearts',
  },
  gold: {
    id: 'gold',
    label: '24K Gold Dust',
  },
  clean: {
    id: 'clean',
    label: 'Pure Glass Glare',
  },
};

export const CARD_LAYOUTS = {
  fullart: {
    id: 'fullart',
    label: 'Full-Art Illustration Rare',
    description: 'Edge-to-edge photo with floating glass stats & holo rim',
  },
  classic: {
    id: 'classic',
    label: 'Classic Framed Holo',
    description: 'Beveled metallic art window & rich TCG textured frame',
  },
};

export const TRAINER_ITEMS = {
  rotary_badge: { id: 'rotary_badge', label: '13B Twin-Turbo', icon: 'rotary' },
  popups_badge: { id: 'popups_badge', label: 'NA Pop-Up Wink', icon: 'miata' },
  boarding_pass: { id: 'boarding_pass', label: 'First Class Ticket', icon: 'flying' },
  passenger_crown: { id: 'passenger_crown', label: 'Passenger Princess', icon: 'crown' },
  iced_matcha: { id: 'iced_matcha', label: 'Sweet Treat Tax', icon: 'cafe' },
  stolen_hoodie: { id: 'stolen_hoodie', label: 'His Favorite Hoodie', icon: 'heart' },
  late_aux: { id: 'late_aux', label: 'Midnight Aux Cord', icon: 'midnight' },
  promise_ring: { id: 'promise_ring', label: 'Soulmate Charm', icon: 'sparkle' },
};

/**
 * Custom precision vector icons for RX-7 Wankel Rotary, NA Miata Pop-Ups, Flying Jet, Fairy Heart, etc.
 */
export function TypeIcon({ type = 'fairy', size = 18, className = '' }) {
  const cfg = CARD_TYPES[type] || CARD_TYPES.fairy;

  return (
    <span
      className={`type-orb type-orb--${cfg.id} ${className}`}
      style={{
        width: size,
        height: size,
        '--orb-primary': cfg.accent,
        '--orb-secondary': cfg.accentSecondary,
      }}
      title={cfg.label}
    >
      {type === 'rotary' && (
        // Authentic Wankel Rotary Engine Triangle Rotor + Internal Gear
        <svg viewBox="0 0 24 24" width={size * 0.72} height={size * 0.72} fill="none">
          <path
            d="M12 2.4C16.6 5.1 19.7 9.8 20.6 15.8C16.1 19.5 7.9 19.5 3.4 15.8C4.3 9.8 7.4 5.1 12 2.4Z"
            fill="rgba(255,255,255,0.22)"
            stroke="#fff"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="12.3" r="3.2" stroke="#fff" strokeWidth="1.7" fill="rgba(0,0,0,0.25)" />
          <circle cx="12" cy="12.3" r="1.15" fill="#fff" />
        </svg>
      )}

      {type === 'miata' && (
        // Cute NA Miata Pop-Up Headlights Front Silhouette + Smile
        <svg viewBox="0 0 24 24" width={size * 0.78} height={size * 0.78} fill="none">
          <rect x="3.2" y="5.2" width="5.4" height="4.4" rx="1.2" stroke="#fff" strokeWidth="1.6" fill="rgba(255,255,255,0.25)" />
          <circle cx="5.9" cy="7.4" r="1.25" fill="#fff" />
          <rect x="15.4" y="5.2" width="5.4" height="4.4" rx="1.2" stroke="#fff" strokeWidth="1.6" fill="rgba(255,255,255,0.25)" />
          <circle cx="18.1" cy="7.4" r="1.25" fill="#fff" />
          <path
            d="M2.5 13.2C4.2 10.6 7.4 9.8 12 9.8C16.6 9.8 19.8 10.6 21.5 13.2L20.8 17.2C20.5 18.2 19.6 18.8 18.5 18.8H5.5C4.4 18.8 3.5 18.2 3.2 17.2L2.5 13.2Z"
            stroke="#fff"
            strokeWidth="1.65"
            fill="rgba(255,255,255,0.16)"
          />
          <path
            d="M8.2 15.1C9.4 16.7 14.6 16.7 15.8 15.1"
            stroke="#fff"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </svg>
      )}

      {type === 'flying' && (
        // Sleek Swept-Wing Jet Plane Icon
        <svg viewBox="0 0 24 24" width={size * 0.72} height={size * 0.72} fill="none">
          <path
            d="M21 3.5L14.5 10M21 3.5L15.4 20.5L12.1 13.2L4.8 9.9L21 3.5Z"
            stroke="#fff"
            strokeWidth="1.85"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="rgba(255,255,255,0.2)"
          />
        </svg>
      )}

      {type === 'fairy' && (
        // Crystalline Heart
        <svg viewBox="0 0 24 24" width={size * 0.7} height={size * 0.7} fill="none">
          <path
            d="M12 20.4C12 20.4 4 15.1 4 9.1C4 6.4 6.1 4.4 8.6 4.4C10.2 4.4 11.4 5.2 12 6.4C12.6 5.2 13.8 4.4 15.4 4.4C17.9 4.4 20 6.4 20 9.1C20 15.1 12 20.4 12 20.4Z"
            fill="#fff"
          />
        </svg>
      )}

      {type === 'midnight' && (
        // Crescent Moon + Star
        <svg viewBox="0 0 24 24" width={size * 0.72} height={size * 0.72} fill="none">
          <path
            d="M18.5 14.8A7.5 7.5 0 0 1 9.2 5.5A7.5 7.5 0 1 0 18.5 14.8Z"
            fill="#fff"
          />
          <path d="M17.5 4.5L18.2 6.3L20 7L18.2 7.7L17.5 9.5L16.8 7.7L15 7L16.8 6.3Z" fill="#fff" />
        </svg>
      )}

      {type === 'cafe' && (
        // Cute Boba / Iced Coffee Cup with Straw
        <svg viewBox="0 0 24 24" width={size * 0.74} height={size * 0.74} fill="none">
          <path d="M13.5 3L11.8 8.5" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" />
          <path d="M6.2 8.5H17.8L16.3 19.2C16.2 20 15.5 20.5 14.7 20.5H9.3C8.5 20.5 7.8 20 7.7 19.2L6.2 8.5Z" stroke="#fff" strokeWidth="1.75" fill="rgba(255,255,255,0.2)" />
          <path d="M5 8.5H19" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" />
          <circle cx="10" cy="17.3" r="1" fill="#fff" />
          <circle cx="12.5" cy="17.8" r="1" fill="#fff" />
          <circle cx="14.3" cy="16.9" r="1" fill="#fff" />
        </svg>
      )}

      {type === 'fire' && (
        <svg viewBox="0 0 24 24" width={size * 0.72} height={size * 0.72} fill="none">
          <path
            d="M12.5 3.2C13.3 6.8 11 8.8 11 8.8C11 8.8 14.2 8.1 15.6 10.9C16.8 13.3 15.3 16.5 12 16.5C9.4 16.5 8.2 14.3 8.8 12.2C6.8 13.7 6.3 16.8 8.2 18.9C10.4 21.3 15.2 21.1 17.6 18.1C20.2 14.9 18.9 8.7 12.5 3.2Z"
            fill="#fff"
          />
        </svg>
      )}

      {type === 'electric' && (
        <svg viewBox="0 0 24 24" width={size * 0.72} height={size * 0.72} fill="none">
          <path
            d="M13.5 3L6.2 13.2H12L10.5 21L17.8 10.8H12L13.5 3Z"
            fill="#fff"
            stroke="#fff"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </span>
  );
}
