import React from 'react';
import { grad, iris, c } from '../theme';

/**
 * The Iris mark — an iris, which is both the flower the product is named for
 * and the part of an eye that opens to let more light in. Drawn rather than
 * imported so it stays crisp at every size and inherits the theme.
 */
export default function Logo({ size = 32, showName, name = 'Iris', dark, nameSize }) {
  const ring = size;
  const pupil = Math.round(size * 0.3);

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: Math.round(size * 0.34) }}>
      <span
        aria-hidden
        style={{
          position: 'relative',
          width: ring,
          height: ring,
          borderRadius: '50%',
          background: grad.accentDown,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          boxShadow: `inset 0 0 0 ${Math.max(1, Math.round(size * 0.06))}px rgba(255,255,255,0.22)`,
        }}
      >
        {/* The petals: four soft wedges, which read as an iris at 20px and as
            a camera aperture at 80px. */}
        <span style={{
          position: 'absolute', inset: Math.round(size * 0.16), borderRadius: '50%',
          background: `conic-gradient(from 20deg, ${iris[300]} 0deg 70deg, transparent 70deg 90deg, ${iris[200]} 90deg 160deg, transparent 160deg 180deg, ${iris[300]} 180deg 250deg, transparent 250deg 270deg, ${iris[200]} 270deg 340deg, transparent 340deg 360deg)`,
          opacity: 0.55,
        }} />
        <span style={{
          position: 'relative', width: pupil, height: pupil, borderRadius: '50%',
          background: '#fff',
        }} />
      </span>

      {showName && (
        <span style={{
          fontSize: nameSize || Math.round(size * 0.62),
          fontWeight: 800,
          letterSpacing: '-0.035em',
          color: dark ? '#fff' : c.ink,
          lineHeight: 1,
        }}>
          {name}
        </span>
      )}
    </span>
  );
}
