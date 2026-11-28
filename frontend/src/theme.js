/**
 * Monochrome design tokens.
 *
 * One scale, pure greyscale — no hues anywhere. Meaning is carried by
 * weight, fill and contrast instead of colour, so the whole product reads
 * as a single calm black-and-white system.
 */

// ─── Greyscale ramp ───────────────────────────────────────────────────────────
export const grey = {
  0:   '#ffffff',
  25:  '#fdfcfb',
  50:  '#faf9f7',
  75:  '#f7f5f3',
  100: '#f2f0ed',
  150: '#eae7e3',
  200: '#e2deda',
  300: '#c7c2bc',
  400: '#98938d',
  500: '#6b6763',
  600: '#4a4744',
  700: '#2e2c2a',
  800: '#1d1b1a',
  900: '#131211',
  950: '#0b0a0a',
  1000:'#000000',
};

// ─── Semantic roles ───────────────────────────────────────────────────────────
export const c = {
  ink:        grey[900],   // primary text, primary buttons
  inkSoft:    grey[700],
  body:       grey[800],   // body copy
  muted:      grey[500],   // secondary copy
  faint:      grey[400],   // labels, placeholders
  line:       grey[200],   // borders
  lineSoft:   grey[150],
  surface:    grey[0],     // cards
  canvas:     grey[75],    // page background
  canvasAlt:  grey[100],
  onDark:     grey[0],
  onDarkSoft: 'rgba(255,255,255,0.62)',
  onDarkFaint:'rgba(255,255,255,0.38)',
};

// ─── Gradients — the signature: black fading into white, and back ─────────────
export const grad = {
  // Dark panel that lightens as it falls away
  inkDown:   'linear-gradient(160deg, #0b0a0a 0%, #1d1b1a 48%, #4a4744 100%)',
  // Hero: deep black on the left dissolving toward light grey
  inkAcross: 'linear-gradient(100deg, #0b0a0a 0%, #1a1817 42%, #3a3734 72%, #6b6763 100%)',
  // Inverse: paper that darkens downward
  paperDown: 'linear-gradient(180deg, #ffffff 0%, #f7f5f3 55%, #e2deda 100%)',
  // Sidebar rail
  rail:      'linear-gradient(185deg, #0b0a0a 0%, #181716 55%, #272523 100%)',
  // Call stage — vignette from near-black centre out to charcoal
  stage:     'radial-gradient(120% 90% at 50% 18%, #2b2927 0%, #131211 55%, #000000 100%)',
  // Soft white veil used to fade content edges into the page
  veilDown:  'linear-gradient(180deg, rgba(255,255,255,0) 0%, #ffffff 100%)',
  veilUp:    'linear-gradient(0deg, rgba(255,255,255,0) 0%, #ffffff 100%)',
  // Thin hairline that fades out at both ends
  hairline:  'linear-gradient(90deg, rgba(0,0,0,0) 0%, #c9c9c9 18%, #c9c9c9 82%, rgba(0,0,0,0) 100%)',
};

// ─── Elevation — soft, neutral, never coloured ────────────────────────────────
export const shadow = {
  sm: '0 1px 2px rgba(29,27,26,0.04), 0 1px 3px rgba(29,27,26,0.03)',
  md: '0 2px 10px rgba(29,27,26,0.05), 0 1px 3px rgba(29,27,26,0.04)',
  lg: '0 10px 34px rgba(29,27,26,0.09)',
  up: '0 -2px 14px rgba(29,27,26,0.05)',
};

// ─── Shape & type ─────────────────────────────────────────────────────────────
export const radius = { sm: 12, md: 16, lg: 22, xl: 28, pill: 999 };

/** Spacing scale — the main cure for "cramped". */
export const space = { xs: 6, sm: 10, md: 16, lg: 24, xl: 32, xxl: 44 };

/** Type scale. Body copy is 15px, not 13 — this is read on cheap phones. */
export const type = {
  display: { fontSize: 28, fontWeight: 800, letterSpacing: '-0.025em', lineHeight: 1.18 },
  title:   { fontSize: 20, fontWeight: 750, letterSpacing: '-0.015em', lineHeight: 1.3 },
  heading: { fontSize: 17, fontWeight: 700, letterSpacing: '-0.01em',  lineHeight: 1.35 },
  body:    { fontSize: 15, fontWeight: 450, lineHeight: 1.6 },
  small:   { fontSize: 13, fontWeight: 450, lineHeight: 1.5 },
  label:   { fontSize: 12, fontWeight: 650, letterSpacing: '0.02em' },
};

export const font = {
  stack: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
};

const theme = { grey, c, grad, shadow, radius, space, type, font };
export default theme;
