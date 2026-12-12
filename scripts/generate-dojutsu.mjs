/**
 * Naruto Dojutsu Evolution SVG Generator
 *
 * Fetches live GitHub metrics, resolves the developer's current Dojutsu tier,
 * and emits an animated SVG card that awakens step-by-step from Tier 1 up to
 * the current tier while each eye plays its constant idle animation.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { DOJUTSU_TIERS, resolveDojutsuRank } from './dojutsu-tiers.mjs';
import {
  renderEyeArtwork,
  renderEyeDefs,
  renderEyeShell,
  renderIdleAnimationCss,
} from './dojutsu-eyes.mjs';

const STEP_SEC = 1.6;

const DOJUTSU_THEMES = {
  dark: {
    cardBgStops: ['#0b0f17', '#0f172a', '#090d16'],
    cardBorder: '#1e293b',
    eyebrowColor: '#64748b',
    titleColor: '#f8fafc',
    subtitleColor: '#94a3b8',
    pipBg: '#0f172a',
    pipBorder: '#334155',
    barTrack: '#1e293b',
    labelColor: '#64748b',
    valueColor: '#e2e8f0',
    dividerColor: '#1e293b',
    ambientOpacity: '0.22',
  },
  light: {
    cardBgStops: ['#f8fafc', '#f1f5f9', '#e2e8f0'],
    cardBorder: '#cbd5e1',
    eyebrowColor: '#475569',
    titleColor: '#0f172a',
    subtitleColor: '#475569',
    pipBg: '#e2e8f0',
    pipBorder: '#94a3b8',
    barTrack: '#cbd5e1',
    labelColor: '#475569',
    valueColor: '#0f172a',
    dividerColor: '#cbd5e1',
    ambientOpacity: '0.16',
  },
};

function parseArgs(argv) {
  const args = {
    username: 'abbdullah-alt',
    previewTier: null,
    output: 'assets/dojutsu.svg',
    theme: 'dark',
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--username' && argv[i + 1]) {
      args.username = argv[++i];
    } else if (token === '--preview-tier' && argv[i + 1]) {
      args.previewTier = Number(argv[++i]);
    } else if (token === '--output' && argv[i + 1]) {
      args.output = argv[++i];
    } else if (token === '--theme' && argv[i + 1]) {
      const val = argv[++i].toLowerCase();
      args.theme = val === 'light' ? 'light' : 'dark';
    }
  }
  return args;
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseGraphqlUser(user) {
  if (!user) {
    throw new Error('GitHub GraphQL response did not return user data.');
  }
  const nodes = user.repositories?.nodes ?? [];
  const stars = nodes.reduce((sum, repo) => sum + (Number(repo.stargazerCount) || 0), 0);
  return {
    contributions: Number(user.contributionsCollection?.contributionCalendar?.totalContributions) || 0,
    repos: Number(user.repositories?.totalCount) || nodes.length,
    stars,
    followers: Number(user.followers?.totalCount) || 0,
  };
}

function resolveGhCandidates() {
  const explicit = [
    'C:\\Program Files\\GitHub CLI\\gh.exe',
    process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, 'Programs', 'GitHub CLI', 'gh.exe')
      : null,
  ].filter((p) => p && fs.existsSync(p));

  return ['gh', ...explicit];
}

async function fetchGitHubStats(username) {
  const query = `
    query($login: String!) {
      user(login: $login) {
        repositories(first: 100, privacy: PUBLIC, ownerAffiliations: OWNER) {
          totalCount
          nodes { stargazerCount }
        }
        followers { totalCount }
        contributionsCollection {
          contributionCalendar { totalContributions }
        }
      }
    }
  `;

  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (token) {
    const res = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'User-Agent': 'abbdullah-alt-dojutsu-generator',
      },
      body: JSON.stringify({ query, variables: { login: username } }),
    });
    if (!res.ok) {
      throw new Error(`GitHub GraphQL API failed with HTTP ${res.status}`);
    }
    const payload = await res.json();
    if (payload.errors?.length) {
      throw new Error(`GitHub GraphQL error: ${payload.errors[0].message}`);
    }
    return parseGraphqlUser(payload.data?.user);
  }

  for (const ghBin of resolveGhCandidates()) {
    try {
      const raw = execFileSync(
        ghBin,
        ['api', 'graphql', '-f', `query=${query}`, '-f', `login=${username}`],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
      );
      const payload = JSON.parse(raw);
      return parseGraphqlUser(payload.data?.user);
    } catch {
      // Try next candidate or fall back to public REST endpoints.
    }
  }

  const headers = { 'User-Agent': 'abbdullah-alt-dojutsu-generator' };
  const [userRes, reposRes] = await Promise.all([
    fetch(`https://api.github.com/users/${encodeURIComponent(username)}`, { headers }),
    fetch(
      `https://api.github.com/users/${encodeURIComponent(username)}/repos?per_page=100&type=owner`,
      { headers }
    ),
  ]);
  if (!userRes.ok) {
    throw new Error(`GitHub REST user API failed with HTTP ${userRes.status}`);
  }
  const userJson = await userRes.json();
  const reposJson = reposRes.ok ? await reposRes.json() : [];
  const stars = Array.isArray(reposJson)
    ? reposJson.reduce((sum, repo) => sum + (Number(repo.stargazers_count) || 0), 0)
    : 0;

  return {
    contributions: 0,
    repos: Number(userJson.public_repos) || (Array.isArray(reposJson) ? reposJson.length : 0),
    stars,
    followers: Number(userJson.followers) || 0,
  };
}

function fmtPct(fraction) {
  const clamped = Math.min(100, Math.max(0, fraction * 100));
  return `${clamped.toFixed(2)}%`;
}

function buildAwakeningCss(unlockedCount, progressPct) {
  const totalSec = Number((unlockedCount * STEP_SEC).toFixed(2));
  const rules = [];

  for (let i = 0; i < unlockedCount; i += 1) {
    const isFirst = i === 0;
    const isLast = i === unlockedCount - 1;

    if (unlockedCount === 1) {
      rules.push(`
        @keyframes eye-stage-0 {
          0% { opacity: 0; transform: scale(0.84) rotate(-25deg); }
          50% { opacity: 1; transform: scale(1.04) rotate(3deg); }
          100% { opacity: 1; transform: scale(1) rotate(0deg); }
        }
        @keyframes text-stage-0 {
          0% { opacity: 0; transform: translateY(8px); }
          50% { opacity: 1; transform: translateY(0px); }
          100% { opacity: 1; transform: translateY(0px); }
        }
      `);
    } else if (isFirst) {
      const enterEnd = fmtPct(0.18 / unlockedCount);
      const holdEnd = fmtPct(0.82 / unlockedCount);
      const exitEnd = fmtPct(1.04 / unlockedCount);
      rules.push(`
        @keyframes eye-stage-0 {
          0% { opacity: 0; transform: scale(0.86) rotate(-20deg); }
          ${enterEnd} { opacity: 1; transform: scale(1) rotate(0deg); }
          ${holdEnd} { opacity: 1; transform: scale(1) rotate(0deg); }
          ${exitEnd} { opacity: 0; transform: scale(1.18) rotate(55deg); }
          100% { opacity: 0; transform: scale(1.18) rotate(55deg); }
        }
        @keyframes text-stage-0 {
          0% { opacity: 0; transform: translateY(6px); }
          ${enterEnd} { opacity: 1; transform: translateY(0px); }
          ${holdEnd} { opacity: 1; transform: translateY(0px); }
          ${exitEnd} { opacity: 0; transform: translateY(-6px); }
          100% { opacity: 0; transform: translateY(-6px); }
        }
      `);
    } else if (isLast) {
      const enterStart = fmtPct((i - 0.12) / unlockedCount);
      const enterPeak = fmtPct((i + 0.14) / unlockedCount);
      const settle = fmtPct((i + 0.28) / unlockedCount);
      rules.push(`
        @keyframes eye-stage-${i} {
          0% { opacity: 0; transform: scale(0.80) rotate(-45deg); }
          ${enterStart} { opacity: 0; transform: scale(0.80) rotate(-45deg); }
          ${enterPeak} { opacity: 1; transform: scale(1.06) rotate(4deg); }
          ${settle} { opacity: 1; transform: scale(1) rotate(0deg); }
          100% { opacity: 1; transform: scale(1) rotate(0deg); }
        }
        @keyframes text-stage-${i} {
          0% { opacity: 0; transform: translateY(6px); }
          ${enterStart} { opacity: 0; transform: translateY(6px); }
          ${enterPeak} { opacity: 1; transform: translateY(0px); }
          100% { opacity: 1; transform: translateY(0px); }
        }
      `);
    } else {
      const enterStart = fmtPct((i - 0.12) / unlockedCount);
      const enterEnd = fmtPct((i + 0.14) / unlockedCount);
      const holdEnd = fmtPct((i + 0.82) / unlockedCount);
      const exitEnd = fmtPct((i + 1.04) / unlockedCount);
      rules.push(`
        @keyframes eye-stage-${i} {
          0% { opacity: 0; transform: scale(0.82) rotate(-35deg); }
          ${enterStart} { opacity: 0; transform: scale(0.82) rotate(-35deg); }
          ${enterEnd} { opacity: 1; transform: scale(1) rotate(0deg); }
          ${holdEnd} { opacity: 1; transform: scale(1) rotate(0deg); }
          ${exitEnd} { opacity: 0; transform: scale(1.18) rotate(55deg); }
          100% { opacity: 0; transform: scale(1.18) rotate(55deg); }
        }
        @keyframes text-stage-${i} {
          0% { opacity: 0; transform: translateY(6px); }
          ${enterStart} { opacity: 0; transform: translateY(6px); }
          ${enterEnd} { opacity: 1; transform: translateY(0px); }
          ${holdEnd} { opacity: 1; transform: translateY(0px); }
          ${exitEnd} { opacity: 0; transform: translateY(-6px); }
          100% { opacity: 0; transform: translateY(-6px); }
        }
      `);
    }

    rules.push(`
      .eye-stage-${i} {
        transform-origin: 0px 0px;
        opacity: 0;
        animation: eye-stage-${i} ${totalSec}s ease-in-out 1 forwards;
      }
      .text-stage-${i} {
        opacity: 0;
        animation: text-stage-${i} ${totalSec}s ease-in-out 1 forwards;
      }
    `);

    const pipDelay = Number((i * STEP_SEC).toFixed(2));
    rules.push(`
      .pip-unlock-${i} {
        opacity: 0.25;
        transform-origin: 0px 0px;
        animation: pip-activate 0.4s ease-out ${pipDelay}s 1 forwards;
      }
    `);

    if (i > 0) {
      const flashDelay = Number(((i - 0.14) * STEP_SEC).toFixed(2));
      rules.push(`
        .flash-${i} {
          transform-origin: 0px 0px;
          opacity: 0;
          animation: chakra-flash 0.58s ease-out ${flashDelay}s 1 forwards;
        }
      `);
    }
  }

  const targetScale = (Math.max(2, progressPct) / 100).toFixed(3);
  rules.push(`
    @keyframes pip-activate {
      0% { opacity: 0.25; transform: scale(0.8); }
      60% { opacity: 1; transform: scale(1.35); }
      100% { opacity: 1; transform: scale(1); }
    }
    @keyframes chakra-flash {
      0% { opacity: 0; transform: scale(0.35); }
      25% { opacity: 0.92; transform: scale(0.75); }
      100% { opacity: 0; transform: scale(1.38); }
    }
    @keyframes bar-sweep {
      0% { transform: scaleX(0.02); }
      100% { transform: scaleX(${targetScale}); }
    }
    .chakra-bar-fill {
      transform-origin: 0px 0px;
      animation: bar-sweep ${totalSec}s cubic-bezier(0.22, 1, 0.36, 1) 1 forwards;
    }
  `);

  return rules.join('\n');
}

export function generateDojutsuSvg(username, rank, theme = 'dark') {
  const themeCfg = DOJUTSU_THEMES[theme] || DOJUTSU_THEMES.dark;
  const { unlockedTiers, currentTier, nextTier, xp, progressPct, xpToNext, stats } = rank;
  const safeUser = escapeXml(username);

  const eyeLayers = unlockedTiers
    .map(
      (tier, idx) => `
      <g class="eye-stage-${idx}">
        ${renderEyeArtwork(tier.id)}
      </g>
    `
    )
    .join('');

  const flashRings = unlockedTiers
    .slice(1)
    .map(
      (tier, idx) => `
      <circle class="flash-ring flash-${idx + 1}" cx="0" cy="0" r="36" fill="none" stroke="${tier.accent}" stroke-width="3" />
    `
    )
    .join('');

  const eyeInnerMarkup = `${eyeLayers}${flashRings}`;

  const rankLabels = unlockedTiers
    .map((tier, idx) => {
      const fontSize = tier.name.length > 22 ? 17 : tier.name.length > 17 ? 19 : 21;
      return `
        <g class="text-stage-${idx}">
          <rect x="372" y="56" width="96" height="20" rx="10" fill="${tier.accent}" fill-opacity="0.16" stroke="${tier.accent}" stroke-opacity="0.55" stroke-width="1" />
          <text x="420" y="70" text-anchor="middle" fill="${tier.accent}" font-size="10.5" font-weight="700" letter-spacing="1.2" font-family="'Segoe UI', system-ui, -apple-system, sans-serif">
            TIER ${tier.tier} / ${DOJUTSU_TIERS.length}
          </text>
          <text x="420" y="106" text-anchor="middle" fill="${themeCfg.titleColor}" font-size="${fontSize}" font-weight="800" font-family="'Segoe UI', system-ui, -apple-system, sans-serif">
            ${escapeXml(tier.name)}
          </text>
          <text x="420" y="128" text-anchor="middle" fill="${themeCfg.subtitleColor}" font-size="12" font-weight="500" font-family="'Segoe UI', system-ui, -apple-system, sans-serif">
            ${escapeXml(tier.stage)} · ${escapeXml(tier.subtitle)}
          </text>
        </g>
      `;
    })
    .join('');

  const pipSpacing = 24;
  const pipStartX = 420 - ((DOJUTSU_TIERS.length - 1) * pipSpacing) / 2;
  const pipsMarkup = DOJUTSU_TIERS.map((tier, idx) => {
    const cx = pipStartX + idx * pipSpacing;
    const isUnlocked = idx < unlockedTiers.length;
    if (isUnlocked) {
      return `
        <g transform="translate(${cx}, 158)">
          <circle cx="0" cy="0" r="6" fill="${themeCfg.pipBg}" stroke="${themeCfg.pipBorder}" stroke-width="1.2" />
          <circle class="pip-unlock-${idx}" cx="0" cy="0" r="5" fill="${tier.accent}" filter="url(#glow-soft)" />
        </g>
      `;
    }
    return `
      <g transform="translate(${cx}, 158)">
        <circle cx="0" cy="0" r="5" fill="${themeCfg.pipBg}" stroke="${themeCfg.pipBorder}" stroke-width="1.2" opacity="0.55" />
      </g>
    `;
  }).join('');

  const nextHint = nextTier
    ? `${xpToNext} XP to ${nextTier.name}`
    : 'All 8 Dojutsu Tiers Mastered';

  const progressLabel = nextTier
    ? `CHAKRA XP: ${xp} / ${nextTier.minXp}`
    : `CHAKRA XP: ${xp} (APEX)`;

  const statsColumns = [
    { label: 'CONTRIBUTIONS', value: stats.contributions },
    { label: 'PUBLIC REPOS', value: stats.repos },
    { label: 'TOTAL STARS', value: stats.stars },
    { label: 'FOLLOWERS', value: stats.followers },
    { label: 'CHAKRA XP', value: xp },
  ];

  const statsMarkup = statsColumns
    .map((col, idx) => {
      const x = 84 + idx * 168;
      return `
        <g>
          <text x="${x}" y="268" text-anchor="middle" fill="${themeCfg.labelColor}" font-size="10" font-weight="700" letter-spacing="1.1" font-family="'Segoe UI', system-ui, -apple-system, sans-serif">
            ${col.label}
          </text>
          <text x="${x}" y="290" text-anchor="middle" fill="${idx === 4 ? currentTier.accent : themeCfg.valueColor}" font-size="18" font-weight="800" font-family="'Segoe UI', system-ui, -apple-system, sans-serif">
            ${col.value}
          </text>
        </g>
      `;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 310" width="840" height="310" role="img" aria-label="Naruto Dojutsu Evolution for ${safeUser}: ${escapeXml(currentTier.name)}">
  <defs>
    <linearGradient id="card-bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${themeCfg.cardBgStops[0]}" />
      <stop offset="50%" stop-color="${themeCfg.cardBgStops[1]}" />
      <stop offset="100%" stop-color="${themeCfg.cardBgStops[2]}" />
    </linearGradient>
    <radialGradient id="ambient-eye" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${currentTier.accent}" stop-opacity="${themeCfg.ambientOpacity}" />
      <stop offset="100%" stop-color="${currentTier.accent}" stop-opacity="0" />
    </radialGradient>
    ${renderEyeDefs()}
  </defs>

  <style><![CDATA[
    ${renderIdleAnimationCss()}
    ${buildAwakeningCss(unlockedTiers.length, progressPct)}
  ]]></style>

  <!-- Card frame -->
  <rect x="1" y="1" width="838" height="308" rx="18" fill="url(#card-bg)" stroke="${themeCfg.cardBorder}" stroke-width="1.5" />
  <circle cx="172" cy="118" r="115" fill="url(#ambient-eye)" />
  <circle cx="668" cy="118" r="115" fill="url(#ambient-eye)" />

  <!-- Subtle corner accents -->
  <path d="M 18,32 L 18,18 L 32,18" fill="none" stroke="${currentTier.accent}" stroke-width="2" stroke-opacity="0.6" stroke-linecap="round" />
  <path d="M 808,18 L 822,18 L 822,32" fill="none" stroke="${currentTier.accent}" stroke-width="2" stroke-opacity="0.6" stroke-linecap="round" />

  <!-- Top eyebrow -->
  <text x="420" y="34" text-anchor="middle" fill="${themeCfg.eyebrowColor}" font-size="10.5" font-weight="700" letter-spacing="2" font-family="'Segoe UI', system-ui, -apple-system, sans-serif">
    DOJUTSU EVOLUTION · @${safeUser.toUpperCase()}
  </text>

  <!-- Left & Right Eyes -->
  <g transform="translate(172, 118)">
    ${renderEyeShell('left', eyeInnerMarkup)}
  </g>
  <g transform="translate(668, 118)">
    ${renderEyeShell('right', eyeInnerMarkup)}
  </g>

  <!-- Animated Rank Title & Tier Pips -->
  ${rankLabels}
  ${pipsMarkup}

  <!-- Chakra XP Progress Bar -->
  <text x="300" y="186" text-anchor="start" fill="${themeCfg.subtitleColor}" font-size="10.5" font-weight="700" letter-spacing="0.8" font-family="'Segoe UI', system-ui, -apple-system, sans-serif">
    ${progressLabel}
  </text>
  <text x="540" y="186" text-anchor="end" fill="${currentTier.accent}" font-size="10.5" font-weight="700" font-family="'Segoe UI', system-ui, -apple-system, sans-serif">
    ${progressPct}%
  </text>
  <rect x="300" y="194" width="240" height="8" rx="4" fill="${themeCfg.barTrack}" />
  <g transform="translate(300, 194)">
    <rect class="chakra-bar-fill" x="0" y="0" width="240" height="8" rx="4" fill="${currentTier.accent}" filter="url(#glow-soft)" />
  </g>
  <text x="420" y="218" text-anchor="middle" fill="${themeCfg.subtitleColor}" font-size="11.5" font-weight="500" font-family="'Segoe UI', system-ui, -apple-system, sans-serif">
    ${escapeXml(nextHint)}
  </text>

  <!-- Bottom Stats Strip -->
  <line x1="28" y1="240" x2="812" y2="240" stroke="${themeCfg.dividerColor}" stroke-width="1" />
  ${statsMarkup}
</svg>
`;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const stats = await fetchGitHubStats(args.username);
  const rank = resolveDojutsuRank(stats, args.previewTier);
  const svg = generateDojutsuSvg(args.username, rank, args.theme);

  const outPath = path.resolve(process.cwd(), args.output);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, svg, 'utf8');

  console.log(
    `Generated ${outPath} for @${args.username}: ` +
      `Tier ${rank.currentTier.tier}/8 (${rank.currentTier.name}), ` +
      `XP=${rank.xp}, stats=${JSON.stringify(rank.stats)}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
