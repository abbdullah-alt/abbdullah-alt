import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const ASSETS_DIR = resolve(ROOT, 'assets');
const USERNAME = process.env.GITHUB_USERNAME || 'abbdullah-alt';

const GRAPHQL_QUERY = `
query($login: String!) {
  user(login: $login) {
    followers {
      totalCount
    }
    repositories(first: 100, ownerAffiliations: OWNER, privacy: PUBLIC, orderBy: { field: STARGAZERS, direction: DESC }) {
      totalCount
      nodes {
        stargazerCount
      }
    }
    contributionsCollection {
      contributionYears
      contributionCalendar {
        totalContributions
      }
    }
  }
}
`;

const YEAR_CONTRIBUTIONS_QUERY = `
query($login: String!, $from: DateTime!, $to: DateTime!) {
  user(login: $login) {
    contributionsCollection(from: $from, to: $to) {
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
          }
        }
      }
    }
  }
}
`;

async function runGraphQL(query, variables) {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;

  if (token) {
    const res = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'User-Agent': 'abbdullah-alt-stats-generator',
      },
      body: JSON.stringify({ query, variables }),
    });
    if (!res.ok) {
      throw new Error(`GitHub GraphQL HTTP ${res.status}: ${await res.text()}`);
    }
    const json = await res.json();
    if (json.errors?.length) {
      throw new Error(`GitHub GraphQL error: ${JSON.stringify(json.errors)}`);
    }
    return json.data;
  }

  const args = ['api', 'graphql', '-f', `query=${query}`];
  for (const [key, val] of Object.entries(variables)) {
    args.push('-F', `${key}=${val}`);
  }
  const raw = execFileSync('gh', args, { encoding: 'utf8' });
  const json = JSON.parse(raw);
  if (json.errors?.length) {
    throw new Error(`gh api graphql error: ${JSON.stringify(json.errors)}`);
  }
  return json.data;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function parseIsoDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return { y, m, d, ms: Date.UTC(y, m - 1, d) };
}

function formatDateLabel(dateStr, includeYear) {
  const { y, m, d } = parseIsoDate(dateStr);
  const base = `${SHORT_MONTHS[m - 1]} ${d}`;
  return includeYear ? `${base}, ${y}` : base;
}

function formatDateRange(startStr, endStr, currentYear) {
  if (!startStr || !endStr) return 'No contributions yet';
  const start = parseIsoDate(startStr);
  const end = parseIsoDate(endStr);
  const showYear = start.y !== currentYear || end.y !== currentYear;
  if (startStr === endStr) {
    return formatDateLabel(startStr, showYear);
  }
  return `${formatDateLabel(startStr, showYear)} - ${formatDateLabel(endStr, showYear)}`;
}

const MS_PER_DAY = 86400000;
const STREAK_EXPIRE_DAYS = 3; // Streak expires only after 3 full consecutive days with no contributions

function computeStreakStats(dayMap, todayStr) {
  const days = [...dayMap.entries()]
    .filter(([date]) => date <= todayStr)
    .sort(([a], [b]) => a.localeCompare(b));

  const currentYear = parseIsoDate(todayStr).y;
  const maxAllowedGapMs = STREAK_EXPIRE_DAYS * MS_PER_DAY;
  let firstContribDate = null;
  let longest = { count: 0, start: null, end: null };
  let run = { count: 0, start: null, end: null };
  let lastActiveMs = null;

  for (const [date, count] of days) {
    if (count > 0) {
      const { ms } = parseIsoDate(date);
      if (!firstContribDate) firstContribDate = date;
      // Continues unless 3 or more consecutive days had 0 contributions (gap > 3 days)
      const withinGrace = lastActiveMs !== null && ms - lastActiveMs <= maxAllowedGapMs;
      if (withinGrace && run.count > 0) {
        run.count += 1;
        run.end = date;
      } else {
        run = { count: 1, start: date, end: date };
      }
      if (run.count > longest.count || (run.count === longest.count && run.end > (longest.end || ''))) {
        longest = { ...run };
      }
      lastActiveMs = ms;
    }
  }

  // Current streak: stays active until 3 full consecutive days pass without contributions
  const todayMs = parseIsoDate(todayStr).ms;
  const cutoffMs = todayMs - maxAllowedGapMs;
  let current = { count: 0, start: null, end: null };

  let idx = days.length - 1;
  while (idx >= 0 && days[idx][1] === 0) {
    const dayMs = parseIsoDate(days[idx][0]).ms;
    if (dayMs < cutoffMs) break;
    idx -= 1;
  }

  if (idx >= 0 && days[idx][1] > 0) {
    const endMs = parseIsoDate(days[idx][0]).ms;
    if (endMs >= cutoffMs) {
      const endDate = days[idx][0];
      let startDate = endDate;
      let count = 1;
      let prevActiveMs = endMs;
      for (let i = idx - 1; i >= 0; i -= 1) {
        const [d, c] = days[i];
        const dMs = parseIsoDate(d).ms;
        if (prevActiveMs - dMs > maxAllowedGapMs) {
          break;
        }
        if (c > 0) {
          count += 1;
          startDate = d;
          prevActiveMs = dMs;
        }
      }
      current = { count, start: startDate, end: endDate };
    }
  }

  const totalRange = firstContribDate
    ? `${formatDateLabel(firstContribDate, parseIsoDate(firstContribDate).y !== currentYear)} - Present`
    : 'Present';

  return {
    totalRange,
    currentStreak: current.count,
    currentRange: current.count > 0 ? formatDateRange(current.start, current.end, currentYear) : 'No active streak',
    longestStreak: longest.count,
    longestRange: longest.count > 0 ? formatDateRange(longest.start, longest.end, currentYear) : 'No streak yet',
  };
}

async function fetchStats(username) {
  const data = await runGraphQL(GRAPHQL_QUERY, { login: username });

  const user = data?.user;
  if (!user) {
    throw new Error(`GitHub user "${username}" not found`);
  }

  const stars = (user.repositories?.nodes || []).reduce(
    (sum, repo) => sum + (repo?.stargazerCount || 0),
    0
  );

  const years = user.contributionsCollection?.contributionYears || [];
  const now = new Date();
  const nowIso = now.toISOString();
  const todayStr = nowIso.slice(0, 10);
  const currentYear = now.getUTCFullYear();
  const dayMap = new Map();
  let contributions = 0;

  if (years.length > 0) {
    for (const year of years) {
      const from = `${year}-01-01T00:00:00Z`;
      const to = year === currentYear ? nowIso : `${year}-12-31T23:59:59Z`;
      const yearData = await runGraphQL(YEAR_CONTRIBUTIONS_QUERY, {
        login: username,
        from,
        to,
      });
      const calendar = yearData?.user?.contributionsCollection?.contributionCalendar;
      contributions += calendar?.totalContributions ?? 0;
      for (const week of calendar?.weeks || []) {
        for (const day of week?.contributionDays || []) {
          if (day?.date && day.date.startsWith(`${year}-`)) {
            dayMap.set(day.date, day.contributionCount ?? 0);
          }
        }
      }
    }
  } else {
    contributions = user.contributionsCollection?.contributionCalendar?.totalContributions ?? 0;
  }

  const streak = computeStreakStats(dayMap, todayStr);
  const repos = user.repositories?.totalCount ?? 0;
  const followers = user.followers?.totalCount ?? 0;

  return { stars, contributions, repos, followers, streak };
}

function formatNumber(n) {
  if (n >= 10000) {
    return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return n.toLocaleString('en-US');
}

const THEMES = {
  dark: {
    idPrefix: 'stats-dark',
    bgStops: ['#0d1117', '#161b22', '#0d1117'],
    orb0: { color: '#58a6ff', o1: '0.70', o2: '0.18' },
    orb1: { color: '#39d353', o1: '0.48', o2: '0.16' },
    orb2: { color: '#a371f7', o1: '0.68', o2: '0.18' },
    orb3: { color: '#22d3ee', o1: '0.48', o2: '0.16' },
    ringStroke: '#e6edf3',
    dotFill: '#58a6ff',
    panelFill: 'rgba(8,8,12,0.52)',
    panelStroke: '#58a6ff',
    panelStrokeOpacity: '0.45',
    outerStroke: '#58a6ff',
    outerStrokeOpacity: '0.60',
    titleFill: '#e6edf3',
    subtitleFill: '#8b949e',
    cardFill: 'rgba(8,8,12,0.55)',
    cardStroke: '#58a6ff',
    cardStrokeOpacity: '0.68',
    labelFill: '#8b949e',
    values: {
      stars: '#58a6ff',
      contributions: '#2ad5ef',
      repos: '#a371f7',
      followers: '#43d55c',
    },
    streak: {
      idPrefix: 'streak-dark',
      divider: 'rgba(88,166,255,0.28)',
      totalColor: '#2ad5ef',
      currentColor: '#58a6ff',
      longestColor: '#a371f7',
      ringAccent: '#38bdf8',
      flameColor: '#fb923c',
      dateFill: '#8b949e',
    },
  },
  light: {
    idPrefix: 'stats-light',
    bgStops: ['#f6f8fc', '#ffffff', '#f6f8fc'],
    orb0: { color: '#0069e0', o1: '0.24', o2: '0.07' },
    orb1: { color: '#29b841', o1: '0.18', o2: '0.06' },
    orb2: { color: '#8250df', o1: '0.20', o2: '0.06' },
    orb3: { color: '#0891b2', o1: '0.18', o2: '0.06' },
    ringStroke: '#1f2328',
    dotFill: '#0969da',
    panelFill: 'rgba(255,255,255,0.78)',
    panelStroke: '#0969da',
    panelStrokeOpacity: '0.28',
    outerStroke: '#0969da',
    outerStrokeOpacity: '0.35',
    titleFill: '#1f2328',
    subtitleFill: '#57606a',
    cardFill: 'rgba(255,255,255,0.88)',
    cardStroke: '#0969da',
    cardStrokeOpacity: '0.32',
    labelFill: '#57606a',
    values: {
      stars: '#0969da',
      contributions: '#0891b2',
      repos: '#8250df',
      followers: '#1a7f37',
    },
    streak: {
      idPrefix: 'streak-light',
      divider: 'rgba(9,105,218,0.20)',
      totalColor: '#0891b2',
      currentColor: '#0969da',
      longestColor: '#8250df',
      ringAccent: '#0284c7',
      flameColor: '#ea580c',
      dateFill: '#57606a',
    },
  },
};

function renderSvg(stats, mode) {
  const t = THEMES[mode];
  const p = t.idPrefix;

  const cards = [
    { key: 'stars', label: 'Stars', value: formatNumber(stats.stars), x: 44, delay: 0 },
    { key: 'contributions', label: 'Contributions', value: formatNumber(stats.contributions), x: 242, delay: 90 },
    { key: 'repos', label: 'Repos', value: formatNumber(stats.repos), x: 440, delay: 180 },
    { key: 'followers', label: 'Followers', value: formatNumber(stats.followers), x: 638, delay: 270 },
  ];

  const cardsMarkup = cards
    .map(
      (c) => `    <g class="stat-chip" style="animation-delay:${c.delay}ms">
      <rect x="${c.x}" y="96" width="178" height="100" rx="16" fill="${t.cardFill}" stroke="${t.cardStroke}" stroke-opacity="${t.cardStrokeOpacity}"/>
      <text x="${c.x + 22}" y="130" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif" font-size="12" font-weight="800" letter-spacing="1.4" fill="${t.labelFill}">${c.label}</text>
      <text x="${c.x + 22}" y="174" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif" font-size="36" font-weight="900" letter-spacing="-0.8" fill="${t.values[c.key]}">${c.value}</text>
    </g>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="860" height="236" viewBox="0 0 860 236" role="img" aria-label="${USERNAME} GitHub Stats (${mode})">
  <defs>
    <linearGradient id="${p}-bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${t.bgStops[0]}"/>
      <stop offset="54%" stop-color="${t.bgStops[1]}"/>
      <stop offset="100%" stop-color="${t.bgStops[2]}"/>
    </linearGradient>
    <radialGradient id="${p}-orb-0" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${t.orb0.color}" stop-opacity="${t.orb0.o1}"/>
      <stop offset="58%" stop-color="${t.orb0.color}" stop-opacity="${t.orb0.o2}"/>
      <stop offset="100%" stop-color="${t.orb0.color}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${p}-orb-1" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${t.orb1.color}" stop-opacity="${t.orb1.o1}"/>
      <stop offset="58%" stop-color="${t.orb1.color}" stop-opacity="${t.orb1.o2}"/>
      <stop offset="100%" stop-color="${t.orb1.color}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${p}-orb-2" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${t.orb2.color}" stop-opacity="${t.orb2.o1}"/>
      <stop offset="58%" stop-color="${t.orb2.color}" stop-opacity="${t.orb2.o2}"/>
      <stop offset="100%" stop-color="${t.orb2.color}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${p}-orb-3" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${t.orb3.color}" stop-opacity="${t.orb3.o1}"/>
      <stop offset="58%" stop-color="${t.orb3.color}" stop-opacity="${t.orb3.o2}"/>
      <stop offset="100%" stop-color="${t.orb3.color}" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="${p}-clip">
      <rect width="860" height="236" rx="20"/>
    </clipPath>
  </defs>
  <style>
    #${p} .orb-a { animation: ${p}-float-a 9s ease-in-out infinite; }
    #${p} .orb-b { animation: ${p}-float-b 11s ease-in-out infinite 1.1s; }
    #${p} .orb-c { animation: ${p}-float-c 13s ease-in-out infinite 0.6s; }
    #${p} .ring-a { animation: ${p}-ring 8s ease-in-out infinite; }
    #${p} .ring-b { animation: ${p}-ring 10s ease-in-out infinite 1.6s; }
    #${p} .stat-chip { animation: ${p}-chip 620ms ease-out both; }
    @keyframes ${p}-float-a { 0%,100% { transform: translate(0,0); opacity: .58; } 50% { transform: translate(26px,-18px); opacity: .85; } }
    @keyframes ${p}-float-b { 0%,100% { transform: translate(0,0); opacity: .42; } 50% { transform: translate(-22px,16px); opacity: .72; } }
    @keyframes ${p}-float-c { 0%,100% { transform: translate(0,0) scale(1); opacity: .34; } 50% { transform: translate(16px,-10px) scale(1.14); opacity: .60; } }
    @keyframes ${p}-ring { 0%,100% { opacity: .08; } 50% { opacity: .24; } }
    @keyframes ${p}-chip { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
    @media (prefers-reduced-motion: reduce) {
      #${p} * { animation: none !important; }
    }
  </style>
  <g id="${p}" clip-path="url(#${p}-clip)">
    <rect width="860" height="236" rx="20" fill="url(#${p}-bg)"/>
    <ellipse class="orb-a" cx="138" cy="44" rx="206" ry="110" fill="url(#${p}-orb-0)"/>
    <ellipse class="orb-b" cx="654" cy="52" rx="240" ry="102" fill="url(#${p}-orb-1)"/>
    <ellipse class="orb-c" cx="499" cy="212" rx="300" ry="82" fill="url(#${p}-orb-2)"/>
    <ellipse class="orb-b" cx="826" cy="188" rx="172" ry="100" fill="url(#${p}-orb-3)"/>
    <circle class="ring-a" cx="735" cy="74" r="20" fill="none" stroke="${t.ringStroke}" stroke-opacity="0.34"/>
    <circle class="ring-b" cx="735" cy="74" r="35" fill="none" stroke="${t.ringStroke}" stroke-opacity="0.20"/>
    <circle class="ring-a" cx="735" cy="74" r="55" fill="none" stroke="${t.ringStroke}" stroke-opacity="0.12"/>
    <g transform="rotate(-32 735 74)">
      <circle cx="770" cy="74" r="4" fill="${t.dotFill}"/>
    </g>
    <rect x="26" y="22" width="808" height="192" rx="20" fill="${t.panelFill}" stroke="${t.panelStroke}" stroke-opacity="${t.panelStrokeOpacity}"/>
    <text x="46" y="58" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif" font-size="27" font-weight="850" letter-spacing="-0.5" fill="${t.titleFill}">Profile Signal</text>
    <text x="48" y="80" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif" font-size="13" font-weight="650" letter-spacing="1.1" fill="${t.subtitleFill}">Live GitHub stats</text>
${cardsMarkup}
    <rect x="0.5" y="0.5" width="859" height="235" rx="19.5" fill="none" stroke="${t.outerStroke}" stroke-opacity="${t.outerStrokeOpacity}"/>
  </g>
</svg>
`;
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function renderStreakSvg(stats, mode) {
  const t = THEMES[mode];
  const s = t.streak;
  const p = s.idPrefix;
  const totalValue = formatNumber(stats.contributions);
  const currentValue = formatNumber(stats.streak.currentStreak);
  const longestValue = formatNumber(stats.streak.longestStreak);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="860" height="196" viewBox="0 0 860 196" role="img" aria-label="${USERNAME} GitHub Streak (${mode})">
  <defs>
    <linearGradient id="${p}-bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${t.bgStops[0]}"/>
      <stop offset="54%" stop-color="${t.bgStops[1]}"/>
      <stop offset="100%" stop-color="${t.bgStops[2]}"/>
    </linearGradient>
    <radialGradient id="${p}-orb-0" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${t.orb0.color}" stop-opacity="${t.orb0.o1}"/>
      <stop offset="58%" stop-color="${t.orb0.color}" stop-opacity="${t.orb0.o2}"/>
      <stop offset="100%" stop-color="${t.orb0.color}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${p}-orb-1" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${t.orb2.color}" stop-opacity="${t.orb2.o1}"/>
      <stop offset="58%" stop-color="${t.orb2.color}" stop-opacity="${t.orb2.o2}"/>
      <stop offset="100%" stop-color="${t.orb2.color}" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="${p}-clip">
      <rect width="860" height="196" rx="20"/>
    </clipPath>
  </defs>
  <style>
    #${p} .orb-a { animation: ${p}-float-a 10s ease-in-out infinite; }
    #${p} .orb-b { animation: ${p}-float-b 12s ease-in-out infinite 1s; }
    #${p} .streak-col { animation: ${p}-fade 620ms ease-out both; }
    @keyframes ${p}-float-a { 0%,100% { transform: translate(0,0); opacity: .55; } 50% { transform: translate(20px,-14px); opacity: .80; } }
    @keyframes ${p}-float-b { 0%,100% { transform: translate(0,0); opacity: .45; } 50% { transform: translate(-18px,12px); opacity: .70; } }
    @keyframes ${p}-fade { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
    @media (prefers-reduced-motion: reduce) {
      #${p} * { animation: none !important; }
    }
  </style>
  <g id="${p}" clip-path="url(#${p}-clip)">
    <rect width="860" height="196" rx="20" fill="url(#${p}-bg)"/>
    <ellipse class="orb-a" cx="160" cy="36" rx="210" ry="92" fill="url(#${p}-orb-0)"/>
    <ellipse class="orb-b" cx="700" cy="166" rx="240" ry="88" fill="url(#${p}-orb-1)"/>
    <rect x="26" y="20" width="808" height="156" rx="18" fill="${t.panelFill}" stroke="${t.panelStroke}" stroke-opacity="${t.panelStrokeOpacity}"/>
    <line x1="295" y1="42" x2="295" y2="154" stroke="${s.divider}" stroke-width="1"/>
    <line x1="565" y1="42" x2="565" y2="154" stroke="${s.divider}" stroke-width="1"/>

    <g class="streak-col" style="animation-delay:0ms">
      <text x="160" y="92" text-anchor="middle" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif" font-size="38" font-weight="900" letter-spacing="-0.8" fill="${s.totalColor}">${totalValue}</text>
      <text x="160" y="122" text-anchor="middle" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif" font-size="13" font-weight="700" letter-spacing="0.4" fill="${t.titleFill}">Total Contributions</text>
      <text x="160" y="144" text-anchor="middle" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif" font-size="12" font-weight="500" fill="${s.dateFill}">${escapeXml(stats.streak.totalRange)}</text>
    </g>

    <g class="streak-col" style="animation-delay:110ms">
      <circle cx="430" cy="76" r="38" fill="none" stroke="${s.ringAccent}" stroke-width="4" stroke-opacity="0.85"/>
      <path d="M430 30c-3 5-7 8-7 13a7 7 0 0 0 14 0c0-5-4-8-7-13zm0 17a3 3 0 0 1-3-3c0-2 2-3.5 3-5.5 1 2 3 3.5 3 5.5a3 3 0 0 1-3 3z" fill="${s.flameColor}"/>
      <text x="430" y="88" text-anchor="middle" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif" font-size="34" font-weight="900" letter-spacing="-0.6" fill="${s.currentColor}">${currentValue}</text>
      <text x="430" y="136" text-anchor="middle" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif" font-size="13" font-weight="700" letter-spacing="0.4" fill="${s.currentColor}">Current Streak</text>
      <text x="430" y="156" text-anchor="middle" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif" font-size="12" font-weight="500" fill="${s.dateFill}">${escapeXml(stats.streak.currentRange)}</text>
    </g>

    <g class="streak-col" style="animation-delay:220ms">
      <text x="700" y="92" text-anchor="middle" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif" font-size="38" font-weight="900" letter-spacing="-0.8" fill="${s.longestColor}">${longestValue}</text>
      <text x="700" y="122" text-anchor="middle" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif" font-size="13" font-weight="700" letter-spacing="0.4" fill="${t.titleFill}">Longest Streak</text>
      <text x="700" y="144" text-anchor="middle" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif" font-size="12" font-weight="500" fill="${s.dateFill}">${escapeXml(stats.streak.longestRange)}</text>
    </g>

    <rect x="0.5" y="0.5" width="859" height="195" rx="19.5" fill="none" stroke="${t.outerStroke}" stroke-opacity="${t.outerStrokeOpacity}"/>
  </g>
</svg>
`;
}

async function main() {
  const stats = await fetchStats(USERNAME);
  mkdirSync(ASSETS_DIR, { recursive: true });
  writeFileSync(resolve(ASSETS_DIR, 'stats-dark.svg'), renderSvg(stats, 'dark'), 'utf8');
  writeFileSync(resolve(ASSETS_DIR, 'stats-light.svg'), renderSvg(stats, 'light'), 'utf8');
  writeFileSync(resolve(ASSETS_DIR, 'streak-dark.svg'), renderStreakSvg(stats, 'dark'), 'utf8');
  writeFileSync(resolve(ASSETS_DIR, 'streak-light.svg'), renderStreakSvg(stats, 'light'), 'utf8');
  console.log(
    `Generated stats & streak SVGs for ${USERNAME}: Stars=${stats.stars}, Contributions=${stats.contributions}, Repos=${stats.repos}, Followers=${stats.followers}, CurrentStreak=${stats.streak.currentStreak} (${stats.streak.currentRange}), LongestStreak=${stats.streak.longestStreak} (${stats.streak.longestRange})`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
