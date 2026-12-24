import React from 'react'

// =========================================================================
// REACTIVE — small runtime that adds: ripple coordinates, ticker bar,
// flash on value change, live dot, count-up entry, crosshair on charts,
// and a Theme switcher React component.
// =========================================================================

;(function () {
  // --- Ripple coords for buttons (CSS reads --rx-x / --rx-y) -------------
  const rippleSelectors = '.tab, .seg-btn, .year-seg-btn, .ctrl-btn, .preset-btn, .cur-btn, .year-chip, .swatch, .type-btn, .upload-btn, .rx-theme-card';
  document.addEventListener('mousedown', (e) => {
    const t = e.target.closest(rippleSelectors);
    if (!t) return;
    const r = t.getBoundingClientRect();
    t.style.setProperty('--rx-x', ((e.clientX - r.left) / r.width * 100) + '%');
    t.style.setProperty('--rx-y', ((e.clientY - r.top)  / r.height * 100) + '%');
  });

  // --- Entrada das linhas -------------------------------------------------
  // `pathLength=1` faz o traço de entrada (rx-draw) valer para qualquer linha
  // sem medir o comprimento dela, o que obrigava o navegador a refazer a página.
  const LINHA = '.chart-svg path[stroke]:not([stroke="transparent"]):not([stroke-dasharray])';
  const rootObs = new MutationObserver(muts => {
    for (const m of muts) for (const n of m.addedNodes) {
      if (n.nodeType !== 1 || n.closest('.ms-cursor, .hover-card')) continue;
      if (n.matches(LINHA)) n.setAttribute('pathLength', 1);
      if (!n.firstElementChild) continue;
      n.querySelectorAll(LINHA).forEach(p => p.setAttribute('pathLength', 1));
    }
  });
  const startObserver = () => {
    rootObs.observe(document.body, { childList: true, subtree: true });
  };
  if (document.body) startObserver();
  else document.addEventListener('DOMContentLoaded', startObserver);
})();

// =========================================================================
// THEMES list & React component (consumed by TweaksPanel)
// =========================================================================
const THEMES = {
  flux:      { name: 'Obsidian Flux', sub: 'Design base · Claro/Escuro', accent: 'oklch(0.82 0.18 155)' },
  refined:   { name: 'Refined',      sub: 'Linear · Vercel',         accent: 'oklch(0.82 0.18 155)' },
  terminal:  { name: 'Terminal',     sub: 'Bloomberg · Mono',        accent: 'oklch(0.86 0.20 95)'  },
  aurora:    { name: 'Aurora',       sub: 'Glass · Gradients',       accent: 'oklch(0.78 0.18 290)' },
  neon:      { name: 'Neon HUD',     sub: 'Cyber · Glow',            accent: 'oklch(0.85 0.20 195)' },
  brutalist: { name: 'Brutalist',    sub: 'Hard edge',               accent: 'oklch(0.88 0.22 95)'  },
  editorial: { name: 'Editorial',    sub: 'Display · Hierarchy',     accent: 'oklch(0.78 0.17 30)'  },
  ember:     { name: 'Ember',        sub: 'Laranja · Quente',        accent: 'oklch(0.76 0.20 45)'  },
};

// Mini SVG preview for each theme card
const ThemePreview = function ThemePreview({ theme }) {
  const t = THEMES[theme];
  const styles = {
    flux: {
      background: 'linear-gradient(135deg, #121316, #1f1f23)',
      accent: t.accent
    },
    refined: {
      background: 'linear-gradient(135deg, oklch(0.16 0.006 260), oklch(0.22 0.012 260))',
      accent: t.accent
    },
    terminal: {
      background: 'oklch(0.12 0.005 250)',
      accent: t.accent,
      pattern: 'repeating-linear-gradient(0deg, transparent 0 2px, oklch(1 0 0 / 0.04) 2px 3px)'
    },
    aurora: {
      background: 'radial-gradient(ellipse 80% 80% at 30% 0%, oklch(0.58 0.25 290 / 0.5), transparent), radial-gradient(ellipse 80% 60% at 80% 100%, oklch(0.62 0.22 200 / 0.4), transparent), oklch(0.14 0.02 280)',
      accent: t.accent
    },
    neon: {
      background: 'oklch(0.10 0.012 230)',
      accent: t.accent,
      pattern: 'repeating-linear-gradient(0deg, transparent 0 3px, oklch(1 0 0 / 0.03) 3px 4px)'
    },
    brutalist: {
      background: 'oklch(0.08 0 0)',
      accent: t.accent
    },
    editorial: {
      background: 'oklch(0.15 0.004 280)',
      accent: t.accent
    },
    ember: {
      background: 'radial-gradient(ellipse 80% 80% at 15% 0%, oklch(0.55 0.22 45 / 0.55), transparent), radial-gradient(ellipse 70% 60% at 85% 100%, oklch(0.50 0.18 30 / 0.40), transparent), oklch(0.13 0.018 45)',
      accent: t.accent
    }
  }[theme];
  return React.createElement('div', {
    className: 'rx-theme-preview',
    style: {
      background: styles.background,
      position: 'relative'
    }
  },
    styles.pattern && React.createElement('div', {
      style: { position: 'absolute', inset: 0, background: styles.pattern, pointerEvents: 'none' }
    }),
    React.createElement('div', {
      style: {
        position: 'absolute',
        bottom: 4,
        left: 6, right: 6,
        height: 3,
        background: theme === 'brutalist' ? styles.accent : `linear-gradient(90deg, transparent, ${styles.accent}, transparent)`,
        borderRadius: theme === 'brutalist' ? 0 : 2,
        boxShadow: theme === 'neon' ? `0 0 8px ${styles.accent}` : 'none'
      }
    }),
    React.createElement('div', {
      style: {
        position: 'absolute',
        top: 6, left: 6,
        width: 6, height: 6,
        borderRadius: theme === 'brutalist' ? 0 : '50%',
        background: styles.accent,
        boxShadow: theme === 'neon' ? `0 0 6px ${styles.accent}` : 'none'
      }
    })
  );
};

// Theme picker React component (used inside the TweaksPanel)
const ThemePicker = function ThemePicker({ value, onChange }) {
  return React.createElement('div', { className: 'rx-theme-grid' },
    Object.entries(THEMES).map(([k, t]) =>
      React.createElement('button', {
        key: k,
        className: `rx-theme-card ${value === k ? 'is-on' : ''}`,
        onClick: () => onChange(k)
      },
        React.createElement(ThemePreview, { theme: k }),
        React.createElement('div', null,
          React.createElement('div', { className: 'rx-theme-name' }, t.name),
          React.createElement('div', { className: 'rx-theme-sub' }, t.sub)
        )
      )
    )
  );
};

export { THEMES, ThemePreview, ThemePicker };
