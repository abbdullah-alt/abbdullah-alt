/**
 * Naruto Dojutsu Hierarchy & Chakra XP Engine
 *
 * Calculates a developer's Chakra XP from GitHub activity and maps it
 * across an 8-tier eye progression from 1-Tomoe Sharingan to Rinne Sharingan.
 */

export const XP_WEIGHTS = Object.freeze({
  contributions: 1,
  repos: 15,
  stars: 12,
  followers: 8,
});

export const DOJUTSU_TIERS = Object.freeze([
  {
    tier: 1,
    id: '1-tomoe',
    name: '1-Tomoe Sharingan',
    stage: 'Stage I',
    subtitle: 'Awakened Sight',
    minXp: 0,
    accent: '#ef4444',
    glow: 'rgba(239, 68, 68, 0.55)',
  },
  {
    tier: 2,
    id: '2-tomoe',
    name: '2-Tomoe Sharingan',
    stage: 'Stage II',
    subtitle: 'Pattern Tracking',
    minXp: 60,
    accent: '#dc2626',
    glow: 'rgba(220, 38, 38, 0.60)',
  },
  {
    tier: 3,
    id: '3-tomoe',
    name: '3-Tomoe Sharingan',
    stage: 'Stage III',
    subtitle: 'Full Prediction',
    minXp: 130,
    accent: '#b91c1c',
    glow: 'rgba(185, 28, 28, 0.65)',
  },
  {
    tier: 4,
    id: 'mangekyo',
    name: 'Mangekyō Sharingan',
    stage: 'Stage IV',
    subtitle: 'Kaleidoscope Awakening',
    minXp: 240,
    accent: '#dc2626',
    glow: 'rgba(220, 38, 38, 0.72)',
  },
  {
    tier: 5,
    id: 'ems',
    name: 'Eternal Mangekyō Sharingan',
    stage: 'Stage V',
    subtitle: 'Unfading Light',
    minXp: 420,
    accent: '#f43f5e',
    glow: 'rgba(244, 63, 94, 0.75)',
  },
  {
    tier: 6,
    id: 'rinnegan',
    name: 'Rinnegan',
    stage: 'Stage VI',
    subtitle: 'Samsara Eye',
    minXp: 680,
    accent: '#a78bfa',
    glow: 'rgba(167, 139, 250, 0.75)',
  },
  {
    tier: 7,
    id: 'six-paths-sage',
    name: 'Six Paths Sage Mode',
    stage: 'Stage VII',
    subtitle: 'Transcendent Cross-Slit',
    minXp: 1050,
    accent: '#facc15',
    glow: 'rgba(250, 204, 21, 0.80)',
  },
  {
    tier: 8,
    id: 'rinne-sharingan',
    name: 'Rinne Sharingan',
    stage: 'Stage VIII',
    subtitle: 'Infinite Tsukuyomi Apex',
    minXp: 1600,
    accent: '#fb7185',
    glow: 'rgba(251, 113, 133, 0.85)',
  },
]);

function normalizeStats(stats = {}) {
  const toInt = (value) => Math.max(0, Math.floor(Number(value) || 0));
  return {
    contributions: toInt(stats.contributions),
    repos: toInt(stats.repos),
    stars: toInt(stats.stars),
    followers: toInt(stats.followers),
  };
}

/**
 * Compute total Chakra XP from GitHub metrics.
 */
export function calculateChakraXp(stats) {
  const s = normalizeStats(stats);
  return (
    s.contributions * XP_WEIGHTS.contributions +
    s.repos * XP_WEIGHTS.repos +
    s.stars * XP_WEIGHTS.stars +
    s.followers * XP_WEIGHTS.followers
  );
}

/**
 * Resolve the unlocked Dojutsu tier, progression, and unlocked evolution chain.
 */
export function resolveDojutsuRank(stats, previewTier = null) {
  const normalized = normalizeStats(stats);
  let xp = calculateChakraXp(normalized);
  let currentIndex = 0;

  if (previewTier !== null && previewTier !== undefined) {
    const requested = Math.floor(Number(previewTier));
    if (!Number.isFinite(requested)) {
      throw new Error(`Invalid previewTier: ${previewTier}`);
    }
    currentIndex = Math.min(DOJUTSU_TIERS.length - 1, Math.max(0, requested - 1));
    const targetTier = DOJUTSU_TIERS[currentIndex];
    const followingTier = DOJUTSU_TIERS[currentIndex + 1] ?? null;
    if (xp < targetTier.minXp) {
      xp = followingTier
        ? Math.round((targetTier.minXp + followingTier.minXp) / 2)
        : targetTier.minXp + 200;
    }
  } else {
    for (let i = 0; i < DOJUTSU_TIERS.length; i += 1) {
      if (xp >= DOJUTSU_TIERS[i].minXp) {
        currentIndex = i;
      }
    }
  }

  const currentTier = DOJUTSU_TIERS[currentIndex];
  const nextTier = DOJUTSU_TIERS[currentIndex + 1] ?? null;
  const unlockedTiers = DOJUTSU_TIERS.slice(0, currentIndex + 1);

  let progressPct = 100;
  let xpToNext = 0;
  if (nextTier) {
    const span = Math.max(1, nextTier.minXp - currentTier.minXp);
    progressPct = Math.min(100, Math.max(0, Math.round(((xp - currentTier.minXp) / span) * 100)));
    xpToNext = Math.max(0, nextTier.minXp - xp);
  }

  return {
    xp,
    currentIndex,
    currentTier,
    nextTier,
    unlockedTiers,
    progressPct,
    xpToNext,
    stats: normalized,
  };
}
