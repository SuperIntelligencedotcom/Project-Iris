/**
 * URL configuration for the static frontend.
 *
 * CRA bakes REACT_APP_* values into the bundle at build time, so these values
 * must be present when `npm run build` runs. They cannot be changed at runtime.
 *
 * Local development keeps working with no .env file. Hosted deployments only
 * need to set the variables described in DEPLOYMENT.md.
 */

const trimTrailingSlash = (value) => String(value || '').replace(/\/+$/, '');

const DEFAULT_API_URL = 'http://localhost:5001/api';
const DEFAULT_BACKEND_ORIGIN = 'http://localhost:5001';

const apiUrl = trimTrailingSlash(process.env.REACT_APP_API_URL || DEFAULT_API_URL);
const socketUrl = trimTrailingSlash(process.env.REACT_APP_SOCKET_URL);
const explicitOrigin = trimTrailingSlash(process.env.REACT_APP_BACKEND_ORIGIN);

/** Derive the backend origin from an absolute API URL when possible. */
function originFromApi(url) {
  if (!url || url.startsWith('/')) return '';
  try {
    const parsed = new URL(url);
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return '';
  }
}

const relativeApi = apiUrl.startsWith('/');
const derivedOrigin = originFromApi(apiUrl);

export const API_URL = apiUrl;
export const BACKEND_ORIGIN =
  explicitOrigin ||
  socketUrl ||
  derivedOrigin ||
  (relativeApi ? '' : DEFAULT_BACKEND_ORIGIN);
export const SOCKET_URL = socketUrl || BACKEND_ORIGIN;

/**
 * Build a usable URL for a backend-relative file path.
 *
 * Absolute URLs (https://, //, data:, blob:) are returned unchanged so old or
 * externally hosted records keep working.
 */
export function assetUrl(path) {
  if (!path) return '';
  const value = String(path);
  if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(value)) return value;

  const relative = value.replace(/^\/+/, '');
  return relative ? `${BACKEND_ORIGIN}/${relative}` : BACKEND_ORIGIN;
}
