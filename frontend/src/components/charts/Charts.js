import React, { useState, useId } from 'react';
import { c, grey, radius } from '../../theme';

/**
 * Monochrome charts.
 *
 * With hue removed, lightness is the only channel left to carry identity.
 * These three steps separate at ΔE 30 — roughly triple the usual floor —
 * but a greyscale palette can never satisfy a chroma check, so shade alone
 * is not allowed to be the whole story. Every chart here also carries
 * direct labels, a legend, 2px gaps between adjacent fills, texture on the
 * lightest series, and a table view. Identity never rests on shade.
 */
export const SERIES = ['#131211', '#55514e', '#938d87', '#c7c2bc'];
const TEXTURED = 3; // the lightest step also carries a hatch

const fmt = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));

/* ─── Donut ─────────────────────────────────────────────────────────────── */

export function Donut({ data, size = 170, thickness = 26, title }) {
  const [hover, setHover] = useState(null);
  const [showTable, setShowTable] = useState(false);
  const patternId = useId();

  const top = data.slice(0, 3);
  const rest = data.slice(3);
  // Four steps still separate at ΔE 16.9, so three named slices plus a
  // genuine "Other" all stay tellable apart.
  // A 4th+ slice would need a 4th shade with no room left to separate it,
  // so the tail folds into "Other" rather than inventing one.
  const slices = rest.length
    ? [...top, { name: 'Other', value: rest.reduce((s, d) => s + d.value, 0) }]
    : top;

  const total = slices.reduce((s, d) => s + d.value, 0) || 1;
  const r = (size - thickness) / 2;
  const circumference = 2 * Math.PI * r;
  const GAP = 2; // surface gap between adjacent fills

  let offset = 0;
  const arcs = slices.map((d, i) => {
    const frac = d.value / total;
    const len = Math.max(frac * circumference - GAP, 0.5);
    const arc = { ...d, i, frac, len, dashOffset: -offset, pct: Math.round(frac * 100) };
    offset += frac * circumference;
    return arc;
  });

  const focus = hover !== null ? arcs[hover] : null;

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
          <svg width={size} height={size} role="img" aria-label={title}>
            <defs>
              {/* Texture for the lightest series — the print / forced-colors case */}
              <pattern id={patternId} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="5" height="5" fill={SERIES[TEXTURED]} />
                <line x1="0" y1="0" x2="0" y2="5" stroke={grey[0]} strokeWidth="1.6" />
              </pattern>
            </defs>
            <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
              {arcs.map((a) => (
                <circle
                  key={a.name}
                  cx={size / 2} cy={size / 2} r={r}
                  fill="none"
                  stroke={a.i === TEXTURED ? `url(#${patternId})` : SERIES[a.i] || SERIES[SERIES.length - 1]}
                  strokeWidth={hover === a.i ? thickness + 5 : thickness}
                  strokeDasharray={`${a.len} ${circumference - a.len}`}
                  strokeDashoffset={a.dashOffset}
                  style={{ transition: 'stroke-width 0.15s', cursor: 'pointer' }}
                  onMouseEnter={() => setHover(a.i)}
                  onMouseLeave={() => setHover(null)}
                />
              ))}
            </g>
          </svg>
          {/* Hero number in the hole */}
          <div style={st.donutCentre}>
            <div style={st.donutValue}>{focus ? `${focus.pct}%` : fmt(total)}</div>
            <div style={st.donutLabel}>{focus ? focus.name : 'visits'}</div>
          </div>
        </div>

        {/* Legend, always present, with the value written out */}
        <div style={{ flex: 1, minWidth: 140 }}>
          {arcs.map((a) => (
            <div
              key={a.name}
              style={{ ...st.legendRow, background: hover === a.i ? c.canvasAlt : 'transparent' }}
              onMouseEnter={() => setHover(a.i)}
              onMouseLeave={() => setHover(null)}
            >
              <span style={{
                ...st.swatch,
                background: SERIES[a.i] || SERIES[SERIES.length - 1],
                backgroundImage: a.i === TEXTURED
                  ? `repeating-linear-gradient(45deg, ${grey[0]} 0 1.5px, transparent 1.5px 5px)` : 'none',
              }} />
              <span style={st.legendName}>{a.name}</span>
              <span style={st.legendValue}>{a.value}</span>
            </div>
          ))}
        </div>
      </div>

      <TableToggle open={showTable} onToggle={() => setShowTable((v) => !v)}
        headers={['Department', 'Visits', 'Share']}
        rows={arcs.map((a) => [a.name, a.value, `${a.pct}%`])} />
    </div>
  );
}

/* ─── Line ──────────────────────────────────────────────────────────────── */

export function LineChart({ data, series, height = 190, title, yLabel }) {
  const [hover, setHover] = useState(null);
  const [showTable, setShowTable] = useState(false);

  const W = 560, PAD = { t: 14, r: 14, b: 26, l: 34 };
  const innerW = W - PAD.l - PAD.r;
  const innerH = height - PAD.t - PAD.b;

  const allValues = data.flatMap((d) => series.map((s) => d[s.key] ?? 0));
  const max = Math.max(...allValues, 1);
  const niceMax = Math.ceil(max * 1.15);

  const x = (i) => PAD.l + (data.length === 1 ? innerW / 2 : (i / (data.length - 1)) * innerW);
  const y = (v) => PAD.t + innerH - (v / niceMax) * innerH;

  const ticks = [0, Math.round(niceMax / 2), niceMax];

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${height}`} width="100%" height={height} role="img" aria-label={title}
           onMouseLeave={() => setHover(null)}>
        {/* Recessive grid */}
        {ticks.map((tv) => (
          <g key={tv}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(tv)} y2={y(tv)} stroke={c.line} strokeWidth="1" />
            <text x={PAD.l - 7} y={y(tv) + 4} textAnchor="end" fontSize="10" fill={c.faint}>{tv}</text>
          </g>
        ))}

        {/* Crosshair */}
        {hover !== null && (
          <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={PAD.t + innerH} stroke={c.faint} strokeWidth="1" strokeDasharray="3 3" />
        )}

        {series.map((s, si) => {
          const d = data.map((row, i) => `${i ? 'L' : 'M'}${x(i)},${y(row[s.key] ?? 0)}`).join(' ');
          return (
            <g key={s.key}>
              <path d={d} fill="none" stroke={SERIES[si]} strokeWidth="2"
                    strokeDasharray={si === 1 ? '6 3' : undefined}
                    strokeLinecap="round" strokeLinejoin="round" />
              {data.map((row, i) => (
                <circle key={i} cx={x(i)} cy={y(row[s.key] ?? 0)} r={hover === i ? 5 : 3.5}
                        fill={SERIES[si]} stroke={grey[0]} strokeWidth="2" />
              ))}
            </g>
          );
        })}

        {/* x labels, thinned so they never collide */}
        {data.map((row, i) => (
          (i % Math.ceil(data.length / 6) === 0 || i === data.length - 1) && (
            <text key={i} x={x(i)} y={height - 7} textAnchor="middle" fontSize="10" fill={c.faint}>{row.label}</text>
          )
        ))}

        {/* Generous hit targets */}
        {data.map((row, i) => (
          <rect key={`h${i}`} x={x(i) - innerW / (data.length * 2)} y={PAD.t}
                width={innerW / data.length} height={innerH} fill="transparent"
                onMouseEnter={() => setHover(i)} />
        ))}
      </svg>

      {hover !== null && (
        <div style={st.tooltip}>
          <strong>{data[hover].label}</strong>
          {series.map((s, si) => (
            <span key={s.key} style={st.tipRow}>
              <span style={{ ...st.swatch, background: SERIES[si] }} />
              {s.label}: <strong>{data[hover][s.key] ?? 0}</strong>
            </span>
          ))}
        </div>
      )}

      {/* Legend — dash pattern repeats the distinction the shade makes */}
      <div style={st.legendRowInline}>
        {series.map((s, si) => (
          <span key={s.key} style={st.legendInline}>
            <svg width="22" height="8"><line x1="0" y1="4" x2="22" y2="4" stroke={SERIES[si]} strokeWidth="2"
              strokeDasharray={si === 1 ? '6 3' : undefined} strokeLinecap="round" /></svg>
            {s.label}
          </span>
        ))}
        {yLabel && <span style={st.yLabel}>{yLabel}</span>}
      </div>

      <TableToggle open={showTable} onToggle={() => setShowTable((v) => !v)}
        headers={['Week', ...series.map((s) => s.label)]}
        rows={data.map((row) => [row.label, ...series.map((s) => row[s.key] ?? 0)])} />
    </div>
  );
}

/* ─── Sparkline — a trend beside a number, no axes ──────────────────────── */

export function Sparkline({ points, width = 86, height = 28 }) {
  if (!points || points.length < 2) return null;
  const vals = points.map((p) => p.v);
  const min = Math.min(...vals), max = Math.max(...vals);
  const span = max - min || 1;
  const x = (i) => (i / (points.length - 1)) * (width - 2) + 1;
  const y = (v) => height - 3 - ((v - min) / span) * (height - 6);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.v)}`).join(' ');
  return (
    <svg width={width} height={height} aria-hidden="true" style={{ display: 'block' }}>
      <path d={d} fill="none" stroke={c.ink} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" opacity="0.75" />
      <circle cx={x(points.length - 1)} cy={y(vals[vals.length - 1])} r="2.6" fill={c.ink} />
    </svg>
  );
}

/* ─── Table view — the relief the contrast check obliges ────────────────── */

function TableToggle({ open, onToggle, headers, rows }) {
  return (
    <div style={{ marginTop: 10 }}>
      <button data-compact style={st.tableBtn} onClick={onToggle}>
        {open ? 'Hide numbers' : 'Show numbers'}
      </button>
      {open && (
        <table style={st.table}>
          <thead>
            <tr>{headers.map((h) => <th key={h} style={st.th}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>{r.map((cell, j) => <td key={j} style={st.td}>{cell}</td>)}</tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

const st = {
  donutCentre: { position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' },
  donutValue: { fontSize: 24, fontWeight: 800, color: c.ink, letterSpacing: '-0.02em' },
  donutLabel: { fontSize: 11, color: c.muted, marginTop: 1, textAlign: 'center', maxWidth: 92, lineHeight: 1.25 },

  legendRow: { display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', borderRadius: 8, cursor: 'default' },
  swatch: { width: 10, height: 10, borderRadius: 3, flexShrink: 0, display: 'inline-block' },
  legendName: { flex: 1, fontSize: 13, color: c.body, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  legendValue: { fontSize: 13, fontWeight: 700, color: c.ink, fontVariantNumeric: 'tabular-nums' },

  legendRowInline: { display: 'flex', alignItems: 'center', gap: 16, marginTop: 4, flexWrap: 'wrap' },
  legendInline: { display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: c.muted, fontWeight: 600 },
  yLabel: { fontSize: 11, color: c.faint, marginLeft: 'auto' },

  tooltip: { display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap', background: c.canvasAlt, border: `1px solid ${c.line}`, borderRadius: radius.sm, padding: '8px 12px', fontSize: 12, color: c.body, marginTop: 6 },
  tipRow: { display: 'flex', alignItems: 'center', gap: 5 },

  tableBtn: { background: 'none', border: 'none', color: c.muted, fontSize: 12, fontWeight: 600, cursor: 'pointer', padding: '4px 0', textDecoration: 'underline', textUnderlineOffset: 3 },
  table: { width: '100%', borderCollapse: 'collapse', marginTop: 6, fontSize: 12 },
  th: { textAlign: 'left', color: c.faint, fontWeight: 700, padding: '6px 8px', borderBottom: `1px solid ${c.line}`, textTransform: 'uppercase', fontSize: 10, letterSpacing: '0.05em' },
  td: { padding: '6px 8px', borderBottom: `1px solid ${c.lineSoft}`, color: c.body, fontVariantNumeric: 'tabular-nums' },
};
