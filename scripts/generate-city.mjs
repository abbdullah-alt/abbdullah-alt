/**
 * Contribution City SVG Generator
 *
 * Fetches a user's 53-week GitHub contribution calendar and renders an
 * isometric city skyline where each day is a lot or building whose height
 * and architectural tier scale with the number of commits made on that day.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const CANVAS_WIDTH = 920;
const CANVAS_HEIGHT = 425;
const ORIGIN_X = 128;
const ORIGIN_Y = 172;
const WEEK_DX = 14.0;
const WEEK_DY = 2.2;
const DAY_DX = -12.0;
const DAY_DY = 8.5;

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const THEMES = {
  dark: {
    bgStops: ['#0b0f17', '#0f172a', '#090d16'],
    cardStroke: '#1e293b',
    horizonStops: ['#0ea5e9', '#10b981', '#090d16'],
    horizonOpacities: [0.16, 0.06, 0],
    headerText: '#94a3b8',
    legendText: '#94a3b8',
    lotEmptyFill: '#111c2d',
    lotEmptyStroke: '#1e293b',
    lotLegendColor: '#1e293b',
    islandFront: '#0c1526',
    islandSide: '#080f1c',
    islandTop: '#0d172a',
    islandStroke: '#1e293b',
    islandRim: '#38bdf8',
    monthText: '#64748b',
    dividerStroke: '#1e293b',
    statsLabel: '#64748b',
    statsValue: '#e2e8f0',
    statsAccent: '#34d399',
    bldgStroke: '#0b1322',
    spireColor: '#a7f3d0',
    beaconColor: '#fbbf24',
    tiers: {
      1: {
        name: 'Low-rise',
        left: '#1e3a5f',
        right: '#132742',
        roof: '#38bdf8',
        roofStroke: '#7dd3fc',
        trim: '#0284c7',
        windowColors: ['#7dd3fc', '#bae6fd', '#fde68a'],
      },
      2: {
        name: 'Mid-rise',
        left: '#155e75',
        right: '#0e4152',
        roof: '#22d3ee',
        roofStroke: '#67e8f9',
        trim: '#06b6d4',
        windowColors: ['#67e8f9', '#fde68a', '#bae6fd'],
      },
      3: {
        name: 'High-rise',
        left: '#0f766e',
        right: '#0a4f4a',
        roof: '#2dd4bf',
        roofStroke: '#99f6e4',
        trim: '#14b8a6',
        windowColors: ['#99f6e4', '#fde68a', '#7dd3fc'],
      },
      4: {
        name: 'Skyscraper',
        left: '#047857',
        right: '#064e3b',
        roof: '#34d399',
        roofStroke: '#a7f3d0',
        trim: '#fbbf24',
        windowColors: ['#fde68a', '#6ee7b7', '#7dd3fc'],
      },
    },
  },
  light: {
    bgStops: ['#f0f9ff', '#e0f2fe', '#f8fafc'],
    cardStroke: '#cbd5e1',
    horizonStops: ['#38bdf8', '#10b981', '#f8fafc'],
    horizonOpacities: [0.18, 0.08, 0],
    headerText: '#334155',
    legendText: '#475569',
    lotEmptyFill: '#e2e8f0',
    lotEmptyStroke: '#cbd5e1',
    lotLegendColor: '#cbd5e1',
    islandFront: '#cbd5e1',
    islandSide: '#94a3b8',
    islandTop: '#f1f5f9',
    islandStroke: '#cbd5e1',
    islandRim: '#0284c7',
    monthText: '#475569',
    dividerStroke: '#cbd5e1',
    statsLabel: '#475569',
    statsValue: '#0f172a',
    statsAccent: '#059669',
    bldgStroke: '#1e293b',
    spireColor: '#047857',
    beaconColor: '#f59e0b',
    tiers: {
      1: {
        name: 'Low-rise',
        left: '#38bdf8',
        right: '#0284c7',
        roof: '#7dd3fc',
        roofStroke: '#0369a1',
        trim: '#0284c7',
        windowColors: ['#f8fafc', '#fef08a', '#e0f2fe'],
      },
      2: {
        name: 'Mid-rise',
        left: '#22d3ee',
        right: '#0891b2',
        roof: '#67e8f9',
        roofStroke: '#0e7490',
        trim: '#06b6d4',
        windowColors: ['#f8fafc', '#fef08a', '#cffafe'],
      },
      3: {
        name: 'High-rise',
        left: '#2dd4bf',
        right: '#0d9488',
        roof: '#5eead4',
        roofStroke: '#0f766e',
        trim: '#14b8a6',
        windowColors: ['#f8fafc', '#fef08a', '#ccfbf1'],
      },
      4: {
        name: 'Skyscraper',
        left: '#34d399',
        right: '#059669',
        roof: '#6ee7b7',
        roofStroke: '#047857',
        trim: '#f59e0b',
        windowColors: ['#fef08a', '#ffffff', '#d1fae5'],
      },
    },
  },
};

function parseArgs(argv) {
  const args = {
    username: 'abbdullah-alt',
    output: 'contribution-city.svg',
    theme: 'dark',
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--username' && argv[i + 1]) {
      args.username = argv[++i];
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

function fmt(n) {
  return Number(n.toFixed(1));
}

function pts(points) {
  return points.map(([x, y]) => `${fmt(x)},${fmt(y)}`).join(' ');
}

function project(w, d, z = 0) {
  return [
    ORIGIN_X + w * WEEK_DX + d * DAY_DX,
    ORIGIN_Y + w * WEEK_DY + d * DAY_DY - z,
  ];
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

async function fetchContributionCalendar(username) {
  const query = `
    query($login: String!) {
      user(login: $login) {
        contributionsCollection {
          contributionCalendar {
            totalContributions
            weeks {
              contributionDays {
                date
                contributionCount
                weekday
              }
            }
          }
        }
      }
    }
  `;

  let payload = null;
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;

  if (token) {
    const res = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'User-Agent': 'abbdullah-alt-city-generator',
      },
      body: JSON.stringify({ query, variables: { login: username } }),
    });
    if (!res.ok) {
      throw new Error(`GitHub GraphQL API failed with HTTP ${res.status}`);
    }
    payload = await res.json();
  } else {
    let lastErr = null;
    for (const ghBin of resolveGhCandidates()) {
      try {
        const raw = execFileSync(
          ghBin,
          ['api', 'graphql', '-f', `query=${query}`, '-f', `login=${username}`],
          { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
        );
        payload = JSON.parse(raw);
        break;
      } catch (err) {
        lastErr = err;
      }
    }
    if (!payload) {
      throw new Error(
        `Unable to fetch GitHub GraphQL calendar (no GITHUB_TOKEN and gh failed): ${lastErr?.message ?? 'unknown error'}`
      );
    }
  }

  if (payload.errors?.length) {
    throw new Error(`GitHub GraphQL error: ${payload.errors[0].message}`);
  }

  const calendar = payload.data?.user?.contributionsCollection?.contributionCalendar;
  if (!calendar || !Array.isArray(calendar.weeks)) {
    throw new Error('GitHub GraphQL response did not return contributionCalendar.');
  }

  return calendar;
}

function computeStats(calendar) {
  const days = calendar.weeks
    .flatMap((w) => w.contributionDays || [])
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date));

  let activeDays = 0;
  let maxCount = 0;
  let maxDate = '';
  let bestStreak = 0;
  let running = 0;

  for (const day of days) {
    const count = Number(day.contributionCount) || 0;
    if (count > 0) {
      activeDays += 1;
      running += 1;
      if (running > bestStreak) {
        bestStreak = running;
      }
      if (count > maxCount) {
        maxCount = count;
        maxDate = day.date;
      }
    } else {
      running = 0;
    }
  }

  // Current streak: consecutive active days ending at the latest day (or yesterday if today is 0).
  let currentStreak = 0;
  if (days.length > 0) {
    let idx = days.length - 1;
    if ((Number(days[idx].contributionCount) || 0) === 0) {
      idx -= 1;
    }
    while (idx >= 0 && (Number(days[idx].contributionCount) || 0) > 0) {
      currentStreak += 1;
      idx -= 1;
    }
  }

  return {
    totalContributions: Number(calendar.totalContributions) || 0,
    activeDays,
    maxCount,
    maxDate,
    currentStreak,
    bestStreak,
  };
}

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function bilerp(p00, p10, p11, p01, u, v) {
  const x =
    (1 - u) * (1 - v) * p00[0] +
    u * (1 - v) * p10[0] +
    u * v * p11[0] +
    (1 - u) * v * p01[0];
  const y =
    (1 - u) * (1 - v) * p00[1] +
    u * (1 - v) * p10[1] +
    u * v * p11[1] +
    (1 - u) * v * p01[1];
  return [x, y];
}

function renderFaceWindows(p00, p10, p11, p01, height, dateKey, faceId, palette) {
  const floors = Math.max(1, Math.floor((height - 6) / 8));
  const cols = 2;
  const out = [];

  for (let f = 0; f < floors; f += 1) {
    const v0 = (f * 8 + 4) / height;
    const v1 = (f * 8 + 8) / height;
    if (v1 > 0.94) continue;

    for (let c = 0; c < cols; c += 1) {
      const seed = hashSeed(`${dateKey}:${faceId}:${f}:${c}`);
      if (seed % 10 < 3) continue; // ~70% lit windows

      const u0 = c === 0 ? 0.18 : 0.56;
      const u1 = c === 0 ? 0.42 : 0.80;
      const color = palette.windowColors[seed % palette.windowColors.length];
      const opacity = (0.62 + ((seed >> 4) % 35) / 100).toFixed(2);

      const q00 = bilerp(p00, p10, p11, p01, u0, v0);
      const q10 = bilerp(p00, p10, p11, p01, u1, v0);
      const q11 = bilerp(p00, p10, p11, p01, u1, v1);
      const q01 = bilerp(p00, p10, p11, p01, u0, v1);

      const flickerMod = seed % 12;
      const flickerCls =
        flickerMod === 0
          ? ' class="win-f1"'
          : flickerMod === 4
          ? ' class="win-f2"'
          : flickerMod === 8
          ? ' class="win-f3"'
          : '';

      out.push(
        `<polygon${flickerCls} points="${pts([q00, q10, q11, q01])}" fill="${color}" fill-opacity="${opacity}" />`
      );
    }
  }

  return out.join('');
}

function renderIsoBox(w0, w1, d0, d1, z0, z1, palette, dateKey, withWindows, bldgStroke = '#0b1322') {
  const nw = project(w0, d0, z0);
  const ne = project(w1, d0, z0);
  const se = project(w1, d1, z0);
  const sw = project(w0, d1, z0);

  const nwt = project(w0, d0, z1);
  const net = project(w1, d0, z1);
  const set = project(w1, d1, z1);
  const swt = project(w0, d1, z1);

  const height = z1 - z0;
  const parts = [
    `<polygon points="${pts([sw, se, set, swt])}" fill="${palette.left}" stroke="${bldgStroke}" stroke-width="0.6" stroke-linejoin="round" />`,
    `<polygon points="${pts([se, ne, net, set])}" fill="${palette.right}" stroke="${bldgStroke}" stroke-width="0.6" stroke-linejoin="round" />`,
    `<polygon points="${pts([nwt, net, set, swt])}" fill="${palette.roof}" stroke="${palette.roofStroke}" stroke-width="0.6" stroke-linejoin="round" />`,
  ];

  if (withWindows && height >= 14) {
    parts.push(renderFaceWindows(sw, se, set, swt, height, dateKey, 'L', palette));
    parts.push(renderFaceWindows(se, ne, net, set, height, dateKey, 'R', palette));
  }

  return parts.join('');
}

function renderBuilding(w, d, day, scaleMax, themeCfg) {
  const count = Number(day.contributionCount) || 0;
  const g = 0.14;
  const w0 = w + g;
  const w1 = w + 1 - g;
  const d0 = d + g;
  const d1 = d + 1 - g;

  if (count <= 0) {
    const n = project(w0, d0, 0);
    const e = project(w1, d0, 0);
    const s = project(w1, d1, 0);
    const west = project(w0, d1, 0);
    return `<polygon points="${pts([n, e, s, west])}" fill="${themeCfg.lotEmptyFill}" stroke="${themeCfg.lotEmptyStroke}" stroke-width="0.6" />`;
  }

  const ratio = Math.min(1, count / scaleMax);
  const tier = count >= 18 ? 4 : count >= 10 ? 3 : count >= 4 ? 2 : 1;
  const rawHeight = Math.round(16 + 96 * Math.pow(ratio, 0.72));
  const height = tier === 4 ? Math.max(76, rawHeight) : rawHeight;
  const palette = themeCfg.tiers[tier];

  const parts = [
    renderIsoBox(w0, w1, d0, d1, 0, height, palette, day.date, true, themeCfg.bldgStroke),
  ];

  if (tier === 2) {
    // Mid-rise rooftop mechanical penthouse
    parts.push(renderIsoBox(w + 0.30, w + 0.70, d + 0.30, d + 0.70, height, height + 6, palette, day.date, false, themeCfg.bldgStroke));
  } else if (tier === 3) {
    // High-rise setback crown
    parts.push(renderIsoBox(w + 0.25, w + 0.75, d + 0.25, d + 0.75, height, height + 9, palette, day.date, false, themeCfg.bldgStroke));
  } else if (tier === 4) {
    // Skyscraper stepped crown + spire + pulsing beacon
    parts.push(renderIsoBox(w + 0.24, w + 0.76, d + 0.24, d + 0.76, height, height + 10, palette, day.date, false, themeCfg.bldgStroke));
    parts.push(renderIsoBox(w + 0.37, w + 0.63, d + 0.37, d + 0.63, height + 10, height + 17, palette, day.date, false, themeCfg.bldgStroke));
    const spireBase = project(w + 0.5, d + 0.5, height + 17);
    const spireTip = project(w + 0.5, d + 0.5, height + 29);
    parts.push(
      `<line x1="${fmt(spireBase[0])}" y1="${fmt(spireBase[1])}" x2="${fmt(spireTip[0])}" y2="${fmt(spireTip[1])}" stroke="${themeCfg.spireColor}" stroke-width="1.3" stroke-linecap="round" />`
    );
    parts.push(
      `<circle class="beacon-ring" cx="${fmt(spireTip[0])}" cy="${fmt(spireTip[1])}" r="4.5" fill="none" stroke="${themeCfg.beaconColor}" stroke-width="1" />`
    );
    parts.push(
      `<circle class="beacon" cx="${fmt(spireTip[0])}" cy="${fmt(spireTip[1])}" r="2.2" fill="${themeCfg.beaconColor}" />`
    );
  }

  const delay = (w * 0.025 + d * 0.04).toFixed(2);
  return `<g class="bldg" style="animation-delay: ${delay}s"><title>${escapeXml(`${day.date}: ${count} contribution${count === 1 ? '' : 's'}`)}</title>${parts.join('')}</g>`;
}

function renderIslandPlatform(numWeeks, themeCfg) {
  const pad = 0.35;
  const wMin = -pad;
  const wMax = numWeeks + pad;
  const dMin = -pad;
  const dMax = 7 + pad;
  const depth = 11;

  const nw = project(wMin, dMin, 0);
  const ne = project(wMax, dMin, 0);
  const se = project(wMax, dMax, 0);
  const sw = project(wMin, dMax, 0);

  const seb = project(wMax, dMax, -depth);
  const swb = project(wMin, dMax, -depth);
  const neb = project(wMax, dMin, -depth);

  return `
    <g>
      <polygon points="${pts([sw, se, seb, swb])}" fill="${themeCfg.islandFront}" stroke="${themeCfg.islandStroke}" stroke-width="1" />
      <polygon points="${pts([se, ne, neb, seb])}" fill="${themeCfg.islandSide}" stroke="${themeCfg.islandStroke}" stroke-width="1" />
      <polygon points="${pts([nw, ne, se, sw])}" fill="${themeCfg.islandTop}" stroke="${themeCfg.islandStroke}" stroke-width="1" />
      <polyline points="${pts([sw, se, ne])}" fill="none" stroke="${themeCfg.islandRim}" stroke-opacity="0.35" stroke-width="1.2" />
    </g>
  `;
}

function renderMonthLabels(weeks, themeCfg) {
  const labels = [];
  let lastMonth = -1;
  let lastLabelX = -999;

  for (let w = 0; w < weeks.length; w += 1) {
    const firstDay = weeks[w]?.contributionDays?.[0];
    if (!firstDay?.date) continue;
    const monthIdx = Number(firstDay.date.slice(5, 7)) - 1;
    if (monthIdx !== lastMonth) {
      const [x, y] = project(w + 0.5, -0.55, 0);
      if (x - lastLabelX >= 36) {
        labels.push(
          `<text x="${fmt(x)}" y="${fmt(y)}" text-anchor="middle" fill="${themeCfg.monthText}" font-size="9.5" font-weight="600" font-family="'Segoe UI', system-ui, -apple-system, sans-serif">${MONTH_NAMES[monthIdx]}</text>`
        );
        lastLabelX = x;
      }
      lastMonth = monthIdx;
    }
  }

  return labels.join('');
}

function renderDriftingClouds(theme) {
  const cloudSpecs =
    theme === 'light'
      ? [
          { cls: 'cloud-1', y: 52, scale: 1.0, fill: '#ffffff', opacity: '0.86' },
          { cls: 'cloud-2', y: 42, scale: 1.15, fill: '#ffffff', opacity: '0.78' },
          { cls: 'cloud-3', y: 74, scale: 0.85, fill: '#ffffff', opacity: '0.72' },
          { cls: 'cloud-4', y: 60, scale: 1.05, fill: '#ffffff', opacity: '0.82' },
          { cls: 'cloud-5', y: 88, scale: 0.78, fill: '#ffffff', opacity: '0.68' },
        ]
      : [
          { cls: 'cloud-1', y: 52, scale: 1.0, fill: '#1e293b', opacity: '0.48' },
          { cls: 'cloud-2', y: 42, scale: 1.15, fill: '#334155', opacity: '0.38' },
          { cls: 'cloud-3', y: 76, scale: 0.85, fill: '#1e293b', opacity: '0.42' },
          { cls: 'cloud-4', y: 60, scale: 1.05, fill: '#334155', opacity: '0.34' },
          { cls: 'cloud-5', y: 90, scale: 0.78, fill: '#1e293b', opacity: '0.32' },
        ];

  return cloudSpecs
    .map(
      (c) => `
      <g class="${c.cls}">
        <g transform="translate(0, ${c.y}) scale(${c.scale})" fill="${c.fill}" fill-opacity="${c.opacity}">
          <ellipse cx="0" cy="0" rx="30" ry="8.5" />
          <ellipse cx="18" cy="-4" rx="20" ry="7.5" />
          <ellipse cx="-16" cy="-2" rx="18" ry="6.5" />
        </g>
      </g>`
    )
    .join('');
}

function renderSkyBackdrop(theme) {
  const clouds = renderDriftingClouds(theme);

  if (theme === 'light') {
    const sun = `
      <g transform="translate(838, 62)">
        <circle class="celestial-pulse" cx="0" cy="0" r="22" fill="#fde047" />
        <circle cx="0" cy="0" r="12" fill="#facc15" />
      </g>
    `;
    return `${clouds}${sun}`;
  }
  const starCoords = [
    [52, 42, 1.0, 'star-b'],
    [68, 56, 1.1, 'star-a'],
    [118, 84, 0.9, 'star-c'],
    [142, 42, 0.9, 'star-b'],
    [188, 36, 1.1, 'star-a'],
    [224, 68, 1.2, 'star-a'],
    [282, 54, 0.8, 'star-c'],
    [315, 48, 0.8, 'star-c'],
    [376, 38, 1.1, 'star-a'],
    [412, 62, 1.0, 'star-b'],
    [474, 46, 0.9, 'star-c'],
    [520, 44, 1.2, 'star-a'],
    [618, 66, 0.9, 'star-c'],
    [712, 49, 1.1, 'star-b'],
    [846, 86, 1.0, 'star-a'],
    [878, 134, 0.8, 'star-c'],
  ];

  const stars = starCoords
    .map(
      ([x, y, r, cls]) =>
        `<circle class="${cls}" cx="${x}" cy="${y}" r="${r}" fill="#e2e8f0" />`
    )
    .join('');

  // Crescent moon in upper right sky
  const moon = `
    <g transform="translate(838, 62)">
      <circle class="celestial-pulse" cx="0" cy="0" r="16" fill="#fde68a" />
      <path d="M 3,-9 A 9.5,9.5 0 1,0 10,6 A 7.5,7.5 0 1,1 3,-9 Z" fill="#fef08a" fill-opacity="0.88" />
    </g>
  `;

  const meteors = [
    { cls: 'shoot-1', x1: 120, y1: 28, x2: 158, y2: 40, r: 1.7 },
    { cls: 'shoot-2', x1: 340, y1: 24, x2: 382, y2: 37, r: 1.8 },
    { cls: 'shoot-3', x1: 560, y1: 32, x2: 594, y2: 43, r: 1.5 },
    { cls: 'shoot-4', x1: 220, y1: 52, x2: 256, y2: 65, r: 1.6 },
    { cls: 'shoot-5', x1: 690, y1: 26, x2: 728, y2: 39, r: 1.7 },
  ];

  const shootingStars = meteors
    .map(
      (m) => `
      <g class="${m.cls}">
        <line x1="${m.x1}" y1="${m.y1}" x2="${m.x2}" y2="${m.y2}" stroke="url(#meteor-tail)" stroke-width="1.6" stroke-linecap="round" />
        <circle cx="${m.x2}" cy="${m.y2}" r="${m.r}" fill="#f8fafc" />
      </g>`
    )
    .join('');

  return `${stars}${clouds}${shootingStars}${moon}`;
}

function renderLegend(themeCfg) {
  const items = [
    { label: 'Lot', color: themeCfg.lotLegendColor },
    { label: 'Low', color: themeCfg.tiers[1].roof },
    { label: 'Mid', color: themeCfg.tiers[2].roof },
    { label: 'High', color: themeCfg.tiers[3].roof },
    { label: 'Skyscraper', color: themeCfg.tiers[4].roof },
  ];

  let cursorX = 630;
  return items
    .map((item) => {
      const swatch = `<rect x="${cursorX}" y="22" width="9" height="9" rx="2" fill="${item.color}" />`;
      const text = `<text x="${cursorX + 13}" y="30" fill="${themeCfg.legendText}" font-size="10" font-weight="600" font-family="'Segoe UI', system-ui, -apple-system, sans-serif">${item.label}</text>`;
      cursorX += item.label.length * 6 + 24;
      return `${swatch}${text}`;
    })
    .join('');
}

export function generateCitySvg(username, calendar, stats, theme = 'dark') {
  const themeCfg = THEMES[theme] || THEMES.dark;
  const safeUser = escapeXml(username);
  const weeks = calendar.weeks || [];
  const scaleMax = Math.max(stats.maxCount, 10);

  const buildings = [];
  for (let w = 0; w < weeks.length; w += 1) {
    const weekDays = weeks[w]?.contributionDays || [];
    for (let d = 0; d < weekDays.length; d += 1) {
      buildings.push(renderBuilding(w, d, weekDays[d], scaleMax, themeCfg));
    }
  }

  const statsColumns = [
    { label: 'CONTRIBUTIONS', value: stats.totalContributions, accent: false },
    { label: 'ACTIVE DAYS', value: stats.activeDays, accent: false },
    { label: 'TALLEST TOWER', value: `${stats.maxCount} commits`, accent: true },
    { label: 'CURRENT STREAK', value: `${stats.currentStreak}d`, accent: false },
    { label: 'BEST STREAK', value: `${stats.bestStreak}d`, accent: false },
  ];

  const statsMarkup = statsColumns
    .map((col, idx) => {
      const x = 92 + idx * 184;
      return `
        <g>
          <text x="${x}" y="384" text-anchor="middle" fill="${themeCfg.statsLabel}" font-size="10" font-weight="700" letter-spacing="1.1" font-family="'Segoe UI', system-ui, -apple-system, sans-serif">
            ${col.label}
          </text>
          <text x="${x}" y="406" text-anchor="middle" fill="${col.accent ? themeCfg.statsAccent : themeCfg.statsValue}" font-size="16" font-weight="800" font-family="'Segoe UI', system-ui, -apple-system, sans-serif">
            ${escapeXml(col.value)}
          </text>
        </g>
      `;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CANVAS_WIDTH} ${CANVAS_HEIGHT}" width="${CANVAS_WIDTH}" height="${CANVAS_HEIGHT}" role="img" aria-label="Contribution City for ${safeUser}: ${stats.totalContributions} contributions">
  <defs>
    <linearGradient id="city-bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${themeCfg.bgStops[0]}" />
      <stop offset="55%" stop-color="${themeCfg.bgStops[1]}" />
      <stop offset="100%" stop-color="${themeCfg.bgStops[2]}" />
    </linearGradient>
    <radialGradient id="city-horizon" cx="50%" cy="48%" r="52%">
      <stop offset="0%" stop-color="${themeCfg.horizonStops[0]}" stop-opacity="${themeCfg.horizonOpacities[0]}" />
      <stop offset="60%" stop-color="${themeCfg.horizonStops[1]}" stop-opacity="${themeCfg.horizonOpacities[1]}" />
      <stop offset="100%" stop-color="${themeCfg.horizonStops[2]}" stop-opacity="${themeCfg.horizonOpacities[2]}" />
    </radialGradient>
    <clipPath id="card-clip">
      <rect x="2" y="2" width="${CANVAS_WIDTH - 4}" height="${CANVAS_HEIGHT - 4}" rx="17" />
    </clipPath>
    <linearGradient id="meteor-tail" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#bae6fd" stop-opacity="0" />
      <stop offset="70%" stop-color="#7dd3fc" stop-opacity="0.7" />
      <stop offset="100%" stop-color="#f8fafc" stop-opacity="1" />
    </linearGradient>
  </defs>

  <style><![CDATA[
    @keyframes bldg-rise {
      0% { opacity: 0; transform: translateY(16px); }
      100% { opacity: 1; transform: translateY(0); }
    }
    @keyframes win-flicker {
      0%, 100% { fill-opacity: 0.9; }
      50% { fill-opacity: 0.32; }
    }
    @keyframes cloud-glide {
      from { transform: translateX(-110px); }
      to { transform: translateX(1030px); }
    }
    @keyframes celestial-pulse {
      0%, 100% { opacity: 0.22; }
      50% { opacity: 0.45; }
    }
    @keyframes shoot-fast {
      0%, 80% { opacity: 0; transform: translate(0, 0); }
      84% { opacity: 0.95; }
      94% { opacity: 0; transform: translate(115px, 36px); }
      100% { opacity: 0; transform: translate(115px, 36px); }
    }
    @keyframes shoot-long {
      0%, 76% { opacity: 0; transform: translate(0, 0); }
      81% { opacity: 0.95; }
      93% { opacity: 0; transform: translate(150px, 46px); }
      100% { opacity: 0; transform: translate(150px, 46px); }
    }
    @keyframes shoot-steep {
      0%, 82% { opacity: 0; transform: translate(0, 0); }
      86% { opacity: 0.92; }
      96% { opacity: 0; transform: translate(96px, 42px); }
      100% { opacity: 0; transform: translate(96px, 42px); }
    }
    @keyframes twinkle {
      0%, 100% { opacity: 0.28; }
      50% { opacity: 0.92; }
    }
    @keyframes beacon-pulse {
      0%, 100% { opacity: 0.35; }
      50% { opacity: 1; }
    }
    @keyframes beacon-ring-pulse {
      0% { opacity: 0.85; transform: scale(0.5); }
      100% { opacity: 0; transform: scale(1.7); }
    }
    .bldg { animation: bldg-rise 0.65s cubic-bezier(0.22, 1, 0.36, 1) both; }
    .win-f1 { animation: win-flicker 4.2s ease-in-out infinite; }
    .win-f2 { animation: win-flicker 5.7s ease-in-out 0.9s infinite; }
    .win-f3 { animation: win-flicker 7.1s ease-in-out 1.8s infinite; }
    .cloud-1 { animation: cloud-glide 36s linear -6s infinite; }
    .cloud-2 { animation: cloud-glide 48s linear -24s infinite; }
    .cloud-3 { animation: cloud-glide 62s linear -41s infinite; }
    .cloud-4 { animation: cloud-glide 42s linear -15s infinite; }
    .cloud-5 { animation: cloud-glide 54s linear -33s infinite; }
    .celestial-pulse { animation: celestial-pulse 4.5s ease-in-out infinite; }
    .shoot-1 { animation: shoot-fast 6.2s linear 0.4s infinite; }
    .shoot-2 { animation: shoot-long 8.5s linear 2.7s infinite; }
    .shoot-3 { animation: shoot-steep 10.4s linear 5.1s infinite; }
    .shoot-4 { animation: shoot-fast 7.8s linear 1.6s infinite; }
    .shoot-5 { animation: shoot-long 12.1s linear 7.3s infinite; }
    .star-a { animation: twinkle 3.6s ease-in-out infinite; }
    .star-b { animation: twinkle 4.8s ease-in-out 1.1s infinite; }
    .star-c { animation: twinkle 5.4s ease-in-out 2.2s infinite; }
    .beacon { animation: beacon-pulse 1.8s ease-in-out infinite; }
    .beacon-ring { transform-box: fill-box; transform-origin: center; animation: beacon-ring-pulse 1.8s ease-out infinite; }
  ]]></style>

  <!-- Card Frame -->
  <rect x="1" y="1" width="${CANVAS_WIDTH - 2}" height="${CANVAS_HEIGHT - 2}" rx="18" fill="url(#city-bg)" stroke="${themeCfg.cardStroke}" stroke-width="1.5" />
  <ellipse cx="460" cy="210" rx="410" ry="135" fill="url(#city-horizon)" />

  <!-- Corner Accents -->
  <path d="M 18,32 L 18,18 L 32,18" fill="none" stroke="${themeCfg.islandRim}" stroke-width="2" stroke-opacity="0.6" stroke-linecap="round" />
  <path d="M 888,18 L 902,18 L 902,32" fill="none" stroke="${themeCfg.statsAccent}" stroke-width="2" stroke-opacity="0.6" stroke-linecap="round" />

  <!-- Sky & Header -->
  <g clip-path="url(#card-clip)">${renderSkyBackdrop(theme)}</g>
  <text x="36" y="30" text-anchor="start" fill="${themeCfg.headerText}" font-size="10.5" font-weight="700" letter-spacing="1.8" font-family="'Segoe UI', system-ui, -apple-system, sans-serif">
    CONTRIBUTION CITY · @${safeUser.toUpperCase()}
  </text>
  ${renderLegend(themeCfg)}

  <!-- Isometric City -->
  ${renderIslandPlatform(weeks.length, themeCfg)}
  ${renderMonthLabels(weeks, themeCfg)}
  <g>
    ${buildings.join('')}
  </g>

  <!-- Bottom Stats Strip -->
  <line x1="28" y1="364" x2="892" y2="364" stroke="${themeCfg.dividerStroke}" stroke-width="1" />
  ${statsMarkup}
</svg>
`;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const calendar = await fetchContributionCalendar(args.username);
  const stats = computeStats(calendar);
  const svg = generateCitySvg(args.username, calendar, stats, args.theme);

  const outPath = path.resolve(process.cwd(), args.output);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, svg, 'utf8');

  console.log(
    `Generated ${outPath} for @${args.username}: ` +
      `total=${stats.totalContributions}, activeDays=${stats.activeDays}, ` +
      `max=${stats.maxCount} (${stats.maxDate || 'n/a'}), ` +
      `currentStreak=${stats.currentStreak}d, bestStreak=${stats.bestStreak}d`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
