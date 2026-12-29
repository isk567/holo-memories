import React, { useMemo, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  Award,
  ChevronLeft,
  ChevronRight,
  Lock,
  Star,
  X,
} from 'lucide-react';
import { HoloCard } from './HoloCard';
import { RARITIES } from '../data/cardTypes';
import { soundEngine } from '../utils/soundEngine';

const SLOTS_PER_PAGE = 12;

export function DigitalBinder({
  vault,
  progress,
  resolvePhotoUrl,
  onInspectCard,
  onGoToPacks,
}) {
  const allCards = vault.cards || [];
  const packs = vault.packs || [];
  const pullCounts = progress.pullCounts || {};
  const favSet = new Set(progress.favorites || []);
  const reactions = progress.reactions || {};
  const showcaseIds = progress.showcaseIds || [];

  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(0);
  const [pageAnim, setPageAnim] = useState('');
  const [showRewardModal, setShowRewardModal] = useState(false);

  const collectedCount = useMemo(
    () => allCards.filter((c) => (pullCounts[c.id] || 0) > 0).length,
    [allCards, pullCounts]
  );

  const totalCount = allCards.length;
  const completionPct =
    totalCount > 0 ? Math.round((collectedCount / totalCount) * 100) : 0;
  const isComplete = totalCount > 0 && collectedCount >= totalCount;

  // Her Top-3 Pinned Display Stand Cards
  const showcaseCards = useMemo(() => {
    return showcaseIds
      .map((id) => allCards.find((c) => c.id === id && (pullCounts[id] || 0) > 0))
      .filter(Boolean)
      .slice(0, 3);
  }, [showcaseIds, allCards, pullCounts]);

  const assignedPacks = useMemo(
    () => packs.filter((p) => !p.allCardsPool && (p.cardIds?.length || 0) > 0),
    [packs]
  );

  const filteredSlots = useMemo(() => {
    return allCards.filter((card) => {
      const isPulled = (pullCounts[card.id] || 0) > 0;
      if (filter === 'pulled') return isPulled;
      if (filter === 'favorites') {
        return isPulled && (favSet.has(card.id) || Boolean(reactions[card.id]));
      }
      if (filter.startsWith('rarity:')) return card.rarity === filter.slice(7);
      if (filter.startsWith('pack:')) {
        const pk = packs.find((p) => p.id === filter.slice(5));
        return pk ? (pk.cardIds || []).includes(card.id) : true;
      }
      return true;
    });
  }, [allCards, packs, filter, pullCounts, favSet, reactions]);

  const totalPages = Math.max(1, Math.ceil(filteredSlots.length / SLOTS_PER_PAGE));
  const safePage = Math.min(page, totalPages - 1);
  const pageItems = filteredSlots.slice(
    safePage * SLOTS_PER_PAGE,
    (safePage + 1) * SLOTS_PER_PAGE
  );

  const turnPage = (next) => {
    if (next < 0 || next >= totalPages || next === safePage) return;
    soundEngine.playPageFlip();
    setPageAnim(next > safePage ? 'is-turning-next' : 'is-turning-prev');
    setPage(next);
    setTimeout(() => setPageAnim(''), 240);
  };

  const handleOpenReward = () => {
    if (!isComplete) return;
    soundEngine.playCardReveal('gold');
    confetti({
      particleCount: 70,
      spread: 75,
      scalar: 0.85,
      origin: { y: 0.5 },
      colors: ['#fde68a', '#f59e0b', '#fafafa'],
    });
    setShowRewardModal(true);
  };

  return (
    <section className="binder-wrap">
      {/* Header Progress */}
      <div className="binder-header-card">
        <div className="binder-header-top">
          <div>
            <span className="binder-eyebrow">COLLECTION INDEX</span>
            <h2 className="binder-title">
              {collectedCount} <span>/ {totalCount}</span>
            </h2>
          </div>

          <div className="binder-meta-actions">
            <span className="binder-stat-text">
              {completionPct}% complete · {progress.packsOpened || 0} packs opened
            </span>
          </div>
        </div>

        <div className="binder-bar-track">
          <div
            className="binder-bar-fill"
            style={{ width: `${completionPct}%` }}
          />
        </div>

        {vault.completionReward?.enabled && totalCount > 0 && (
          <div
            className={`binder-reward-row ${isComplete ? 'is-unlocked' : ''}`}
            onClick={handleOpenReward}
            role={isComplete ? 'button' : undefined}
            tabIndex={isComplete ? 0 : undefined}
          >
            <div className="binder-reward-icon">
              {isComplete ? <Award size={16} /> : <Lock size={14} />}
            </div>
            <div className="binder-reward-copy">
              {isComplete ? (
                <>
                  <strong>Collection Complete — Open Golden Ticket</strong>
                  <span>{vault.completionReward.title}</span>
                </>
              ) : (
                <>
                  <strong>Completion Reward Locked</strong>
                  <span>
                    Collect all {totalCount} cards to unlock ({collectedCount}/
                    {totalCount})
                  </span>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Personal Top-3 Showcase Display Stand */}
      {collectedCount > 0 && (
        <div className="showcase-stand">
          <div className="showcase-stand__head">
            <span className="binder-eyebrow" style={{ margin: 0 }}>
              <Star size={11} style={{ verticalAlign: '-1px', marginRight: 5 }} />
              FAVORITE DISPLAY STAND ({showcaseCards.length}/3 PINNED)
            </span>
            {showcaseCards.length === 0 && (
              <span className="showcase-hint">
                Tap any pulled card &amp; press “Pin to Stand” to display your top 3 here
              </span>
            )}
          </div>

          {showcaseCards.length > 0 && (
            <div className="showcase-stand__row">
              {showcaseCards.map((card) => (
                <div key={card.id} className="showcase-stand__slot">
                  <HoloCard
                    card={card}
                    resolvePhotoUrl={resolvePhotoUrl}
                    size="sm"
                    maxTilt={14}
                    pullCount={pullCounts[card.id] || 1}
                    isFavorite={favSet.has(card.id)}
                    reaction={reactions[card.id] || ''}
                    onClick={() => onInspectCard(card)}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Filter Tabs */}
      <div className="binder-filter-bar">
        <button
          type="button"
          className={`filter-tab ${filter === 'all' ? 'is-active' : ''}`}
          onClick={() => {
            setFilter('all');
            setPage(0);
          }}
        >
          All · {allCards.length}
        </button>
        <button
          type="button"
          className={`filter-tab ${filter === 'pulled' ? 'is-active' : ''}`}
          onClick={() => {
            setFilter('pulled');
            setPage(0);
          }}
        >
          Collected · {collectedCount}
        </button>
        <button
          type="button"
          className={`filter-tab ${filter === 'favorites' ? 'is-active' : ''}`}
          onClick={() => {
            setFilter('favorites');
            setPage(0);
          }}
        >
          Loved · {favSet.size}
        </button>

        {assignedPacks.map((pk) => (
          <button
            key={pk.id}
            type="button"
            className={`filter-tab ${filter === `pack:${pk.id}` ? 'is-active' : ''}`}
            onClick={() => {
              setFilter(`pack:${pk.id}`);
              setPage(0);
            }}
          >
            {pk.name}
          </button>
        ))}

        {['gold', 'sir', 'ir', 'holo'].map((rKey) => {
          const hasAny = allCards.some((c) => c.rarity === rKey);
          if (!hasAny) return null;
          return (
            <button
              key={rKey}
              type="button"
              className={`filter-tab ${
                filter === `rarity:${rKey}` ? 'is-active' : ''
              }`}
              onClick={() => {
                setFilter(`rarity:${rKey}`);
                setPage(0);
              }}
            >
              {RARITIES[rKey].stars} {RARITIES[rKey].label}
            </button>
          );
        })}
      </div>

      {/* Folio Grid */}
      <div className="folio-surface">
        {pageItems.length > 0 ? (
          <div className={`folio-grid ${pageAnim}`}>
            {pageItems.map((card) => {
              const count = pullCounts[card.id] || 0;
              const isPulled = count > 0;

              return (
                <div
                  key={card.id}
                  className={`folio-slot ${
                    isPulled ? 'is-collected' : 'is-uncollected'
                  }`}
                >
                  {isPulled ? (
                    <HoloCard
                      card={card}
                      resolvePhotoUrl={resolvePhotoUrl}
                      size="sm"
                      maxTilt={11}
                      pullCount={count}
                      isFavorite={favSet.has(card.id)}
                      reaction={reactions[card.id] || ''}
                      onClick={() => {
                        soundEngine.playCardSlide();
                        onInspectCard(card);
                      }}
                    />
                  ) : (
                    <button
                      type="button"
                      className="folio-uncollected-btn"
                      onClick={onGoToPacks}
                    >
                      <span className="folio-slot-num">
                        #{card.number || '000'}
                      </span>
                      <span className="folio-slot-label">Locked</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="empty-filter-state">No cards match this filter yet.</div>
        )}

        {totalPages > 1 && (
          <div className="folio-footer">
            <button
              type="button"
              className="btn-secondary"
              disabled={safePage <= 0}
              onClick={() => turnPage(safePage - 1)}
            >
              <ChevronLeft size={15} />
              <span>Prev</span>
            </button>

            <div className="folio-page-pills">
              {Array.from({ length: totalPages }).map((_, idx) => {
                if (
                  totalPages > 9 &&
                  idx !== 0 &&
                  idx !== totalPages - 1 &&
                  Math.abs(idx - safePage) > 2
                ) {
                  if (idx === safePage - 3 || idx === safePage + 3) {
                    return (
                      <span key={idx} className="page-ellipsis">
                        …
                      </span>
                    );
                  }
                  return null;
                }
                return (
                  <button
                    key={idx}
                    type="button"
                    className={`page-num-btn ${idx === safePage ? 'is-active' : ''}`}
                    onClick={() => turnPage(idx)}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              className="btn-secondary"
              disabled={safePage >= totalPages - 1}
              onClick={() => turnPage(safePage + 1)}
            >
              <span>Next</span>
              <ChevronRight size={15} />
            </button>
          </div>
        )}
      </div>

      {showRewardModal && vault.completionReward && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowRewardModal(false);
          }}
        >
          <div className="voucher-modal">
            <button
              type="button"
              className="modal-close-btn"
              onClick={() => setShowRewardModal(false)}
              aria-label="Close"
            >
              <X size={18} />
            </button>
            <span className="voucher-eyebrow">
              {vault.completionReward.badge || '100% COLLECTION COMPLETE'}
            </span>
            <h2 className="voucher-title">
              {vault.completionReward.title || 'Collector Voucher'}
            </h2>
            <div className="voucher-divider" />
            <p className="voucher-message">{vault.completionReward.message}</p>
            {vault.completionReward.signoff && (
              <div className="voucher-signoff">{vault.completionReward.signoff}</div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
