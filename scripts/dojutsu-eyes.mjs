/**
 * Naruto Dojutsu Vector Artwork & Constant Idle Animations
 *
 * Every eye tier is centered around (0, 0) so CSS rotations and pulses stay
 * geometrically pinned inside GitHub README SVG <img> containers.
 */

const EYE_PATH_LEFT =
  'M -86,-4 C -48,-52 46,-50 86,2 C 48,48 -46,48 -86,-4 Z';
const EYE_PATH_RIGHT =
  'M 86,-4 C 48,-52 -46,-50 -86,2 C -48,48 46,48 86,-4 Z';

const UPPER_LID_LEFT = 'M -88,-5 C -48,-54 46,-52 88,2';
const LOWER_LID_LEFT = 'M -84,-3 C -45,48 48,48 86,2';
const UPPER_LID_RIGHT = 'M 88,-5 C 48,-54 -46,-52 -88,2';
const LOWER_LID_RIGHT = 'M 84,-3 C 45,48 -48,48 -86,2';

/**
 * Shared SVG <defs> for irises, sclera shading, glow filters, and eye clips.
 */
export function renderEyeDefs() {
  return `
    <radialGradient id="sclera-grad" cx="50%" cy="46%" r="58%">
      <stop offset="0%" stop-color="#f8fafc" />
      <stop offset="62%" stop-color="#e2e8f0" />
      <stop offset="88%" stop-color="#94a3b8" />
      <stop offset="100%" stop-color="#475569" />
    </radialGradient>

    <radialGradient id="iris-sharingan" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#ff5252" />
      <stop offset="45%" stop-color="#dc2626" />
      <stop offset="86%" stop-color="#7f1d1d" />
      <stop offset="100%" stop-color="#2b0505" />
    </radialGradient>

    <radialGradient id="iris-mangekyo" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#c80000" />
      <stop offset="58%" stop-color="#a80000" />
      <stop offset="90%" stop-color="#780000" />
      <stop offset="100%" stop-color="#4a0000" />
    </radialGradient>

    <linearGradient id="iris-rinnegan" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#8b6f93" />
      <stop offset="55%" stop-color="#9a87a3" />
      <stop offset="100%" stop-color="#9699a3" />
    </linearGradient>

    <radialGradient id="iris-sage" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#fef3a0" />
      <stop offset="42%" stop-color="#fde068" />
      <stop offset="74%" stop-color="#fbbf49" />
      <stop offset="100%" stop-color="#f58a24" />
    </radialGradient>

    <radialGradient id="iris-rinne-sharingan" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#660000" />
      <stop offset="24%" stop-color="#c80000" />
      <stop offset="72%" stop-color="#b40000" />
      <stop offset="100%" stop-color="#880000" />
    </radialGradient>

    <filter id="glow-red" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="4.5" result="blur" />
      <feMerge>
        <feMergeNode in="blur" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>

    <filter id="glow-purple" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="5" result="blur" />
      <feMerge>
        <feMergeNode in="blur" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>

    <filter id="glow-gold" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="5" result="blur" />
      <feMerge>
        <feMergeNode in="blur" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>

    <filter id="glow-soft" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="2.5" result="blur" />
      <feMerge>
        <feMergeNode in="blur" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>

    <clipPath id="eye-clip-left">
      <path d="${EYE_PATH_LEFT}" />
    </clipPath>

    <clipPath id="eye-clip-right">
      <path d="${EYE_PATH_RIGHT}" />
    </clipPath>
  `;
}

/**
 * Constant infinite CSS animations for every Dojutsu tier.
 */
export function renderIdleAnimationCss() {
  return `
    @keyframes spin-cw {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }
    @keyframes spin-ccw {
      from { transform: rotate(0deg); }
      to { transform: rotate(-360deg); }
    }
    @keyframes aura-breathe {
      0%, 100% { opacity: 0.70; transform: scale(0.97); }
      50% { opacity: 1; transform: scale(1.05); }
    }
    @keyframes rinne-pulse {
      0%, 100% { transform: scale(0.97); opacity: 0.88; }
      50% { transform: scale(1.04); opacity: 1; }
    }
    @keyframes rinne-wave {
      0% { transform: scale(0.45); opacity: 0.85; }
      100% { transform: scale(1.16); opacity: 0; }
    }
    @keyframes sage-aura {
      0%, 100% { opacity: 0.68; transform: scale(0.96); }
      50% { opacity: 1; transform: scale(1.08); }
    }
    @keyframes sage-pulse {
      0%, 100% { transform: scale(0.98); }
      50% { transform: scale(1.05); }
    }

    .idle-aura-breathe { transform-origin: 0px 0px; animation: aura-breathe 3s ease-in-out infinite; }
    .idle-tomoe-1 { transform-origin: 0px 0px; animation: spin-cw 9s linear infinite; }
    .idle-tomoe-2 { transform-origin: 0px 0px; animation: spin-cw 7.5s linear infinite; }
    .idle-tomoe-3 { transform-origin: 0px 0px; animation: spin-cw 6s linear infinite; }
    .idle-mangekyo { transform-origin: 0px 0px; animation: spin-cw 5s linear infinite; }
    .idle-ems-outer { transform-origin: 0px 0px; animation: spin-cw 5.5s linear infinite; }
    .idle-ems-inner { transform-origin: 0px 0px; animation: spin-ccw 7s linear infinite; }
    .idle-rinnegan-rings { transform-origin: 0px 0px; animation: rinne-pulse 3.2s ease-in-out infinite; }
    .idle-rinnegan-wave { transform-origin: 0px 0px; animation: rinne-wave 2.6s ease-out infinite; }
    .idle-sage-glow { transform-origin: 0px 0px; animation: sage-aura 2.8s ease-in-out infinite; }
    .idle-sage-cross { transform-origin: 0px 0px; animation: sage-pulse 2.4s ease-in-out infinite; }
    .idle-rs-inner { transform-origin: 0px 0px; animation: spin-cw 6s linear infinite; }
    .idle-rs-outer { transform-origin: 0px 0px; animation: spin-ccw 8.5s linear infinite; }
  `;
}

function renderTomoe(angleDeg, radius, scale = 1) {
  return `
    <g transform="rotate(${angleDeg}) translate(0, ${-radius}) scale(${scale})">
      <circle cx="0" cy="0" r="4.1" fill="#09090b" />
      <path d="M 1.2,-3.9 C 6.2,-3.2 7.8,2.2 4.6,5.2 C 4.2,2.2 2.4,0.8 -0.2,1.6 Z" fill="#09090b" />
    </g>
  `;
}

function renderSharinganTomoeTier(count, idleClass) {
  const step = 360 / count;
  const tomoeMarkup = Array.from({ length: count }, (_, idx) =>
    renderTomoe(idx * step, 21, 1)
  ).join('');

  return `
    <g>
      <circle class="idle-aura-breathe" cx="0" cy="0" r="39" fill="rgba(220,38,38,0.22)" filter="url(#glow-red)" />
      <circle cx="0" cy="0" r="36" fill="url(#iris-sharingan)" stroke="#1a0404" stroke-width="2" />
      <circle cx="0" cy="0" r="21" fill="none" stroke="#180404" stroke-width="1.2" opacity="0.72" />
      <g class="${idleClass}">
        ${tomoeMarkup}
      </g>
      <circle cx="0" cy="0" r="7.5" fill="#09090b" />
    </g>
  `;
}

function renderMangekyoBlades() {
  const blades = [0, 120, 240]
    .map(
      (deg) => `
      <g transform="rotate(${deg})">
        <path d="M -10.5,-0.9 C -11.5,-16 -5.5,-31.5 6.1,-34.7 C -1.5,-24.5 -1.0,-13.5 6.0,-8.6 L 0,0 Z" fill="#000000" />
      </g>
    `
    )
    .join('');

  return `
    ${blades}
    <circle cx="0" cy="0" r="10.6" fill="#000000" />
  `;
}

/**
 * Render vector artwork centered at (0, 0) for a given Dojutsu tier ID.
 */
export function renderEyeArtwork(tierId) {
  switch (tierId) {
    case '1-tomoe':
      return renderSharinganTomoeTier(1, 'idle-tomoe-1');

    case '2-tomoe':
      return renderSharinganTomoeTier(2, 'idle-tomoe-2');

    case '3-tomoe':
      return renderSharinganTomoeTier(3, 'idle-tomoe-3');

    case 'mangekyo':
      return `
        <g>
          <circle class="idle-aura-breathe" cx="0" cy="0" r="39" fill="rgba(220,38,38,0.28)" filter="url(#glow-red)" />
          <circle cx="0" cy="0" r="36" fill="url(#iris-mangekyo)" stroke="#000000" stroke-width="2.8" />
          <g class="idle-mangekyo">
            ${renderMangekyoBlades()}
            <circle cx="0" cy="0" r="5.0" fill="#b30000" />
          </g>
        </g>
      `;

    case 'ems': {
      const ovalPath =
        'M 0,-34.8 Q 12.6,-15 12.6,0 Q 12.6,15 0,34.8 Q -12.6,15 -12.6,0 Q -12.6,-15 0,-34.8 Z';
      const starFills = [0, 60, 120]
        .map((deg) => `<path d="${ovalPath}" transform="rotate(${deg})" fill="url(#iris-mangekyo)" />`)
        .join('');
      const starStrokes = [0, 60, 120]
        .map(
          (deg) =>
            `<path d="${ovalPath}" transform="rotate(${deg})" fill="none" stroke="#000000" stroke-width="1.6" />`
        )
        .join('');
      const innerBlades = [60, 180, 300]
        .map(
          (deg) =>
            `<path d="M -5.4,0 Q -4.6,-14 0,-26.5 Q 4.6,-14 5.4,0 Z" transform="rotate(${deg})" fill="#000000" />`
        )
        .join('');

      return `
        <g>
          <circle class="idle-aura-breathe" cx="0" cy="0" r="40" fill="rgba(244,63,94,0.30)" filter="url(#glow-red)" />
          <circle cx="0" cy="0" r="36" fill="#000000" />
          <g class="idle-ems-outer">
            ${starFills}
            ${starStrokes}
            ${innerBlades}
            <circle cx="0" cy="0" r="5.4" fill="#a80000" stroke="#000000" stroke-width="0.9" />
          </g>
        </g>
      `;
    }

    case 'rinnegan': {
      const ring1Tomoe = [0, 120, 240]
        .map((deg) => renderTomoe(deg, 6.8, 0.46))
        .join('');
      const ring2Tomoe = [60, 180, 300]
        .map((deg) => renderTomoe(deg, 12.6, 0.48))
        .join('');

      return `
        <g>
          <circle class="idle-aura-breathe" cx="0" cy="0" r="40" fill="rgba(167,139,250,0.30)" filter="url(#glow-purple)" />
          <circle cx="0" cy="0" r="36" fill="url(#iris-rinnegan)" />
          <g class="idle-rinnegan-rings">
            <circle cx="0" cy="0" r="6.8" fill="none" stroke="#000000" stroke-width="1.0" />
            <circle cx="0" cy="0" r="12.6" fill="none" stroke="#000000" stroke-width="1.05" />
            <circle cx="0" cy="0" r="18.2" fill="none" stroke="#000000" stroke-width="1.1" />
            <circle cx="0" cy="0" r="23.8" fill="none" stroke="#000000" stroke-width="1.15" />
            <circle cx="0" cy="0" r="29.4" fill="none" stroke="#000000" stroke-width="1.2" />
            <circle cx="0" cy="0" r="34.2" fill="none" stroke="#000000" stroke-width="1.25" />
            ${ring1Tomoe}
            ${ring2Tomoe}
            <circle cx="0" cy="0" r="2.2" fill="#000000" />
          </g>
          <circle class="idle-rinnegan-wave" cx="0" cy="0" r="30" fill="none" stroke="#ddd6fe" stroke-width="1.5" />
        </g>
      `;
    }

    case 'six-paths-sage':
      return `
        <g>
          <circle class="idle-sage-glow" cx="0" cy="0" r="41" fill="rgba(250,204,21,0.34)" filter="url(#glow-gold)" />
          <circle cx="0" cy="0" r="36" fill="url(#iris-sage)" stroke="#000000" stroke-width="2.6" />
          <g class="idle-sage-cross">
            <rect x="-18" y="-5.6" width="36" height="11.2" rx="5.6" fill="#000000" />
            <path d="M 0,-25.5 Q 3.2,-10 3.2,0 Q 3.2,10 0,25.5 Q -3.2,10 -3.2,0 Q -3.2,-10 0,-25.5 Z" fill="#000000" />
          </g>
        </g>
      `;

    case 'rinne-sharingan': {
      const ring1Tomoe = [0, 120, 240]
        .map((deg) => renderTomoe(deg, 12.2, 0.62))
        .join('');
      const ring2Tomoe = [60, 180, 300]
        .map((deg) => renderTomoe(deg, 21.0, 0.64))
        .join('');
      const ring3Tomoe = [0, 120, 240]
        .map((deg) => renderTomoe(deg, 29.6, 0.66))
        .join('');

      return `
        <g>
          <circle class="idle-aura-breathe" cx="0" cy="0" r="41" fill="rgba(220,38,38,0.34)" filter="url(#glow-red)" />
          <circle cx="0" cy="0" r="36" fill="url(#iris-rinne-sharingan)" />
          <circle cx="0" cy="0" r="12.2" fill="none" stroke="#000000" stroke-width="1.05" />
          <circle cx="0" cy="0" r="21.0" fill="none" stroke="#000000" stroke-width="1.1" />
          <circle cx="0" cy="0" r="29.6" fill="none" stroke="#000000" stroke-width="1.15" />
          <g class="idle-rs-inner">
            ${ring1Tomoe}
            ${ring3Tomoe}
          </g>
          <g class="idle-rs-outer">
            ${ring2Tomoe}
          </g>
          <circle cx="0" cy="0" r="3.6" fill="#000000" />
        </g>
      `;
    }

    default:
      throw new Error(`Unknown Dojutsu tier ID: ${tierId}`);
  }
}

/**
 * Wrap eye layers inside a stylized anime almond sclera, shading, and eyelids.
 */
export function renderEyeShell(side, innerLayersMarkup) {
  const isLeft = side === 'left';
  const eyePath = isLeft ? EYE_PATH_LEFT : EYE_PATH_RIGHT;
  const upperLid = isLeft ? UPPER_LID_LEFT : UPPER_LID_RIGHT;
  const lowerLid = isLeft ? LOWER_LID_LEFT : LOWER_LID_RIGHT;
  const clipId = isLeft ? 'eye-clip-left' : 'eye-clip-right';

  return `
    <g>
      <g clip-path="url(#${clipId})">
        <path d="${eyePath}" fill="url(#sclera-grad)" />
        ${innerLayersMarkup}
        <path d="${upperLid} L 92,-56 L -92,-56 Z" fill="#020617" opacity="0.22" />
        <ellipse cx="-14" cy="-14" rx="7.5" ry="3.4" transform="rotate(-24 -14 -14)" fill="#ffffff" opacity="0.30" />
      </g>
      <path d="${upperLid}" fill="none" stroke="#020617" stroke-width="5.5" stroke-linecap="round" />
      <path d="${lowerLid}" fill="none" stroke="#0f172a" stroke-width="2.6" stroke-linecap="round" />
    </g>
  `;
}
