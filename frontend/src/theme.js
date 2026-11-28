/**
 * Iris design tokens.
 *
 * The product used to be pure greyscale, which meant priority — the thing a
 * doctor needs to read in half a second — had to be spelled out in words.
 * Iris keeps the calm, low-contrast feel but adds one signature hue and a
 * small, deliberate set of clinical tones, so "critical" and "routine" are
 * distinguishable at a glance without the interface turning into a dashboard
 * of traffic lights.
 *
 * The signature is iris — an indigo-periwinkle. Deliberately not the teal or
 * sky blue every other health app reaches for, and warm enough next to the
 * cool paper greys to feel human rather than institutional.
 */

// ─── Neutral ramp — very slightly cool, so the iris accent sits naturally ─────
export const grey = {
  0:   '#ffffff',
  25:  '#fcfcfe',
  50:  '#fafbfd',
  75:  '#f6f7fb',
  100: '#f1f2f8',
  150: '#e9ebf4',
  200: '#dfe2ee',
  300: '#c6cadd',
  400: '#9aa0bb',
  500: '#6e7590',
  600: '#4e5570',
  700: '#343a53',
  800: '#232842',
  900: '#191d33',
  950: '#111427',
  1000:'#0a0c1a',
};

// ─── Iris — the signature hue ─────────────────────────────────────────────────
export const iris = {
  25:  '#f5f6ff',
  50:  '#eef0fe',
  100: '#e0e3fd',
  200: '#c3c9fb',
  300: '#9aa3f7',
  400: '#7279f2',
  500: '#5b63f5',
  600: '#474ddb',
  700: '#383cb0',
  800: '#2b2e87',
  900: '#1f2163',
};

// ─── Clinical tones — used for priority, vitals and status only ───────────────
// Four tones, each with a fill, a wash and text that passes contrast on the
// wash. Nothing else in the product is allowed to use these.
export const tone = {
  critical: { fill: '#d6455d', wash: '#fdeef0', line: '#f6ccd3', text: '#8f1f34' },
  high:     { fill: '#dc8625', wash: '#fdf3e6', line: '#f6ddb9', text: '#8a4b0c' },
  steady:   { fill: '#17a47c', wash: '#e8f8f2', line: '#bfe9db', text: '#0b5f47' },
  calm:     { fill: iris[500], wash: iris[50],  line: iris[100], text: iris[800] },
};

/** Priority bands, highest first — the order the doctor's queue sorts in. */
export const BANDS = ['critical', 'high', 'medium', 'low'];

/** Band → tone + the words a clinician actually reads. */
export const band = {
  critical: { tone: tone.critical, label: 'Critical',  blurb: 'See now' },
  high:     { tone: tone.high,     label: 'High',      blurb: 'Today' },
  medium:   { tone: tone.calm,     label: 'Medium',    blurb: 'This week' },
  low:      { tone: tone.steady,   label: 'Low',       blurb: 'Routine' },
};

// ─── Semantic roles ───────────────────────────────────────────────────────────
export const c = {
  ink:        grey[900],   // primary text, headings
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
  onDarkSoft: 'rgba(255,255,255,0.68)',
  onDarkFaint:'rgba(255,255,255,0.42)',

  // Action
  accent:      iris[500],
  accentHover: iris[600],
  accentInk:   iris[800],
  accentWash:  iris[50],
  accentLine:  iris[100],
};

// ─── Gradients ────────────────────────────────────────────────────────────────
export const grad = {
  // Primary action — iris deepening downward
  accentDown: 'linear-gradient(165deg, #6b72f8 0%, #5b63f5 45%, #474ddb 100%)',
  // Dark panel (sidebar, call stage) — indigo-ink, never flat black
  inkDown:   'linear-gradient(165deg, #232842 0%, #191d33 52%, #111427 100%)',
  inkAcross: 'linear-gradient(100deg, #111427 0%, #1f2340 44%, #2b3054 76%, #383f6b 100%)',
  rail:      'linear-gradient(185deg, #191d33 0%, #15182c 55%, #111427 100%)',
  paperDown: 'linear-gradient(180deg, #ffffff 0%, #f6f7fb 55%, #e9ebf4 100%)',
  // Hero wash — iris bleeding into paper
  hero:      'radial-gradient(120% 110% at 12% 0%, #e7eafe 0%, #f3f4fb 42%, #ffffff 100%)',
  // Call stage
  stage:     'radial-gradient(120% 90% at 50% 16%, #2b3054 0%, #191d33 56%, #0a0c1a 100%)',
  veilDown:  'linear-gradient(180deg, rgba(255,255,255,0) 0%, #ffffff 100%)',
  veilUp:    'linear-gradient(0deg, rgba(255,255,255,0) 0%, #ffffff 100%)',
  hairline:  'linear-gradient(90deg, rgba(0,0,0,0) 0%, #dfe2ee 18%, #dfe2ee 82%, rgba(0,0,0,0) 100%)',
};

// ─── Elevation — cool-tinted, so shadows don't go muddy on the paper greys ────
export const shadow = {
  sm: '0 1px 2px rgba(25,29,51,0.05), 0 1px 3px rgba(25,29,51,0.04)',
  md: '0 2px 10px rgba(25,29,51,0.06), 0 1px 3px rgba(25,29,51,0.04)',
  lg: '0 12px 36px rgba(25,29,51,0.10)',
  up: '0 -2px 14px rgba(25,29,51,0.06)',
  accent: '0 6px 20px rgba(91,99,245,0.26)',
};

// ─── Shape & type ─────────────────────────────────────────────────────────────
export const radius = { sm: 12, md: 16, lg: 22, xl: 28, pill: 999 };

/** Spacing scale. */
export const space = { xs: 6, sm: 10, md: 16, lg: 24, xl: 32, xxl: 44 };

/** Type scale. Body copy is 15px — this is read on cheap phones. */
export const type = {
  display: { fontSize: 28, fontWeight: 800, letterSpacing: '-0.025em', lineHeight: 1.18 },
  title:   { fontSize: 20, fontWeight: 750, letterSpacing: '-0.015em', lineHeight: 1.3 },
  heading: { fontSize: 17, fontWeight: 700, letterSpacing: '-0.01em',  lineHeight: 1.35 },
  body:    { fontSize: 15, fontWeight: 450, lineHeight: 1.6 },
  small:   { fontSize: 13, fontWeight: 450, lineHeight: 1.5 },
  label:   { fontSize: 12, fontWeight: 650, letterSpacing: '0.02em' },
};

export const font = {
  stack: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
};

const theme = { grey, iris, tone, band, BANDS, c, grad, shadow, radius, space, type, font };
export default theme;
