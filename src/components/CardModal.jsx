import React, { useState } from 'react';
import {
  Download,
  Heart,
  RotateCw,
  Smartphone,
  Star,
  X,
} from 'lucide-react';
import { HoloCard } from './HoloCard';
import { RARITY_TIERS, resolveCardBorderConfig } from '../data/aestheticPresets';
import { CARD_REACTIONS } from '../data/dailyRituals';
import { exportCardAsPng } from '../utils/exportCardPng';
import { gyroManager } from '../utils/gyroManager';
import { soundEngine } from '../utils/soundEngine';

export function CardModal({
  card,
  resolvePhotoUrl,
  pullCount = 1,
  isFavorite = false,
  isPinnedShowcase = false,
  reaction = '',
  onToggleFavorite,
  onToggleShowcase,
  onSetReaction,
  onClose,
}) {
  const [flipped, setFlipped] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [gyroActive, setGyroActive] = useState(gyroManager.enabled);

  if (!card) return null;

  const borderCfg = resolveCardBorderConfig(card);
  const rarityTier = RARITY_TIERS[borderCfg.rarity] || RARITY_TIERS.holo;
  const displayCaption = (card.caption || '').trim();

  const handleFlip = () => {
    soundEngine.playCardSlide();
    setFlipped((f) => !f);
  };

  const handleDownload = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await exportCardAsPng(card, resolvePhotoUrl);
    } finally {
      setExporting(false);
    }
  };

  const handleEnableGyro = async () => {
    const ok = await gyroManager.requestAndEnable();
    gyroManager.recalibrate();
    setGyroActive(ok);
  };

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="inspector-modal">
        <button
          type="button"
          className="modal-close-btn"
          onClick={onClose}
          aria-label="Close"
        >
          <X size={18} />
        </button>

        <div className="inspector-meta">
          <span style={{ color: rarityTier.accentColor, fontWeight: 700 }}>
            {rarityTier.stars} {rarityTier.name}
          </span>
          <span className="inspector-dot">·</span>
          <span>{borderCfg.name}</span>
          {pullCount > 0 && <span className="inspector-dot">·</span>}
          {pullCount > 0 && <span>×{pullCount}</span>}
        </div>

        <div className="inspector-card-wrap">
          <HoloCard
            card={card}
            resolvePhotoUrl={resolvePhotoUrl}
            size="lg"
            maxTilt={17}
            flipped={flipped}
            showBackNote={true}
            pullCount={pullCount}
            isFavorite={isFavorite}
            reaction={reaction}
          />
        </div>

        {displayCaption && !flipped && (
          <p className="inspector-flavor">“{displayCaption}”</p>
        )}

        {/* Quick Emoji Reaction Bar (syncs across devices & visible to him in Studio!) */}
        <div className="reaction-bar">
          {CARD_REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              className={`reaction-chip ${reaction === emoji ? 'is-selected' : ''}`}
              onClick={() => {
                soundEngine.haptic(8);
                onSetReaction?.(card.id, reaction === emoji ? '' : emoji);
              }}
            >
              {emoji}
            </button>
          ))}
        </div>

        <div className="inspector-toolbar">
          <button
            type="button"
            className={`btn-secondary ${isFavorite ? 'is-fav' : ''}`}
            onClick={() => {
              soundEngine.haptic(8);
              onToggleFavorite?.(card.id);
            }}
          >
            <Heart size={15} fill={isFavorite ? 'currentColor' : 'none'} />
            <span>{isFavorite ? 'Loved' : 'Love'}</span>
          </button>

          <button
            type="button"
            className={`btn-secondary ${isPinnedShowcase ? 'is-active' : ''}`}
            onClick={() => {
              soundEngine.haptic(8);
              onToggleShowcase?.(card.id);
            }}
          >
            <Star
              size={14}
              fill={isPinnedShowcase ? 'currentColor' : 'none'}
            />
            <span>{isPinnedShowcase ? 'On Stand' : 'Pin to Stand'}</span>
          </button>

          <button type="button" className="btn-secondary" onClick={handleFlip}>
            <RotateCw size={14} />
            <span>
              {flipped ? 'Front' : card.backNote ? 'Read Note' : 'Flip'}
            </span>
          </button>

          <button
            type="button"
            className="btn-secondary"
            onClick={handleDownload}
            disabled={exporting}
          >
            <Download size={14} />
            <span>{exporting ? 'Saving...' : 'PNG'}</span>
          </button>

          {gyroManager.supported && (
            <button
              type="button"
              className={`btn-secondary ${gyroActive ? 'is-active' : ''}`}
              onClick={handleEnableGyro}
            >
              <Smartphone size={14} />
              <span>{gyroActive ? 'Recenter' : 'Gyro'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
