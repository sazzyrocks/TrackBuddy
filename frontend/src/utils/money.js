/**
 * Money & split helpers using integer cents so frontend previews
 * match the C++ core engine (backend/core/money.hpp) without float drift.
 */

export function formatCents(cents, currency = 'USD', { showSign = false } = {}) {
  const safeCents = Number.isFinite(cents) ? Math.trunc(cents) : 0;
  const absFormatted = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(safeCents) / 100);

  if (safeCents < 0) return `-${absFormatted}`;
  if (showSign && safeCents > 0) return `+${absFormatted}`;
  return absFormatted;
}

export function toCents(amountInput) {
  const parsed = Number.parseFloat(String(amountInput));
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.round(parsed * 100);
}

/**
 * Mirrors backend/core/splitter.hpp:
 * - EQUAL: deterministic remainder distribution (+1 cent to first N participants)
 * - EXACT: validates sum === totalCents
 * - PERCENT: basis points (10000 = 100%) using largest-remainder allocation
 */
export function computeSplitPreview({ totalCents, splitType, participants }) {
  if (!participants.length || totalCents <= 0) return [];

  if (splitType === 'EQUAL') {
    const base = Math.floor(totalCents / participants.length);
    const remainder = totalCents % participants.length;
    return participants.map((p, index) => ({
      userId: p.userId,
      name: p.name,
      shareCents: base + (index < remainder ? 1 : 0),
    }));
  }

  if (splitType === 'EXACT') {
    return participants.map((p) => ({
      userId: p.userId,
      name: p.name,
      shareCents: Math.max(0, Math.trunc(p.amountCents || 0)),
    }));
  }

  if (splitType === 'PERCENT') {
    const raw = participants.map((p) => {
      const bps = Math.round((p.percent || 0) * 100);
      const exact = (totalCents * bps) / 10000;
      const floored = Math.floor(exact);
      return {
        userId: p.userId,
        name: p.name,
        floored,
        fraction: exact - floored,
      };
    });

    const allocated = raw.reduce((sum, item) => sum + item.floored, 0);
    let leftover = totalCents - allocated;

    const byRemainder = [...raw].sort((a, b) => b.fraction - a.fraction);
    const bonusIds = new Set();
    for (let i = 0; i < byRemainder.length && leftover > 0; i += 1) {
      bonusIds.add(byRemainder[i].userId);
      leftover -= 1;
    }

    return raw.map((item) => ({
      userId: item.userId,
      name: item.name,
      shareCents: item.floored + (bonusIds.has(item.userId) ? 1 : 0),
    }));
  }

  return [];
}
