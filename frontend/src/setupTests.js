import '@testing-library/jest-dom';
// Patient-facing copy is translated at the component boundary. Tests render
// components directly, so initialise i18n here as the app shell would.
import './i18n';

// jsdom (via CRA's Jest config) ships without TextEncoder/TextDecoder, which
// react-router v7 needs at import time. Polyfill them from Node.
import { TextEncoder, TextDecoder } from 'util';

if (typeof global.TextEncoder === 'undefined') global.TextEncoder = TextEncoder;
if (typeof global.TextDecoder === 'undefined') global.TextDecoder = TextDecoder;
