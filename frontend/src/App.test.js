import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import DemoCall from './pages/demo/DemoCall';

// The example-call screens are what people are shown first, so they get a
// smoke test: they must render without an account, a camera or a network.
test('example call chooser offers both a video and a phone call', () => {
  render(<MemoryRouter initialEntries={['/demo']}><DemoCall /></MemoryRouter>);
  expect(screen.getByText(/example call/i)).toBeInTheDocument();
  expect(screen.getByText(/video call/i)).toBeInTheDocument();
  expect(screen.getByText(/phone call/i)).toBeInTheDocument();
});
