// ============================================================================
// DAILY RITUALS, LOVE NOTES CAPSULE & CARD REACTIONS
// Designed to make opening the website every morning warm, personal & exciting
// ============================================================================

export const CARD_REACTIONS = ['❤️', '🥹', '🥰', '✨', '😂', '🔥'];

export const DEFAULT_DAILY_NOTES = [
  'Good morning ♥ Hope today is super gentle and kind to you.',
  'Still thinking about the last time I saw you smile.',
  'Quick reminder that you are easily my favorite person on earth.',
  'Don’t forget to drink water and get yourself a sweet treat today.',
  'Every single photo in this binder makes me realize how lucky I got.',
  'Counting down the hours until our next late-night drive together.',
  'Even on the busiest days, you’re always the best part of mine.',
  'You looked unreal the last time we went out — still not over it.',
  'Sending you a forehead kiss and good luck for everything today ♥',
  'If we were doing anything right now, I’d pick sitting next to you.',
  'No matter where we go, sitting next to you feels like home.',
  'Thank you for making even boring errands ten times more fun.',
  'Hope something makes you laugh really hard today.',
  'Text me what drink or snack you’re craving next time I pick you up.',
  'Out of 8 billion people, somehow I pulled the single best one.',
  'Just wanted to leave a tiny note here to say I adore you.',
  'Save a spot on your schedule for our next date night ♥',
  'You make every week brighter without even trying.',
  'My favorite passenger princess, today and forever.',
  'Whenever you have a stressful hour today, open your binder and remember how loved you are.',
  'Still my favorite notification whenever your name pops up on my screen.',
  'Here’s to a hundred more photos and memories together.',
  'Love the way you laugh when we’re talking about absolute nonsense.',
  'Hope your coffee or matcha tastes 10/10 this morning.',
  'Every chapter with you keeps getting better than the last.',
  'You have no idea how effortlessly pretty you are.',
  'Can’t wait to make more memories to add into your packs soon.',
  'If today feels long, let’s go for a quiet drive soon.',
  'Always in your corner, always rooting for you ♥',
  'Good morning cutie — go have the best day.',
];

/**
 * Picks today's love note deterministically by date (YYYY-MM-DD),
 * prioritizing any date-pinned special note (e.g. birthday / anniversary)!
 */
export function getNoteForDate(vault, dateKey) {
  const scheduled = (vault?.scheduledNotes || []).find(
    (n) => n.date === dateKey && n.text?.trim()
  );
  if (scheduled) {
    return {
      text: scheduled.text.trim(),
      isSpecialDate: true,
      label: scheduled.label || 'Special Today',
    };
  }

  const notes =
    vault?.dailyNotes?.length > 0 ? vault.dailyNotes : DEFAULT_DAILY_NOTES;

  // Deterministic hash from YYYY-MM-DD so the note stays consistent all day and rotates at midnight
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  const idx = hash % notes.length;
  return {
    text: notes[idx],
    isSpecialDate: false,
    label: 'Today’s Note',
  };
}

/**
 * Computes updated daily streak with a built-in 1-day Grace Shield so missing one busy day
 * doesn't punish her or feel like a chore! Only triggers milestone gifts every 5 check-ins.
 */
export function recordDailyCheckIn(progress, todayKey) {
  const openedDates = Array.isArray(progress.checkInDates)
    ? [...progress.checkInDates]
    : [];

  if (openedDates.includes(todayKey)) {
    return { progress, isNewCheckIn: false, milestoneBonusPacks: 0 };
  }

  openedDates.push(todayKey);
  openedDates.sort();

  // Calculate gentle streak (allows 1 skipped day grace window!)
  let streak = 1;
  for (let i = openedDates.length - 1; i > 0; i--) {
    const curr = new Date(`${openedDates[i]}T00:00:00`);
    const prev = new Date(`${openedDates[i - 1]}T00:00:00`);
    const diffDays = Math.round((curr - prev) / 86_400_000);
    if (diffDays >= 1 && diffDays <= 2) {
      streak += 1;
    } else if (diffDays > 2) {
      break;
    }
  }

  const totalCheckIns = openedDates.length;
  // Every 5th check-in awards +1 Milestone Bonus Pack!
  const milestoneBonusPacks = totalCheckIns % 5 === 0 ? 1 : 0;

  const updated = {
    ...progress,
    checkInDates: openedDates,
    currentStreak: streak,
    bonusPacks: (progress.bonusPacks || 0) + milestoneBonusPacks,
  };

  return {
    progress: updated,
    isNewCheckIn: true,
    milestoneBonusPacks,
    totalCheckIns,
  };
}
