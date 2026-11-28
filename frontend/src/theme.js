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
  25:  '#fcfcfc',
  50:  '#fafafa',
  75:  '#f5f5f5',
  100: '#f2f2f2',
  150: '#eaeaea',
  200: '#e4e4e4',
  300: '#c9c9c9',
  400: '#9a9a9a',
  500: '#6b6b6b',
  600: '#4a4a4a',
  700: '#2e2e2e',
  800: '#1c1c1c',
  900: '#111111',
  950: '#0a0a0a',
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
  inkDown:   'linear-gradient(160deg, #000000 0%, #1c1c1c 48%, #4a4a4a 100%)',
  // Hero: deep black on the left dissolving toward light grey
  inkAcross: 'linear-gradient(100deg, #000000 0%, #141414 42%, #3a3a3a 72%, #6b6b6b 100%)',
  // Inverse: paper that darkens downward
  paperDown: 'linear-gradient(180deg, #ffffff 0%, #f5f5f5 55%, #e4e4e4 100%)',
  // Sidebar rail
  rail:      'linear-gradient(185deg, #0a0a0a 0%, #161616 55%, #262626 100%)',
  // Call stage — vignette from near-black centre out to charcoal
  stage:     'radial-gradient(120% 90% at 50% 18%, #2a2a2a 0%, #101010 55%, #000000 100%)',
  // Soft white veil used to fade content edges into the page
  veilDown:  'linear-gradient(180deg, rgba(255,255,255,0) 0%, #ffffff 100%)',
  veilUp:    'linear-gradient(0deg, rgba(255,255,255,0) 0%, #ffffff 100%)',
  // Thin hairline that fades out at both ends
  hairline:  'linear-gradient(90deg, rgba(0,0,0,0) 0%, #c9c9c9 18%, #c9c9c9 82%, rgba(0,0,0,0) 100%)',
};

// ─── Elevation — soft, neutral, never coloured ────────────────────────────────
export const shadow = {
  sm: '0 1px 2px rgba(0,0,0,0.05)',
  md: '0 2px 8px rgba(0,0,0,0.06)',
  lg: '0 8px 28px rgba(0,0,0,0.10)',
  up: '0 -2px 12px rgba(0,0,0,0.05)',
};

// ─── Shape & type ─────────────────────────────────────────────────────────────
export const radius = { sm: 8, md: 12, lg: 16, xl: 22, pill: 999 };

export const font = {
  stack: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
};

const theme = { grey, c, grad, shadow, radius, font };
export default theme;
