import React, { useMemo, useState } from 'react';
import confetti from 'canvas-confetti';
import { Gift, Mail, MailOpen, Sparkles } from 'lucide-react';
import { getNoteForDate } from '../data/dailyRituals';
import { soundEngine } from '../utils/soundEngine';

export function TodayHub({
  vault,
  progress,
  todayKey,
  onUnsealDailyNote,
  onInspectCard,
}) {
  const [noteModalOpen, setNoteModalOpen] = useState(false);

  const todaysNote = useMemo(
    () => getNoteForDate(vault, todayKey),
    [vault, todayKey]
  );

  const hasUnsealedToday = (progress.unsealedNoteDates || []).includes(todayKey);
  const totalCheckIns = (progress.checkInDates || []).length;
  const streak = progress.currentStreak || (totalCheckIns > 0 ? 1 : 0);
  const stepsIntoCycle = totalCheckIns % 5;
  const daysToNextGift = stepsIntoCycle === 0 && totalCheckIns > 0 ? 5 : 5 - stepsIntoCycle;

  // Deterministic "Spotlight Memory" from her already-collected cards
  const spotlightCard = useMemo(() => {
    const counts = progress.pullCounts || {};
    const collected = (vault.cards || []).filter((c) => (counts[c.id] || 0) > 0);
    if (!collected.length) return null;
    let h = 0;
    for (let i = 0; i < todayKey.length; i++) {
      h = (h * 33 + todayKey.charCodeAt(i)) >>> 0;
    }
    return collected[h % collected.length];
  }, [vault.cards, progress.pullCounts, todayKey]);

  const handleTapCapsule = () => {
    if (!hasUnsealedToday) {
      const res = onUnsealDailyNote();
      soundEngine.playUnlockChime();
      if (res?.milestoneBonusPacks > 0) {
        confetti({
          particleCount: 65,
          spread: 72,
          scalar: 0.85,
          origin: { y: 0.45 },
          colors: ['#fde68a', '#f59e0b', '#fafafa'],
        });
      }
    } else {
      soundEngine.playCardSlide();
    }
    setNoteModalOpen(true);
  };

  return (
    <>
      <div className="today-strip">
        {/* 1. Daily Sealed Morning Love Note Capsule */}
        <button
          type="button"
          className={`daily-capsule ${hasUnsealedToday ? 'is-opened' : 'is-sealed'}`}
          onClick={handleTapCapsule}
        >
          <div className="daily-capsule__icon">
            {hasUnsealedToday ? <MailOpen size={16} /> : <Mail size={16} />}
          </div>
          <div className="daily-capsule__copy">
            <strong>
              {hasUnsealedToday ? todaysNote.label : 'Unseal Today’s Note'}
            </strong>
            <span>
              {hasUnsealedToday
                ? todaysNote.text
                : 'A new daily message is waiting for you'}
            </span>
          </div>
          {!hasUnsealedToday && <span className="capsule-dot" />}
        </button>

        {/* 2. Gentle Check-In Streak & 5-Day Gift Pack Milestone */}
        <div className="streak-card">
          <div className="streak-top">
            <span className="streak-count">
              {streak > 0 ? `Day ${streak}` : 'Day 1'}
            </span>
            <span className="streak-next">
              <Gift size={12} /> +1 gift pack in {daysToNextGift}d
            </span>
          </div>
          <div className="streak-pips">
            {[0, 1, 2, 3, 4].map((idx) => (
              <span
                key={idx}
                className={`streak-pip ${idx < stepsIntoCycle ? 'is-lit' : ''}`}
              />
            ))}
          </div>
        </div>

        {/* 3. Spotlight Throwback Memory */}
        {spotlightCard && (
          <button
            type="button"
            className="spotlight-chip"
            onClick={() => onInspectCard(spotlightCard)}
          >
            <Sparkles size={14} />
            <div className="spotlight-chip__copy">
              <strong>Today’s Spotlight</strong>
              <span>
                #{spotlightCard.number}{' '}
                {spotlightCard.name ? `· ${spotlightCard.name}` : 'Memory'}
              </span>
            </div>
          </button>
        )}
      </div>

      {/* Unsealed Handwritten Note Modal */}
      {noteModalOpen && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setNoteModalOpen(false);
          }}
        >
          <div className="daily-note-modal">
            <span className="voucher-eyebrow">{todaysNote.label}</span>
            <span className="daily-note-date">{todayKey}</span>
            <p className="daily-note-script">“{todaysNote.text}”</p>
            <button
              type="button"
              className="btn-primary"
              onClick={() => setNoteModalOpen(false)}
            >
              Keep in Heart ♥
            </button>
          </div>
        </div>
      )}
    </>
  );
}
