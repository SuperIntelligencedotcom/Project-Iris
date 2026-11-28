import React from 'react';

export default function Card({ children, style, onClick, padding }) {
  return (
    <div
      style={{
        background: '#fff',
        borderRadius: 12,
        border: '1px solid #e2e8f0',
        padding: padding ?? 20,
        boxShadow: '0 1px 4px rgba(0,0,0,0.05)',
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
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        {Icon && <Icon size={18} color="#1e3a5f" />}
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#1e293b' }}>{title}</h2>
      </div>
      {action && (
        <button
          onClick={action}
          style={{ background: 'none', border: 'none', color: '#1e3a5f', fontSize: 13, fontWeight: 600, cursor: 'pointer', padding: '4px 8px' }}
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function Badge({ label, color }) {
  const colors = {
    green:  { bg: '#dcfce7', text: '#16a34a' },
    blue:   { bg: '#dbeafe', text: '#1d4ed8' },
    yellow: { bg: '#fef9c3', text: '#854d0e' },
    red:    { bg: '#fee2e2', text: '#dc2626' },
    gray:   { bg: '#f1f5f9', text: '#64748b' },
    purple: { bg: '#ede9fe', text: '#7c3aed' },
  };
  const c = colors[color] || colors.gray;
  return (
    <span style={{ background: c.bg, color: c.text, borderRadius: 20, padding: '3px 10px', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap' }}>
      {label}
    </span>
  );
}

export function Field({ label, value, children }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 4 }}>{label}</div>
      {children || <div style={{ fontSize: 14, color: value ? '#1e293b' : '#cbd5e1', fontWeight: 500 }}>{value || '—'}</div>}
    </div>
  );
}

export function PrimaryButton({ children, onClick, disabled, fullWidth, variant = 'primary', size = 'md', type = 'button' }) {
  const variants = {
    primary:   { background: '#1e3a5f', color: '#fff', border: 'none' },
    secondary: { background: '#f1f5f9', color: '#1e3a5f', border: '1.5px solid #e2e8f0' },
    danger:    { background: '#fee2e2', color: '#dc2626', border: 'none' },
    success:   { background: '#dcfce7', color: '#16a34a', border: 'none' },
  };
  const sizes = {
    sm: { padding: '8px 14px', fontSize: 13 },
    md: { padding: '11px 20px', fontSize: 14 },
    lg: { padding: '14px 28px', fontSize: 16 },
  };
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      style={{
        ...variants[variant],
        ...sizes[size],
        borderRadius: 8,
        fontWeight: 600,
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.6 : 1,
        width: fullWidth ? '100%' : undefined,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        transition: 'opacity 0.15s',
      }}
    >
      {children}
    </button>
  );
}

export function Input({ label, type = 'text', value, onChange, placeholder, required, hint }) {
  return (
    <div style={{ marginBottom: 14 }}>
      {label && <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#334155', marginBottom: 6 }}>{label}{required && <span style={{ color: '#dc2626' }}> *</span>}</label>}
      <input
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        required={required}
        style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1.5px solid #e2e8f0', fontSize: 14, outline: 'none', boxSizing: 'border-box', background: '#fff' }}
      />
      {hint && <p style={{ margin: '4px 0 0', fontSize: 12, color: '#94a3b8' }}>{hint}</p>}
    </div>
  );
}

export function Textarea({ label, value, onChange, placeholder, rows = 3 }) {
  return (
    <div style={{ marginBottom: 14 }}>
      {label && <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#334155', marginBottom: 6 }}>{label}</label>}
      <textarea
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        rows={rows}
        style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1.5px solid #e2e8f0', fontSize: 14, outline: 'none', boxSizing: 'border-box', resize: 'vertical', fontFamily: 'inherit' }}
      />
    </div>
  );
}

export function Select({ label, value, onChange, options, required }) {
  return (
    <div style={{ marginBottom: 14 }}>
      {label && <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#334155', marginBottom: 6 }}>{label}{required && <span style={{ color: '#dc2626' }}> *</span>}</label>}
      <select
        value={value}
        onChange={onChange}
        style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1.5px solid #e2e8f0', fontSize: 14, outline: 'none', background: '#fff', boxSizing: 'border-box' }}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </div>
  );
}
