import React, { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowRight,
  Heart,
  Lock,
  RotateCw,
  Ticket,
} from 'lucide-react';
import { HoloCard } from './HoloCard';
import { TodayHub } from './TodayHub';
import { RARITIES, TypeIcon } from '../data/cardTypes';
import { RARITY_TIERS, resolveCardBorderConfig } from '../data/aestheticPresets';
import { soundEngine } from '../utils/soundEngine';

function getPackPool(vault, pack) {
  const allCards = vault.cards || [];
  if (!pack || pack.allCardsPool) return allCards;
  const idSet = new Set(pack.cardIds || []);
  return allCards.filter((c) => idSet.has(c.id));
}

function generatePackCards(vault, selectedPack, progress) {
  const pool = getPackPool(vault, selectedPack);
  if (!pool.length) return { cards: [], isGodPack: false, newIds: new Set() };

  const count = Math.min(vault.cardsPerPack || 4, pool.length);
  const isFirstPack = (progress.packsOpened || 0) === 0;
  const isGodPack =
    (isFirstPack && vault.guaranteeGodPackFirst) || Math.random() < 0.08;

  const pulledCounts = progress.pullCounts || {};
  const chosen = [];
  const remaining = [...pool];

  for (let i = 0; i < count && remaining.length > 0; i++) {
    const weights = remaining.map((card) => {
      const rarityW = RARITIES[card.rarity]?.weight || 30;
      const timesPulled = pulledCounts[card.id] || 0;
      const discoveryBoost =
        timesPulled === 0 ? 4.2 : Math.max(0.45, 1.3 / (timesPulled + 0.5));
      const godBoost =
        isGodPack && (card.rarity === 'sir' || card.rarity === 'gold' || card.rarity === 'ir')
          ? 2.6
          : 1;
      return rarityW * discoveryBoost * godBoost;
    });

    const totalWeight = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * totalWeight;
    let pickIdx = 0;
    for (let j = 0; j < weights.length; j++) {
      r -= weights[j];
      if (r <= 0) {
        pickIdx = j;
        break;
      }
    }

    chosen.push(remaining[pickIdx]);
    remaining.splice(pickIdx, 1);
  }

  const rarityRank = { holo: 1, ir: 2, sir: 3, gold: 4 };
  chosen.sort((a, b) => (rarityRank[a.rarity] || 2) - (rarityRank[b.rarity] || 2));

  const newIds = new Set(
    chosen.filter((c) => !(pulledCounts[c.id] > 0)).map((c) => c.id)
  );

  return { cards: chosen, isGodPack, newIds };
}

function formatTimeUntilMidnight() {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  const diffSec = Math.max(0, Math.floor((midnight - now) / 1000));
  const h = String(Math.floor(diffSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
  const s = String(diffSec % 60).padStart(2, '0');
  return `${h}h ${m}m ${s}s`;
}

export function PackOpener({
  vault,
  progress,
  quota,
  todayKey,
  resolvePhotoUrl,
  onRecordPackPull,
  onRedeemCode,
  onUnsealDailyNote,
  onToggleFavorite,
  onInspectCard,
  onOpenBinder,
}) {
  const validPacks = useMemo(() => {
    const rawPacks = vault.packs?.length
      ? vault.packs
      : [
          {
            id: 'default-pack',
            name: vault.collectionTitle || 'Pocket Memories',
            subtitle: 'First Edition',
            accentPrimary: '#f472b6',
            accentSecondary: '#38bdf8',
            badgeText: 'FIRST EDITION',
            emblemType: 'fairy',
            allCardsPool: true,
            cardIds: [],
          },
        ];
    const nonEmpty = rawPacks.filter((p) => getPackPool(vault, p).length > 0);
    return nonEmpty.length > 0 ? nonEmpty : rawPacks;
  }, [vault]);

  const [selectedPackId, setSelectedPackId] = useState(validPacks[0]?.id);
  const selectedPack =
    validPacks.find((p) => p.id === selectedPackId) || validPacks[0];

  const [phase, setPhase] = useState('sealed');
  const [packFlipped, setPackFlipped] = useState(false);
  const [tearProgress, setTearProgress] = useState(0);
  const [packTilt, setPackTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 32 });

  const [pulledPack, setPulledPack] = useState({
    cards: [],
    isGodPack: false,
    newIds: new Set(),
  });
  const [revealIndex, setRevealIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [cardTransitioning, setCardTransitioning] = useState(false);

  const [showCodeBox, setShowCodeBox] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [codeFeedback, setCodeFeedback] = useState(null);
  const [countdown, setCountdown] = useState(formatTimeUntilMidnight);

  const tearRef = useRef({ active: false, startX: 0, span: 200 });

  const packPool = useMemo(
    () => getPackPool(vault, selectedPack),
    [vault, selectedPack]
  );
  const cardsExist = packPool.length > 0;
  const canOpenPack = quota.isUnlimited || quota.totalRemaining > 0;

  useEffect(() => {
    if (canOpenPack || phase !== 'sealed') return undefined;
    setCountdown(formatTimeUntilMidnight());
    const id = setInterval(() => {
      setCountdown(formatTimeUntilMidnight());
    }, 1000);
    return () => clearInterval(id);
  }, [canOpenPack, phase]);

  const undiscoveredInPack = useMemo(() => {
    const counts = progress.pullCounts || {};
    return packPool.filter((c) => !counts[c.id]).length;
  }, [packPool, progress.pullCounts]);

  const fireSubtleConfetti = (isGold = false) => {
    confetti({
      particleCount: isGold ? 55 : 26,
      spread: 64,
      scalar: 0.85,
      origin: { y: 0.56 },
      colors: isGold
        ? ['#fde68a', '#f59e0b', '#fafafa']
        : ['#f4f4f5', '#fbcfe8', '#bae6fd', '#fde68a'],
    });
  };

  const triggerRipOpen = () => {
    if (phase !== 'sealed' || !cardsExist || !canOpenPack) return;
    setTearProgress(100);
    setPhase('ripping');
    soundEngine.playPackRip();

    const result = generatePackCards(vault, selectedPack, progress);
    setPulledPack(result);
    setRevealIndex(0);
    setCardFlipped(false);

    // Pre-warm decryption of all cards in this pack in parallel!
    if (resolvePhotoUrl) {
      result.cards.forEach((c) => {
        if (c.driveFileId) resolvePhotoUrl(c).catch(() => {});
      });
    }

    onRecordPackPull(result.cards);

    setTimeout(() => {
      setPhase('revealing');
      const first = result.cards[0];
      if (first) {
        soundEngine.playCardReveal(first.rarity);
        if (first.rarity === 'gold' || first.rarity === 'sir' || result.isGodPack) {
          fireSubtleConfetti(first.rarity === 'gold');
        }
      }
    }, 540);
  };

  const handleTearDown = (e) => {
    if (phase !== 'sealed' || !cardsExist || !canOpenPack) return;
    e.stopPropagation();
    const box = e.currentTarget.getBoundingClientRect();
    tearRef.current = {
      active: true,
      startX: e.clientX,
      span: Math.max(150, box.width * 0.66),
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    soundEngine.playFoilCrinkle(0.35);
  };

  const handleTearMove = (e) => {
    if (!tearRef.current.active || phase !== 'sealed') return;
    e.stopPropagation();
    const dist = Math.abs(e.clientX - tearRef.current.startX);
    const pct = Math.min(100, (dist / tearRef.current.span) * 100);
    setTearProgress(pct);
    soundEngine.playFoilCrinkle(pct / 100);

    if (pct >= 72) {
      tearRef.current.active = false;
      triggerRipOpen();
    }
  };

  const handleTearUp = () => {
    if (!tearRef.current.active) return;
    tearRef.current.active = false;
    if (phase === 'sealed' && tearProgress < 72) {
      setTearProgress(0);
    }
  };

  const handlePackBodyMove = (e) => {
    if (phase !== 'sealed' || tearRef.current.active) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    setPackTilt({
      rx: ((ny - 0.5) * -14).toFixed(2),
      ry: ((nx - 0.5) * 16).toFixed(2),
      gx: (nx * 100).toFixed(1),
      gy: (ny * 100).toFixed(1),
    });
  };

  const resetPackTilt = () => {
    setPackTilt({ rx: 0, ry: 0, gx: 50, gy: 32 });
  };

  const handleNextCard = () => {
    if (cardTransitioning) return;
    const nextIdx = revealIndex + 1;
    setCardFlipped(false);

    if (nextIdx < pulledPack.cards.length) {
      setCardTransitioning(true);
      soundEngine.playCardSlide();
      setTimeout(() => {
        setRevealIndex(nextIdx);
        setCardTransitioning(false);
        const nextCard = pulledPack.cards[nextIdx];
        soundEngine.playCardReveal(nextCard.rarity);
        if (nextCard.rarity === 'sir' || nextCard.rarity === 'gold') {
          fireSubtleConfetti(nextCard.rarity === 'gold');
        }
      }, 140);
    } else {
      soundEngine.playCardSlide();
      setPhase('summary');
    }
  };

  const resetForNextPack = () => {
    setTearProgress(0);
    setPackFlipped(false);
    setCardFlipped(false);
    setCodeFeedback(null);
    setPhase('sealed');
  };

  const handleCodeSubmit = (e) => {
    e.preventDefault();
    if (!codeInput.trim()) return;
    const res = onRedeemCode(codeInput);
    if (res.ok) {
      soundEngine.playUnlockChime();
      fireSubtleConfetti(true);
      setCodeInput('');
      setCodeFeedback({
        ok: true,
        text: res.note || `Unlocked +${res.packsAdded} bonus packs!`,
      });
    } else {
      soundEngine.haptic([15, 25, 15]);
      setCodeFeedback({ ok: false, text: res.error });
    }
  };

  const activeCard = pulledPack.cards[revealIndex];
  const remainingBehind = pulledPack.cards.slice(revealIndex + 1, revealIndex + 3);
  const favSet = new Set(progress.favorites || []);
  const reactions = progress.reactions || {};

  return (
    <section className="pack-stage">
      {/* Daily Morning Ritual Strip (Today's Sealed Love Note, Streak & Spotlight) */}
      {phase === 'sealed' && (
        <TodayHub
          vault={vault}
          progress={progress}
          todayKey={todayKey}
          onUnsealDailyNote={onUnsealDailyNote}
          onInspectCard={onInspectCard}
        />
      )}

      {(vault.cards?.length || 0) === 0 ? (
        <div className="empty-collection-box">
          <h3>Vault Initialized</h3>
          <p>
            Open <b>Studio</b> in the top bar to encrypt &amp; upload your photos directly into Google Drive.
          </p>
        </div>
      ) : (
        <>
          {phase === 'sealed' && (
            <div className="pack-header-bar">
              <div className="quota-bar">
                {!quota.isUnlimited ? (
                  <div className="quota-status">
                    <div className="quota-pips" aria-hidden="true">
                      {Array.from({ length: Math.min(quota.dailyLimit, 6) }).map(
                        (_, idx) => (
                          <span
                            key={idx}
                            className={`quota-pip ${
                              idx < quota.dailyRemaining ? 'is-ready' : 'is-spent'
                            }`}
                          />
                        )
                      )}
                    </div>
                    <span className="quota-label">
                      {quota.dailyRemaining}/{quota.dailyLimit} daily
                    </span>
                    {quota.bonusRemaining > 0 && (
                      <span className="quota-bonus-pill">
                        +{quota.bonusRemaining} bonus
                      </span>
                    )}
                  </div>
                ) : (
                  <span className="quota-label">Unlimited Packs Active</span>
                )}

                <button
                  type="button"
                  className={`btn-quiet quota-code-toggle ${
                    showCodeBox ? 'is-open' : ''
                  }`}
                  onClick={() => {
                    setShowCodeBox((s) => !s);
                    setCodeFeedback(null);
                  }}
                >
                  <Ticket size={13} />
                  <span>Enter Code</span>
                </button>
              </div>

              {(showCodeBox || !canOpenPack) && (
                <form className="redeem-box" onSubmit={handleCodeSubmit}>
                  <input
                    type="text"
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value)}
                    placeholder="Enter secret code for bonus packs..."
                    className="redeem-input"
                    autoComplete="off"
                  />
                  <button
                    type="submit"
                    className="btn-primary redeem-submit"
                    disabled={!codeInput.trim()}
                  >
                    Redeem
                  </button>
                </form>
              )}

              {codeFeedback && (
                <div
                  className={`redeem-feedback ${
                    codeFeedback.ok ? 'is-success' : 'is-error'
                  }`}
                >
                  {codeFeedback.text}
                </div>
              )}

              {validPacks.length > 1 && (
                <div className="segmented-packs" role="tablist">
                  {validPacks.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      role="tab"
                      aria-selected={p.id === selectedPack.id}
                      className={`seg-pack-btn ${
                        p.id === selectedPack.id ? 'is-active' : ''
                      }`}
                      onClick={() => {
                        soundEngine.haptic(6);
                        setSelectedPackId(p.id);
                        setPackFlipped(false);
                      }}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
              )}

              <p className="pack-subtle-status">
                {undiscoveredInPack > 0
                  ? `${undiscoveredInPack} uncollected in ${selectedPack.name}`
                  : `All ${packPool.length} collected in ${selectedPack.name}`}
              </p>
            </div>
          )}

          {(phase === 'sealed' || phase === 'ripping') && (
            <div className="booster-arena">
              <div
                className={`booster-3d-wrap ${
                  phase === 'ripping' ? 'is-ripping' : ''
                } ${!canOpenPack ? 'is-locked-quota' : ''}`}
                style={{
                  '--pack-c1': selectedPack.accentPrimary || '#f472b6',
                  '--pack-c2': selectedPack.accentSecondary || '#38bdf8',
                  '--pack-rx': `${packTilt.rx}deg`,
                  '--pack-ry': `${
                    packFlipped ? 180 + Number(packTilt.ry) : packTilt.ry
                  }deg`,
                  '--pack-gx': `${packTilt.gx}%`,
                  '--pack-gy': `${packTilt.gy}%`,
                  '--tear-pct': `${tearProgress}%`,
                }}
                onPointerMove={handlePackBodyMove}
                onPointerLeave={resetPackTilt}
              >
                <div className="booster-light-bloom" />

                <div className="booster-pack">
                  <div className="booster-face booster-face--front">
                    <div
                      className="booster-top-cap"
                      style={{
                        transform:
                          phase === 'sealed' && tearProgress > 0
                            ? `translateY(${(-tearProgress * 0.14).toFixed(
                                1
                              )}px) rotate(${(tearProgress * 0.08).toFixed(2)}deg)`
                            : undefined,
                      }}
                      onPointerDown={handleTearDown}
                      onPointerMove={handleTearMove}
                      onPointerUp={handleTearUp}
                      onPointerCancel={handleTearUp}
                      onClick={() => {
                        if (canOpenPack && tearProgress < 5) triggerRipOpen();
                      }}
                    >
                      <div className="booster-crimp booster-crimp--top" />
                      <div className="booster-seam">
                        <span className="booster-notch booster-notch--l" />
                        <div className="booster-seam-line">
                          <div className="booster-seam-fill" />
                        </div>
                        <span className="booster-notch booster-notch--r" />
                      </div>
                    </div>

                    <div className="booster-body">
                      <div className="booster-gusset-shadow" />
                      <div className="booster-foil-sheen" />
                      <div className="booster-glare" />

                      <div className="booster-top-meta">
                        <span>{selectedPack.badgeText || 'FIRST EDITION'}</span>
                      </div>

                      <div className="booster-centerpiece">
                        <div className="booster-crest-ring">
                          {canOpenPack ? (
                            <TypeIcon
                              type={selectedPack.emblemType || 'fairy'}
                              size={40}
                            />
                          ) : (
                            <Lock size={26} color="#a1a1aa" />
                          )}
                        </div>
                        <span className="booster-series">
                          {vault.coupleNames || 'ARCHIVE EDITION'}
                        </span>
                        <h2 className="booster-title">{selectedPack.name}</h2>
                        {selectedPack.subtitle && (
                          <p className="booster-subtitle">{selectedPack.subtitle}</p>
                        )}
                      </div>

                      <div className="booster-spec-footer">
                        <span>
                          0{Math.min(vault.cardsPerPack || 4, packPool.length)} CARDS
                        </span>
                        <span>{packPool.length} IN SET</span>
                      </div>

                      {!canOpenPack && (
                        <div className="booster-cooldown-overlay">
                          <Lock size={18} />
                          <strong>Daily Packs Opened</strong>
                          <span>
                            Next {quota.dailyLimit} packs in {countdown}
                          </span>
                          <small>Enter a secret code above for bonus packs</small>
                        </div>
                      )}
                    </div>

                    <div className="booster-crimp booster-crimp--bottom" />
                  </div>

                  <div className="booster-face booster-face--back">
                    <div className="booster-crimp booster-crimp--top" />
                    <div className="booster-back-body">
                      <span className="booster-back-head">PACK SPECIFICATIONS</span>
                      <div className="booster-spec-table">
                        <div>
                          <span>Set Pool</span>
                          <b>{packPool.length} Cards</b>
                        </div>
                        <div>
                          <span>Per Pack</span>
                          <b>
                            {Math.min(vault.cardsPerPack || 4, packPool.length)} Cards
                          </b>
                        </div>
                        <div>
                          <span>Daily Limit</span>
                          <b>
                            {quota.isUnlimited
                              ? 'Unlimited'
                              : `${quota.dailyLimit} Packs / Day`}
                          </b>
                        </div>
                        <div>
                          <span>Cloud Sync</span>
                          <b>Encrypted Per-Account</b>
                        </div>
                      </div>
                      <p className="booster-back-note">
                        Every card pulled syncs encrypted across your signed-in devices. Check in daily for morning notes &amp; 5-day bonus gift packs.
                      </p>
                    </div>
                    <div className="booster-crimp booster-crimp--bottom" />
                  </div>
                </div>
              </div>

              <div className="booster-sub-bar">
                <span className="booster-instruction">
                  {canOpenPack
                    ? 'Swipe or tap top seam to open'
                    : `Refills in ${countdown}`}
                </span>
                <button
                  type="button"
                  className="btn-quiet"
                  onClick={() => {
                    soundEngine.playCardSlide();
                    setPackFlipped((f) => !f);
                  }}
                >
                  <RotateCw size={13} />
                  <span>{packFlipped ? 'Front' : 'Turn'}</span>
                </button>
              </div>
            </div>
          )}

          {phase === 'revealing' && activeCard && (() => {
            const activeBorder = resolveCardBorderConfig(activeCard);
            const activeTier = RARITY_TIERS[activeBorder.rarity] || RARITY_TIERS.holo;
            return (
            <div className="reveal-arena">
              <div className="reveal-meta-bar">
                {pulledPack.isGodPack && <span className="god-pill">GOD PACK</span>}
                <span
                  className={`reveal-rarity-pill rpill--${activeBorder.rarity}`}
                >
                  {activeTier.stars} {activeTier.name} · {activeBorder.name}
                </span>
                <div className="reveal-dots">
                  {pulledPack.cards.map((c, idx) => (
                    <span
                      key={c.id}
                      className={`reveal-dot ${
                        idx === revealIndex
                          ? 'is-current'
                          : idx < revealIndex
                          ? 'is-done'
                          : ''
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div className={`card-stack-stage aura--${activeBorder.rarity}`}>
                {remainingBehind.map((bgCard, idx) => (
                  <div
                    key={bgCard.id}
                    className="stack-under-card"
                    style={{ '--stack-depth': idx + 1 }}
                    aria-hidden="true"
                  />
                ))}

                <div
                  className={`reveal-hero-wrap ${
                    cardTransitioning ? 'is-exiting' : ''
                  }`}
                  key={activeCard.id}
                >
                  <HoloCard
                    card={activeCard}
                    resolvePhotoUrl={resolvePhotoUrl}
                    size="lg"
                    maxTilt={15}
                    flipped={cardFlipped}
                    showBackNote={true}
                    isNew={pulledPack.newIds.has(activeCard.id)}
                    isFavorite={favSet.has(activeCard.id)}
                    reaction={reactions[activeCard.id] || ''}
                    pullCount={progress.pullCounts?.[activeCard.id] || 1}
                  />
                </div>
              </div>

              <div className="reveal-controls">
                <button
                  type="button"
                  className={`btn-secondary ${
                    favSet.has(activeCard.id) ? 'is-fav' : ''
                  }`}
                  onClick={() => {
                    soundEngine.haptic(8);
                    onToggleFavorite(activeCard.id);
                  }}
                  aria-label="Favorite card"
                >
                  <Heart
                    size={15}
                    fill={favSet.has(activeCard.id) ? 'currentColor' : 'none'}
                  />
                </button>

                {activeCard.backNote && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      soundEngine.playCardSlide();
                      setCardFlipped((f) => !f);
                    }}
                  >
                    <RotateCw size={14} />
                    <span>{cardFlipped ? 'Front' : 'Note'}</span>
                  </button>
                )}

                <button
                  type="button"
                  className="btn-primary"
                  onClick={handleNextCard}
                >
                  <span>
                    {revealIndex + 1 < pulledPack.cards.length
                      ? 'Next Card'
                      : 'Summary'}
                  </span>
                  <ArrowRight size={15} />
                </button>
              </div>
            </div>
            );
          })()}

          {phase === 'summary' && (
            <div className="summary-arena">
              <div className="summary-head">
                <span className="summary-eyebrow">
                  {pulledPack.isGodPack
                    ? 'GOD PACK · SYNCED TO BINDER'
                    : 'SYNCED TO BINDER'}
                </span>
                <h2>Pack Summary</h2>
              </div>

              <div className="summary-grid">
                {pulledPack.cards.map((card, idx) => (
                  <div
                    key={card.id}
                    className="summary-item"
                    style={{ '--stagger': `${idx * 50}ms` }}
                  >
                    <HoloCard
                      card={card}
                      resolvePhotoUrl={resolvePhotoUrl}
                      size="sm"
                      maxTilt={12}
                      isNew={pulledPack.newIds.has(card.id)}
                      isFavorite={favSet.has(card.id)}
                      reaction={reactions[card.id] || ''}
                      pullCount={progress.pullCounts?.[card.id] || 1}
                      onClick={() => onInspectCard(card)}
                    />
                  </div>
                ))}
              </div>

              <div className="summary-actions">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={resetForNextPack}
                >
                  {canOpenPack
                    ? `Open Another Pack (${
                        quota.isUnlimited ? '∞' : quota.totalRemaining
                      } left)`
                    : 'Back to Packs (Enter Code)'}
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={onOpenBinder}
                >
                  View Binder
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
