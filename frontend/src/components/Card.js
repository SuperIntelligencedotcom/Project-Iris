import React from 'react';
import { c, grey, grad, shadow, radius } from '../theme';

export default function Card({ children, style, onClick, padding, flat }) {
  return (
    <div
      className={onClick ? 'lift press' : undefined}
      style={{
        background: c.surface,
        borderRadius: radius.md,
        border: `1px solid ${c.line}`,
        padding: padding ?? 20,
        boxShadow: flat ? 'none' : shadow.sm,
        cursor: onClick ? 'pointer' : undefined,
        ...style,
      }}
      onClick={onClick}
    >
      {children}
    </div>
  );
}

export function SectionHeader({ title, action, actionLabel, icon: Icon }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
        {Icon && <Icon size={18} color={c.ink} strokeWidth={1.9} />}
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: c.ink, letterSpacing: '-0.01em' }}>{title}</h2>
      </div>
      {action && (
        <button
          onClick={action}
          style={{ background: 'none', border: 'none', color: c.muted, fontSize: 13, fontWeight: 600, cursor: 'pointer', padding: '4px 2px', whiteSpace: 'nowrap', textDecoration: 'underline', textUnderlineOffset: 3 }}
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

/**
 * Badge — monochrome. With no colour to lean on, meaning comes from fill:
 *   solid black  = happening now / needs you
 *   outlined     = scheduled, nothing to do yet
 *   soft grey    = finished or inactive
 * Legacy colour names are mapped onto those three tones so existing
 * callers keep working.
 */
const TONES = {
  solid:   { background: c.ink,     color: '#fff',    border: `1px solid ${c.ink}` },
  outline: { background: '#fff',    color: c.ink,     border: `1px solid ${c.ink}` },
  soft:    { background: c.canvasAlt, color: c.muted, border: `1px solid ${c.line}` },
};

const LEGACY = {
  green: 'solid', red: 'solid',            // live / urgent → demands attention
  blue: 'outline', purple: 'outline', yellow: 'outline',
  gray: 'soft',
};

export function Badge({ label, color, tone }) {
  const t = TONES[tone || LEGACY[color] || 'soft'];
  return (
    <span style={{
      ...t,
      borderRadius: radius.pill,
      padding: '3px 10px',
      fontSize: 11,
      fontWeight: 700,
      letterSpacing: '0.02em',
      textTransform: 'capitalize',
      whiteSpace: 'nowrap',
    }}>
      {label}
    </span>
  );
}

/** A live indicator — a breathing dot, since we have no red to signal with. */
export function LiveDot({ dark }) {
  return (
    <span style={{
      width: 7, height: 7, borderRadius: '50%',
      background: dark ? '#fff' : c.ink,
      display: 'inline-block',
      animation: 'pulseDot 1.4s ease-in-out infinite',
      flexShrink: 0,
    }} />
  );
}

export function Field({ label, value, children }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: c.faint, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>{label}</div>
      {children || <div style={{ fontSize: 14, color: value ? c.body : grey[300], fontWeight: 500, lineHeight: 1.5 }}>{value || '—'}</div>}
    </div>
  );
}

export function PrimaryButton({ children, onClick, disabled, fullWidth, variant = 'primary', size = 'md', type = 'button', style }) {
  const variants = {
    primary:   { background: grad.inkDown, color: '#fff', border: '1px solid #000' },
    secondary: { background: '#fff', color: c.ink, border: `1.5px solid ${c.line}` },
    danger:    { background: '#fff', color: c.ink, border: `1.5px solid ${c.ink}` },
    success:   { background: c.ink, color: '#fff', border: `1px solid ${c.ink}` },
    ghost:     { background: 'transparent', color: c.muted, border: '1px solid transparent' },
  };
  const sizes = {
    sm: { padding: '8px 14px', fontSize: 13 },
    md: { padding: '12px 20px', fontSize: 14 },
    lg: { padding: '16px 28px', fontSize: 16 },
  };
  return (
    <button
      type={type}
      className="press"
      onClick={onClick}
      disabled={disabled}
      style={{
        ...variants[variant],
        ...sizes[size],
        borderRadius: radius.sm,
        fontWeight: 700,
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.45 : 1,
        width: fullWidth ? '100%' : undefined,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        ...style,
      }}
    >
      {children}
    </button>
  );
}

const fieldBase = {
  width: '100%',
  padding: '12px 14px',
  borderRadius: radius.sm,
  border: `1.5px solid ${c.line}`,
  fontSize: 15,
  outline: 'none',
  boxSizing: 'border-box',
  background: '#fff',
  color: c.body,
};

export function Input({ label, type = 'text', value, onChange, placeholder, required, hint, ...rest }) {
  return (
    <div style={{ marginBottom: 16 }}>
      {label && <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: c.inkSoft, marginBottom: 6 }}>{label}{required && <span style={{ color: c.muted }}> *</span>}</label>}
      <input type={type} value={value} onChange={onChange} placeholder={placeholder} required={required} style={fieldBase} {...rest} />
      {hint && <p style={{ margin: '5px 0 0', fontSize: 12, color: c.faint }}>{hint}</p>}
    </div>
  );
}

export function Textarea({ label, value, onChange, placeholder, rows = 3 }) {
  return (
    <div style={{ marginBottom: 16 }}>
      {label && <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: c.inkSoft, marginBottom: 6 }}>{label}</label>}
      <textarea value={value} onChange={onChange} placeholder={placeholder} rows={rows} style={{ ...fieldBase, resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.55 }} />
    </div>
  );
}

export function Select({ label, value, onChange, options, required }) {
  return (
    <div style={{ marginBottom: 16 }}>
      {label && <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: c.inkSoft, marginBottom: 6 }}>{label}{required && <span style={{ color: c.muted }}> *</span>}</label>}
      <select value={value} onChange={onChange} style={fieldBase}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </div>
  );
}

/** Empty state — one line of plain language and one obvious thing to do. */
export function EmptyState({ icon: Icon, message, action, actionLabel }) {
  return (
    <div style={{ textAlign: 'center', padding: '34px 16px' }}>
      {Icon && <Icon size={30} color={grey[300]} strokeWidth={1.5} />}
      <p style={{ color: c.muted, margin: '10px 0 16px', fontSize: 14 }}>{message}</p>
      {action && <PrimaryButton size="sm" onClick={action}>{actionLabel}</PrimaryButton>}
    </div>
  );
}
