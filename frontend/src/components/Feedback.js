import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

/**
 * Feedback belongs on the screen, in the same visual language as the rest of
 * Iris — not in a native browser dialog that interrupts the person using a
 * shared or low-end phone. Everything here is a card: quick confirmations,
 * errors that need a decision, and yes/no confirmations.
 */

const FeedbackContext = createContext(null);

export function useFeedback() {
  const ctx = useContext(FeedbackContext);
  if (!ctx) throw new Error('useFeedback must be used inside <FeedbackProvider>');
  return ctx;
}

const TONES = {
  success: { Icon: CheckCircle2, color: '#19724a', wash: '#edf8f2', line: '#bfe4d1' },
  error: { Icon: AlertCircle, color: '#8f1f34', wash: '#fdeef0', line: '#f6ccd3' },
  warning: { Icon: AlertTriangle, color: '#8a5a13', wash: '#fff7e8', line: '#f2dca8' },
  info: { Icon: Info, color: '#39408c', wash: '#f0f1fd', line: '#d8dbf8' },
};

/** A standalone card. Use inline where a message belongs to a specific form. */
export function FeedbackCard({ tone = 'info', title, message, onClose, children, style }) {
  const meta = TONES[tone] || TONES.info;
  const Icon = meta.Icon;
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      style={{
        display: 'flex', alignItems: 'flex-start', gap: 11,
        background: meta.wash, border: `1px solid ${meta.line}`,
        borderRadius: 12, padding: '13px 15px', color: meta.color,
        boxShadow: '0 8px 26px rgba(17, 20, 39, 0.08)', ...style,
      }}
    >
      <Icon size={18} strokeWidth={2.1} style={{ flexShrink: 0, marginTop: 1 }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        {title && <div style={{ fontWeight: 750, fontSize: 13.5, marginBottom: message ? 3 : 0 }}>{title}</div>}
        {message && <div style={{ fontSize: 13, lineHeight: 1.55, opacity: 0.92 }}>{message}</div>}
        {children}
      </div>
      {onClose && (
        <button onClick={onClose} aria-label="Dismiss" style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 0, display: 'flex', opacity: 0.65 }}>
          <X size={15} />
        </button>
      )}
    </div>
  );
}

export function FeedbackProvider({ children }) {
  const [messages, setMessages] = useState([]);
  const [confirmation, setConfirmation] = useState(null);
  const timers = useRef(new Map());

  const dismiss = useCallback((id) => {
    setMessages((prev) => prev.filter((m) => m.id !== id));
    const timer = timers.current.get(id);
    if (timer) { clearTimeout(timer); timers.current.delete(id); }
  }, []);

  const notify = useCallback(({ tone = 'info', title, message, duration = 5500 } = {}) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setMessages((prev) => [...prev, { id, tone, title, message }].slice(-3));
    if (duration) {
      const timer = setTimeout(() => dismiss(id), duration);
      timers.current.set(id, timer);
    }
    return id;
  }, [dismiss]);

  const confirm = useCallback(({
    title, message, confirmLabel = 'Yes, continue', cancelLabel = 'Cancel', tone = 'warning',
  } = {}) => new Promise((resolve) => {
    setConfirmation({ title, message, confirmLabel, cancelLabel, tone, resolve });
  }), []);

  const settle = (answer) => {
    confirmation?.resolve(answer);
    setConfirmation(null);
  };

  useEffect(() => () => {
    timers.current.forEach((timer) => clearTimeout(timer));
    timers.current.clear();
  }, []);

  const value = useMemo(() => ({ notify, confirm }), [notify, confirm]);

  return (
    <FeedbackContext.Provider value={value}>
      {children}

      {/* Toast cards: top-right on desktop, full-width at the top on phones. */}
      <div style={styles.stack} aria-live="polite">
        {messages.map((m) => (
          <FeedbackCard key={m.id} tone={m.tone} title={m.title} message={m.message} onClose={() => dismiss(m.id)} style={styles.toast} />
        ))}
      </div>

      {/* Confirmation cards replace window.confirm. */}
      {confirmation && (
        <div style={styles.overlay} onClick={() => settle(false)}>
          <div style={styles.dialog} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={confirmation.title}>
            <FeedbackCard tone={confirmation.tone} title={confirmation.title} message={confirmation.message} style={styles.dialogCard} />
            <div style={styles.actions}>
              <button style={styles.secondary} onClick={() => settle(false)}>{confirmation.cancelLabel}</button>
              <button style={styles.primary} onClick={() => settle(true)}>{confirmation.confirmLabel}</button>
            </div>
          </div>
        </div>
      )}
    </FeedbackContext.Provider>
  );
}

const styles = {
  stack: {
    position: 'fixed', top: 14, right: 14, zIndex: 1000,
    display: 'flex', flexDirection: 'column', gap: 10,
    width: 'min(360px, calc(100vw - 28px))', pointerEvents: 'none',
  },
  toast: { pointerEvents: 'auto', animation: 'fade-up 0.2s ease-out' },
  overlay: {
    position: 'fixed', inset: 0, zIndex: 1100, background: 'rgba(12, 14, 27, 0.48)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 18,
    backdropFilter: 'blur(2px)',
  },
  dialog: { background: '#fff', borderRadius: 16, padding: 18, width: 'min(420px, 100%)', boxShadow: '0 24px 70px rgba(0,0,0,0.24)' },
  dialogCard: { boxShadow: 'none' },
  actions: { display: 'flex', justifyContent: 'flex-end', gap: 9, marginTop: 16 },
  secondary: { padding: '10px 16px', borderRadius: 9, border: '1px solid #dfe2ee', background: '#fff', color: '#4e5570', cursor: 'pointer', fontSize: 13, fontWeight: 650 },
  primary: { padding: '10px 16px', borderRadius: 9, border: 'none', background: '#474ddb', color: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 700 },
};
