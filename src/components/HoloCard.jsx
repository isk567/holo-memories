import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CARD_TYPES,
  RARITIES,
  TypeIcon,
} from '../data/cardTypes';
import { resolveCardBorderConfig } from '../data/aestheticPresets';
import { PHOTO_FILTERS } from '../utils/vaultDefaults';
import { photoCache } from '../services/photoCache';
import { gyroManager } from '../utils/gyroManager';
import '../styles/holoCard.css';

function cleanDate(raw) {
  if (!raw) return '';
  return String(raw).replace(/^Caught:\s*/i, '').trim();
}

function FrameOrnament({ ornament }) {
  if (!ornament || ornament === 'none') return null;

  if (ornament === 'hairline') {
    return <div className="orn-hairline" aria-hidden="true" />;
  }

  if (ornament === 'brackets') {
    return (
      <div className="orn-brackets" aria-hidden="true">
        <span className="ob-tl" />
        <span className="ob-tr" />
        <span className="ob-bl" />
        <span className="ob-br" />
      </div>
    );
  }

  if (ornament === 'double_prism' || ornament === 'diamond_frame') {
    return (
      <div
        className={`orn-double ${
          ornament === 'diamond_frame' ? 'is-diamond' : ''
        }`}
        aria-hidden="true"
      >
        <span className="od-gem od-tl" />
        <span className="od-gem od-tr" />
        <span className="od-gem od-bl" />
        <span className="od-gem od-br" />
      </div>
    );
  }

  if (ornament === 'filigree_rose' || ornament === 'star_corners') {
    const isStar = ornament === 'star_corners';
    return (
      <div
        className={`orn-filigree ${isStar ? 'is-celestial' : 'is-rose'}`}
        aria-hidden="true"
      >
        {['tl', 'tr', 'bl', 'br'].map((pos) => (
          <svg
            key={pos}
            className={`filigree-svg fs-${pos}`}
            viewBox="0 0 32 32"
            fill="none"
          >
            <path
              d="M2 26V8C2 4.686 4.686 2 8 2H26"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            {isStar ? (
              <path
                d="M9 5L10.2 7.8L13 9L10.2 10.2L9 13L7.8 10.2L5 9L7.8 7.8Z"
                fill="currentColor"
              />
            ) : (
              <path
                d="M6 12C6 8.686 8.686 6 12 6M6 18C6 11.373 11.373 6 18 6"
                stroke="currentColor"
                strokeWidth="1.1"
                strokeLinecap="round"
                opacity="0.75"
              />
            )}
          </svg>
        ))}
      </div>
    );
  }

  // Tier 4 Mythic Royal Crown Crests (crown_gold | crown_rose | crown_obsidian)
  return (
    <div className={`orn-mythic orn-${ornament}`} aria-hidden="true">
      <div className="mythic-inner-track" />
      {['tl', 'tr', 'bl', 'br'].map((pos) => (
        <svg
          key={pos}
          className={`mythic-corner mc-${pos}`}
          viewBox="0 0 36 36"
          fill="none"
        >
          <path
            d="M2 30V7C2 4.239 4.239 2 7 2H30"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M6 22V10C6 7.791 7.791 6 10 6H22"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
            opacity="0.85"
          />
          <path d="M10 10L13 7L16 10L13 13Z" fill="currentColor" />
        </svg>
      ))}
      <div className="mythic-top-crown">♛</div>
    </div>
  );
}

export function HoloCard({
  card,
  resolvePhotoUrl = null,
  flipped = false,
  showBackNote = false,
  interactive = true,
  size = 'md',
  maxTilt = 14,
  isNew = false,
  pullCount = 0,
  isFavorite = false,
  reaction = '',
  onClick,
  className = '',
}) {
  const wrapRef = useRef(null);
  const startLoopRef = useRef(null);
  const stateRef = useRef({
    targetX: 50,
    targetY: 50,
    currX: 50,
    currY: 50,
    targetHyp: 0,
    currHyp: 0,
    pointerActive: false,
    rafId: null,
  });

  const [resolvedSrc, setResolvedSrc] = useState(() => {
    if (card?.image) return card.image;
    if (card?.photoId) return photoCache.getRamUrl(card.photoId) || '';
    return '';
  });

  useEffect(() => {
    let cancelled = false;
    if (card?.image) {
      setResolvedSrc(card.image);
      return undefined;
    }
    if (card?.photoId) {
      const cached = photoCache.getRamUrl(card.photoId);
      if (cached) {
        setResolvedSrc(cached);
        return undefined;
      }
      if (card.driveFileId && resolvePhotoUrl) {
        resolvePhotoUrl(card)
          .then((url) => {
            if (!cancelled && url) setResolvedSrc(url);
          })
          .catch(() => {});
      }
    } else {
      setResolvedSrc('');
    }
    return () => {
      cancelled = true;
    };
  }, [card, resolvePhotoUrl]);

  const borderCfg = resolveCardBorderConfig(card);
  const rarityKey = borderCfg.rarity;
  const rarityCfg = RARITIES[rarityKey] || RARITIES.holo;
  const typeCfg = CARD_TYPES[card?.type] || CARD_TYPES.fairy;
  const shader = card?.shader || borderCfg.shader || 'clean';
  const frameMode = borderCfg.frameMode; // 'full' | 'polaroid' | 'gallery'
  const filterCss = PHOTO_FILTERS[card?.photoFilter]?.css || 'none';
  const showStats = card?.showStats !== false;

  useEffect(() => {
    if (!interactive) return undefined;
    const el = wrapRef.current;
    if (!el) return undefined;

    const st = stateRef.current;

    const step = () => {
      const ease = st.pointerActive ? 0.22 : 0.1;
      st.currX += (st.targetX - st.currX) * ease;
      st.currY += (st.targetY - st.currY) * ease;
      st.currHyp += (st.targetHyp - st.currHyp) * ease;

      const dx = (st.currX - 50) / 50;
      const dy = (st.currY - 50) / 50;
      const rx = (dy * -maxTilt).toFixed(2);
      const ry = (dx * maxTilt).toFixed(2);
      const angle = (Math.atan2(dy, dx) * (180 / Math.PI) + 108).toFixed(1);

      el.style.setProperty('--px', `${st.currX.toFixed(2)}%`);
      el.style.setProperty('--py', `${st.currY.toFixed(2)}%`);
      el.style.setProperty('--bg-x', `${(50 + dx * 34).toFixed(2)}%`);
      el.style.setProperty('--bg-y', `${(50 + dy * 34).toFixed(2)}%`);
      el.style.setProperty('--rx', `${rx}deg`);
      el.style.setProperty('--ry', `${ry}deg`);
      el.style.setProperty('--hyp', st.currHyp.toFixed(3));
      el.style.setProperty('--angle', `${angle}deg`);

      const settled =
        !st.pointerActive &&
        Math.abs(st.targetX - st.currX) < 0.06 &&
        Math.abs(st.targetY - st.currY) < 0.06 &&
        Math.abs(st.targetHyp - st.currHyp) < 0.004;

      if (!settled) {
        st.rafId = requestAnimationFrame(step);
      } else {
        st.rafId = null;
        el.classList.remove('is-tilting');
      }
    };

    const ensureLoop = () => {
      if (!st.rafId) {
        el.classList.add('is-tilting');
        st.rafId = requestAnimationFrame(step);
      }
    };

    startLoopRef.current = ensureLoop;

    let unsubscribeGyro = null;
    if (size !== 'sm') {
      unsubscribeGyro = gyroManager.subscribe(({ nx, ny }) => {
        if (st.pointerActive) return;
        st.targetX = 50 + nx * 42;
        st.targetY = 50 + ny * 42;
        st.targetHyp = Math.min(1, Math.hypot(nx, ny));
        ensureLoop();
      });
    }

    return () => {
      if (unsubscribeGyro) unsubscribeGyro();
      if (st.rafId) {
        cancelAnimationFrame(st.rafId);
        st.rafId = null;
      }
      startLoopRef.current = null;
    };
  }, [interactive, maxTilt, size]);

  const updatePointer = useCallback(
    (clientX, clientY) => {
      if (!interactive || !wrapRef.current) return;
      const rect = wrapRef.current.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const x = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
      const y = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));
      const dx = (x - 50) / 50;
      const dy = (y - 50) / 50;

      const st = stateRef.current;
      st.pointerActive = true;
      st.targetX = x;
      st.targetY = y;
      st.targetHyp = Math.min(1, Math.hypot(dx, dy));
      startLoopRef.current?.();
    },
    [interactive]
  );

  const releasePointer = useCallback(() => {
    if (!interactive) return;
    const st = stateRef.current;
    st.pointerActive = false;
    st.targetX = 50;
    st.targetY = 50;
    st.targetHyp = 0;
    startLoopRef.current?.();
  }, [interactive]);

  if (!card) return null;

  const dateText = cleanDate(card.caughtDate);
  const titleText = (card.name || '').trim();
  const customCaption = (card.caption || '').trim();
  const specialBadge = (card.specialBadge || '').trim();

  return (
    <div
      ref={wrapRef}
      className={`holo-scene holo-scene--${size} ${className}`}
      style={{
        '--card-accent': typeCfg.accent,
        '--card-paper': borderCfg.paperBg,
      }}
      onPointerMove={(e) => updatePointer(e.clientX, e.clientY)}
      onPointerDown={(e) => updatePointer(e.clientX, e.clientY)}
      onPointerLeave={releasePointer}
      onPointerUp={releasePointer}
      onPointerCancel={releasePointer}
      onClick={onClick}
    >
      <div className={`holo-rotator ${flipped ? 'is-flipped' : ''}`}>
        <div
          className={`holo-card tier-${rarityKey} bstyle-${borderCfg.id} fmode-${frameMode} holo-shader--${shader} ${
            borderCfg.lightInk ? 'is-light-paper' : ''
          }`}
        >
          <div className="holo-card__inner">
            <div className="holo-card__art-wrap">
              {resolvedSrc ? (
                <img
                  src={resolvedSrc}
                  alt={titleText || `#${card.number || '001'}`}
                  className="holo-card__art"
                  loading={size === 'sm' ? 'lazy' : 'eager'}
                  decoding="async"
                  draggable={false}
                  style={{
                    objectPosition: `${card.focalX ?? 50}% ${card.focalY ?? 50}%`,
                    transform: `scale(${card.zoom || 1})`,
                    filter: filterCss !== 'none' ? filterCss : undefined,
                  }}
                />
              ) : (
                <div className="holo-card__art-skeleton" />
              )}

              {(frameMode === 'polaroid' || frameMode === 'gallery') && (
                <div className="holo-card__window-shine" />
              )}
            </div>

            <FrameOrnament ornament={borderCfg.ornament} />

            <div className="holo-card__ui">
              <header className="holo-card__header">
                <div className="holo-card__title-block">
                  {specialBadge && (
                    <span className="holo-card__special-tag">{specialBadge}</span>
                  )}
                  {titleText && frameMode !== 'polaroid' && (
                    <h3 className="holo-card__name">{titleText}</h3>
                  )}
                </div>

                {showStats && (
                  <div className="holo-card__hp-block">
                    {card.hp && (
                      <>
                        <span className="holo-card__hp-tag">HP</span>
                        <span className="holo-card__hp-num">{card.hp}</span>
                      </>
                    )}
                    <TypeIcon type={card.type} size={size === 'sm' ? 16 : 20} />
                  </div>
                )}
              </header>

              <div className="holo-card__spacer" />

              <div className="holo-card__bottom">
                {frameMode === 'polaroid' && (titleText || customCaption) && (
                  <div className="holo-polaroid-script">
                    {titleText || customCaption}
                  </div>
                )}

                {frameMode !== 'polaroid' && customCaption && size !== 'sm' && (
                  <p className="holo-card__caption">{customCaption}</p>
                )}

                <footer className="holo-card__micro-footer">
                  <span className="holo-card__date">{dateText}</span>
                  <span className={`holo-card__set-code holo-rarity--${rarityKey}`}>
                    #{card.number || '001'} · {rarityCfg.stars}
                  </span>
                </footer>
              </div>
            </div>

            {frameMode === 'full' && <div className="holo-card__shine" />}
            <div className="holo-card__sparkle" />
            <div className="holo-card__glare" />
            <div className="holo-card__inner-rim" />
          </div>

          {isNew && <span className="holo-tag-new">NEW</span>}
          {(reaction || isFavorite) && (
            <span className="holo-tag-fav" aria-label="Reaction">
              {reaction || '♥'}
            </span>
          )}
          {pullCount > 1 && <span className="holo-tag-count">×{pullCount}</span>}
        </div>

        <div className="holo-card__back">
          <div className="holo-back__inner">
            <div className="holo-back__guilloche" />
            <div className="holo-back__emblem">
              <div className="holo-back__monogram">
                <span />
              </div>
              <div className="holo-back__label">POCKET MEMORIES</div>
            </div>

            {showBackNote && card.backNote && (
              <div className="holo-back__note-card">
                <span className="holo-back__note-date">
                  {dateText || `#${card.number || '001'}`}
                </span>
                <p>{card.backNote}</p>
              </div>
            )}
            <div className="holo-back__glare" />
          </div>
        </div>
      </div>
    </div>
  );
}
