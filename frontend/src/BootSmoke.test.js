/**
 * Boots the whole app the way the browser does, so a runtime error that
 * renders a blank page shows up as a test failure with a stack rather than
 * as an empty screen.
 */
import { render } from '@testing-library/react';

test('the app mounts at / without throwing', async () => {
  const errors = [];
  const origError = console.error;
  console.error = (...a) => { errors.push(a.join(' ')); };

  let App;
  try {
    App = require('./App').default;
  } finally {
    console.error = origError;
  }

  // App supplies its own BrowserRouter, so it mounts bare, exactly as
  // index.js mounts it in the browser.
  window.history.pushState({}, '', '/');
  const { container } = render(<App />);
  console.error = origError;

  if (errors.length) {
    console.log('--- console.error during mount ---');
    errors.slice(0, 6).forEach((e) => console.log(e.slice(0, 600)));
  }
  expect(container.textContent.length).toBeGreaterThan(50);
});
