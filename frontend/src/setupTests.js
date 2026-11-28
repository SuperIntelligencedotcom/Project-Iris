import '@testing-library/jest-dom';

// jsdom (via CRA's Jest config) ships without TextEncoder/TextDecoder, which
// react-router v7 needs at import time. Polyfill them from Node.
import { TextEncoder, TextDecoder } from 'util';

if (typeof global.TextEncoder === 'undefined') global.TextEncoder = TextEncoder;
if (typeof global.TextDecoder === 'undefined') global.TextDecoder = TextDecoder;
