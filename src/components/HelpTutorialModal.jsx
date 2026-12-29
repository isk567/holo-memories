import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Crown,
  Gift,
  Layers,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Ticket,
  X,
} from 'lucide-react';
import { BORDERS_BY_RARITY, RARITY_ORDER, RARITY_TIERS } from '../data/aestheticPresets';

export function HelpTutorialModal({
  isOpen,
  isOwner = false,
  dailyPackLimit = 2,
  cardsPerPack = 4,
  onClose,
}) {
  const [guideRole, setGuideRole] = useState('collector'); // 'collector' | 'owner'
  const [stepIdx, setStepIdx] = useState(0);

  const collectorSteps = useMemo(
    () => [
      {
        id: 'packs',
        tag: 'STEP 1 OF 5 · OPENING PACKS',
        title: 'Rip Foil Packs & Tilt 3D Cards',
        icon: Sparkles,
        summary:
          'Every booster pack holds holographic trading cards made from your real memories.',
        bullets: [
          {
            head: 'Swipe or Tap the Top Seam',
            body: `Drag across the crimped foil top (or tap it) to rip open a pack of ${cardsPerPack} cards. Tap “Turn” below a sealed pack to inspect its back specs.`,
          },
          {
            head: '3D Foil & Phone Gyro',
            body: 'Move your finger or cursor across any card to refract light across the holographic foil. On mobile, open any card and tap “Gyro” to tilt cards physically in your hand.',
          },
          {
            head: 'Hidden Handwritten Back Notes',
            body: 'Some cards have a secret note written on the back—tap “Note” or “Flip” while viewing a card to turn it around.',
          },
        ],
      },
      {
        id: 'rarities',
        tag: 'STEP 2 OF 5 · RARITIES & BORDERS',
        title: '4 Rarities × 4 Escalating Borders',
        icon: Crown,
        summary:
          'Cards escalate across 4 tiers—each tier unlocks 4 richer frames, thicker metallic bevels, and deeper foil shaders (16 borders total). Every pack builds toward its rarest pull at the back.',
        showRarityShowcase: true,
        bullets: [],
      },
      {
        id: 'daily-codes',
        tag: 'STEP 3 OF 5 · DAILY QUOTA & CODES',
        title: 'Daily Packs & Secret Bonus Codes',
        icon: Ticket,
        summary:
          'Packs are paced so there is always something fresh to look forward to each day.',
        bullets: [
          {
            head: `${
              dailyPackLimit < 0
                ? 'Unlimited Daily Packs'
                : `${dailyPackLimit} Free Packs Every Day`
            }`,
            body:
              dailyPackLimit < 0
                ? 'Unlimited mode is currently active—open packs whenever you like.'
                : `Your daily pack pips refill automatically every night at midnight (${dailyPackLimit} fresh packs per day).`,
          },
          {
            head: 'Redeem Secret Bonus Codes',
            body: 'Tap “Enter Code” above the booster pack to enter special secret codes for instant bonus packs—even after your daily packs are spent.',
          },
          {
            head: 'Rare “God Packs”',
            body: 'Every pack has a small chance to roll a God Pack, dramatically boosting Special Art (★★★) and Mythic (♛) pulls across all cards in that pack.',
          },
        ],
      },
      {
        id: 'rituals',
        tag: 'STEP 4 OF 5 · DAILY MORNING RITUAL',
        title: 'Daily Notes, Streaks & Spotlight',
        icon: Gift,
        summary:
          'Check the top strip on the Packs screen each day—even after your packs are opened.',
        bullets: [
          {
            head: 'Unseal Today’s Morning Note',
            body: 'Tap the glowing envelope capsule once a day to unseal a handwritten daily message (plus special notes scheduled for meaningful dates).',
          },
          {
            head: '5-Day Streak = +1 Free Gift Pack',
            body: 'Every daily check-in (unsealing today’s note or opening a pack) lights up one streak pip. Every 5 check-ins automatically awards +1 Bonus Pack.',
          },
          {
            head: 'Today’s Spotlight Memory',
            body: 'Highlights one throwback card from the memories you have already collected so older pulls keep resurfacing.',
          },
        ],
      },
      {
        id: 'binder',
        tag: 'STEP 5 OF 5 · DIGITAL BINDER & 30-DAY SYNC',
        title: 'Your Synced Binder & Display Stand',
        icon: BookOpen,
        summary:
          'Every card you pull auto-saves to your personal Google-synced Digital Binder.',
        bullets: [
          {
            head: 'Pin Your Top 3 & Leave Reactions',
            body: 'Tap any collected card in your Binder to react with an emoji (❤️ 🥹 🥰 ✨ 😂 🔥), press “Pin to Stand” to showcase your favorite 3 cards at the top, or save a crisp high-res PNG.',
          },
          {
            head: '100% Collection Golden Ticket',
            body: 'Collecting every card in the set unlocks the sealed Golden Ticket completion voucher at the top of your Binder.',
          },
          {
            head: 'Remembered for 30 Days',
            body: 'Both your Google sign-in and vault passcode stay remembered on your device for 30 days so you can jump straight in without logging in every day.',
          },
        ],
      },
    ],
    [cardsPerPack, dailyPackLimit]
  );

  const ownerSteps = useMemo(
    () => [
      {
        id: 'owner-upload',
        tag: 'STUDIO 1 OF 4 · UPLOADING & RARITIES',
        title: 'Fast Bulk Uploads & 4×4 Borders',
        icon: Layers,
        summary:
          'Designed so uploading 100+ photos takes seconds, while important memories can be styled individually.',
        bullets: [
          {
            head: 'Auto-Mix vs. Locked Rarity/Border',
            body: 'In Studio → Photos & Cards, leave “Auto-Mix Rarities” selected to automatically deal balanced rarities (46% ★, 31% ★★, 16% ★★★, 7% ♛) across all 16 borders, or lock a specific tier & border swatch before dropping photos.',
          },
          {
            head: 'Automatic EXIF Dates & Batch Editing',
            body: 'Real photo dates are extracted automatically on upload. Use “Select Cards” in the contact sheet to change rarities, borders, or pack assignments across many cards at once.',
          },
          {
            head: 'Custom Details Only When Wanted',
            body: 'Click any photo tile to open the live 3D card drawer—crop/zoom focal point, switch borders, or expand optional title, caption, & back-note fields.',
          },
        ],
      },
      {
        id: 'owner-packs',
        tag: 'STUDIO 2 OF 4 · PACKS & SECRET CODES',
        title: 'Booster Packs & Bonus Pack Codes',
        icon: SlidersHorizontal,
        summary:
          'Organize memories into themed sets and control pacing with daily limits and secret codes.',
        bullets: [
          {
            head: 'Themed Booster Packs',
            body: 'In Studio → Packs & Codes, create multiple packs (e.g. First Edition, Late Drives, Trips). Toggle whether a pack draws from all cards or only photos assigned to that pack.',
          },
          {
            head: 'Editable Secret Redeem Codes',
            body: 'Create or edit secret codes (e.g. GOODMORNING, LATEDRIVE), choose how many bonus packs each code grants, and attach a custom message shown when she redeems it.',
          },
        ],
      },
      {
        id: 'owner-notes',
        tag: 'STUDIO 3 OF 4 · LOVE NOTES & HER ACTIVITY',
        title: 'Scheduled Notes & Collector Activity',
        icon: Gift,
        summary:
          'Keep the archive feeling alive on special dates and see which cards she loves most.',
        bullets: [
          {
            head: 'Date-Pinned & Daily Love Notes',
            body: 'In Studio → Daily Love Notes, schedule exact-date notes (anniversaries, birthdays, holidays) that override the daily pool on that calendar day.',
          },
          {
            head: 'Live Collector Activity Feed',
            body: 'In Studio → Accounts, view authorized Google accounts alongside her live synced stats: cards collected, current streak, emoji reactions, and her Top-3 Display Stand.',
          },
        ],
      },
      {
        id: 'owner-security',
        tag: 'STUDIO 4 OF 4 · ZERO-KNOWLEDGE SECURITY',
        title: 'Google Drive Vault & 30-Day Login',
        icon: ShieldCheck,
        summary:
          'Zero photos are ever stored on GitHub—GitHub Pages hosts only the static UI code.',
        bullets: [
          {
            head: 'Argon2id + AES-256-GCM Envelope Encryption',
            body: 'Every photo and progress file is encrypted client-side in the browser before uploading to your Google Drive folder (PocketMemories_EncryptedVault/).',
          },
          {
            head: '30-Day Device Persistence',
            body: 'After signing in once, both Google identity and the unlocked vault key (wrapped by a non-extractable WebCrypto device key) persist for 30 days. Use the top-right account menu to manually sync Drive, lock early, or sign out.',
          },
        ],
      },
    ],
    []
  );

  if (!isOpen) return null;

  const activeList =
    isOwner && guideRole === 'owner' ? ownerSteps : collectorSteps;
  const safeStepIdx = Math.min(stepIdx, activeList.length - 1);
  const current = activeList[safeStepIdx];
  const StepIcon = current.icon;

  const switchRole = (nextRole) => {
    setGuideRole(nextRole);
    setStepIdx(0);
  };

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="tutorial-modal" role="dialog" aria-modal="true">
        <div className="tutorial-top-bar">
          <div className="tutorial-brand-pill">
            <BookOpen size={14} />
            <span>How Pocket Memories Works</span>
          </div>

          <button
            type="button"
            className="modal-close-btn tutorial-close-inline"
            onClick={onClose}
            aria-label="Close tutorial"
          >
            <X size={18} />
          </button>
        </div>

        {isOwner && (
          <div className="tutorial-role-switch">
            <button
              type="button"
              className={`trole-btn ${guideRole === 'collector' ? 'is-active' : ''}`}
              onClick={() => switchRole('collector')}
            >
              Collector Guide (Her View)
            </button>
            <button
              type="button"
              className={`trole-btn ${guideRole === 'owner' ? 'is-active' : ''}`}
              onClick={() => switchRole('owner')}
            >
              Owner &amp; Studio Guide
            </button>
          </div>
        )}

        {/* Clickable Step Progress Tabs */}
        <div className="tutorial-step-pills">
          {activeList.map((st, idx) => (
            <button
              key={st.id}
              type="button"
              className={`tstep-pill ${
                idx === safeStepIdx
                  ? 'is-current'
                  : idx < safeStepIdx
                  ? 'is-visited'
                  : ''
              }`}
              onClick={() => setStepIdx(idx)}
            >
              <span>{idx + 1}</span>
            </button>
          ))}
        </div>

        {/* Active Tutorial Slide Body */}
        <div className="tutorial-slide" key={current.id}>
          <div className="tutorial-slide__head">
            <div className="tutorial-icon-badge">
              <StepIcon size={20} />
            </div>
            <div>
              <span className="tutorial-eyebrow">{current.tag}</span>
              <h2 className="tutorial-title">{current.title}</h2>
            </div>
          </div>

          <p className="tutorial-summary">{current.summary}</p>

          {current.showRarityShowcase ? (
            <div className="tutorial-rarity-list">
              {RARITY_ORDER.map((rKey) => {
                const tier = RARITY_TIERS[rKey];
                const borders = BORDERS_BY_RARITY[rKey] || [];
                return (
                  <div
                    key={rKey}
                    className={`tutorial-rarity-row trarity--${rKey}`}
                  >
                    <div className="tutorial-rarity-row__top">
                      <strong style={{ color: tier.accentColor }}>
                        {tier.stars} {tier.name}
                      </strong>
                      <div className="tutorial-mini-swatches">
                        {borders.map((b) => (
                          <span
                            key={b.id}
                            className="tutorial-mini-dot"
                            style={{ background: b.swatch }}
                            title={b.name}
                          />
                        ))}
                      </div>
                    </div>
                    <p>{tier.description}</p>
                    <span className="tutorial-border-names">
                      4 Borders: {borders.map((b) => b.name).join(' · ')}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="tutorial-bullets">
              {current.bullets.map((item) => (
                <div key={item.head} className="tutorial-bullet-card">
                  <strong>{item.head}</strong>
                  <p>{item.body}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer Navigation */}
        <div className="tutorial-footer">
          <button
            type="button"
            className="btn-secondary"
            disabled={safeStepIdx === 0}
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
          >
            <ChevronLeft size={15} />
            <span>Back</span>
          </button>

          <span className="tutorial-page-indicator">
            {safeStepIdx + 1} / {activeList.length}
          </span>

          {safeStepIdx < activeList.length - 1 ? (
            <button
              type="button"
              className="btn-primary"
              onClick={() =>
                setStepIdx((i) => Math.min(activeList.length - 1, i + 1))
              }
            >
              <span>Next</span>
              <ChevronRight size={15} />
            </button>
          ) : (
            <button type="button" className="btn-primary" onClick={onClose}>
              <span>Start Collecting</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
