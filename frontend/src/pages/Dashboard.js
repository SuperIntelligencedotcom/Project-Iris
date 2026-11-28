import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { getCachedConsultations, cacheConsultation } from '../services/offline';

export default function Dashboard() {
  const { t } = useTranslation();
  const { user, logout, API } = useAuth();
  const navigate = useNavigate();
  const [consultations, setConsultations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => { window.removeEventListener('online', handleOnline); window.removeEventListener('offline', handleOffline); };
  }, []);

  useEffect(() => {
    loadConsultations();
  }, []);

  const loadConsultations = async () => {
    try {
      const res = await axios.get(`${API}/consultations`);
      setConsultations(res.data.slice(0, 5));
      res.data.forEach(c => cacheConsultation(c));
    } catch {
      // offline fallback
      const cached = await getCachedConsultations();
      setConsultations(cached.slice(0, 5));
    } finally {
      setLoading(false);
    }
  };

  const isPendingVerification = user?.role !== 'patient' && user?.credentialStatus === 'pending';

  const statusColor = { waiting: '#f59e0b', active: '#10b981', completed: '#6366f1', cancelled: '#ef4444', scheduled: '#3b82f6' };

  return (
    <div style={styles.page}>
      {/* Top bar */}
      <div style={styles.topBar}>
        <div>
          <div style={styles.greeting}>👋 {t('dashboard')}</div>
          <div style={styles.userName}>{user?.name}</div>
          <div style={styles.roleTag}>{t(user?.role)}</div>
        </div>
        <button style={styles.logoutBtn} onClick={logout}>🚪 {t('logout')}</button>
      </div>

      {/* Offline banner */}
      {isOffline && (
        <div style={styles.offlineBanner}>
          📵 {t('offlineMode')}
        </div>
      )}

      {/* Pending verification banner */}
      {isPendingVerification && (
        <div style={styles.pendingBanner}>
          ⏳ {t('pendingVerification')}
        </div>
      )}

      {/* Quick actions */}
      {!isPendingVerification && (
        <div style={styles.actionsGrid}>
          {user?.role === 'patient' && (
            <ActionCard icon="🩺" label={t('startConsultation')} color="#1e40af" onClick={() => navigate('/consult/new')} />
          )}
          {user?.role === 'patient' && (
            <ActionCard icon="💊" label={t('prescriptions')} color="#0d9488" onClick={() => navigate('/prescriptions')} />
          )}
          {['doctor', 'nurse', 'health_worker'].includes(user?.role) && (
            <ActionCard icon="📋" label={t('myConsultations')} color="#1e40af" onClick={() => navigate('/consultations')} />
          )}
          {user?.role === 'admin' && (
            <ActionCard icon="🔎" label={t('verifyCredentials')} color="#7c3aed" onClick={() => navigate('/admin')} />
          )}
        </div>
      )}

      {/* Recent consultations */}
      <div style={styles.section}>
        <h3 style={styles.sectionTitle}>{t('myConsultations')}</h3>
        {loading ? (
          <div style={styles.loadingText}>Loading...</div>
        ) : consultations.length === 0 ? (
          <div style={styles.emptyState}>
            <span style={{ fontSize: 48 }}>📭</span>
            <p>{t('noHistory')}</p>
          </div>
        ) : (
          consultations.map((c) => (
            <div key={c.id} style={styles.consultCard} onClick={() => navigate(`/consult/${c.id}`)}>
              <div style={styles.consultInfo}>
                <div style={styles.consultTitle}>
                  {user?.role === 'patient' ? `Dr. ${c.doctor?.name || '—'}` : c.patient?.name || '—'}
                </div>
                <div style={styles.consultDate}>{new Date(c.createdAt).toLocaleDateString()}</div>
              </div>
              <span style={{ ...styles.statusBadge, background: statusColor[c.status] || '#94a3b8' }}>
                {c.status}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function ActionCard({ icon, label, color, onClick }) {
  return (
    <button style={{ ...styles.actionCard, background: color }} onClick={onClick}>
      <span style={{ fontSize: 36 }}>{icon}</span>
      <span style={styles.actionLabel}>{label}</span>
    </button>
  );
}

const styles = {
  page: { minHeight: '100vh', background: '#f1f5f9', paddingBottom: 32 },
  topBar: { background: 'linear-gradient(135deg, #1e40af, #0d9488)', padding: '24px 20px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' },
  greeting: { color: 'rgba(255,255,255,0.8)', fontSize: 13 },
  userName: { color: '#fff', fontSize: 22, fontWeight: 800, marginTop: 2 },
  roleTag: { background: 'rgba(255,255,255,0.2)', color: '#fff', borderRadius: 20, padding: '3px 12px', fontSize: 12, display: 'inline-block', marginTop: 6, textTransform: 'capitalize' },
  logoutBtn: { background: 'rgba(255,255,255,0.2)', color: '#fff', border: 'none', borderRadius: 10, padding: '10px 14px', cursor: 'pointer', fontSize: 13, fontWeight: 600 },
  offlineBanner: { background: '#fef3c7', color: '#92400e', padding: '12px 20px', fontSize: 14, fontWeight: 500 },
  pendingBanner: { background: '#eff6ff', color: '#1d4ed8', padding: '14px 20px', fontSize: 14, fontWeight: 500, borderLeft: '4px solid #1d4ed8' },
  actionsGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 14, padding: '20px 16px 4px' },
  actionCard: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, padding: '22px 12px', borderRadius: 16, border: 'none', cursor: 'pointer', color: '#fff', boxShadow: '0 4px 15px rgba(0,0,0,0.15)' },
  actionLabel: { fontSize: 13, fontWeight: 700, textAlign: 'center' },
  section: { padding: '20px 16px' },
  sectionTitle: { fontSize: 17, fontWeight: 700, color: '#1e293b', marginBottom: 14 },
  loadingText: { color: '#94a3b8', textAlign: 'center', padding: 24 },
  emptyState: { textAlign: 'center', color: '#94a3b8', padding: '40px 0' },
  consultCard: { background: '#fff', borderRadius: 14, padding: '16px', marginBottom: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center', boxShadow: '0 2px 8px rgba(0,0,0,0.06)', cursor: 'pointer' },
  consultInfo: {},
  consultTitle: { fontWeight: 700, color: '#1e293b', fontSize: 15 },
  consultDate: { color: '#94a3b8', fontSize: 12, marginTop: 3 },
  statusBadge: { color: '#fff', borderRadius: 20, padding: '4px 12px', fontSize: 12, fontWeight: 600, textTransform: 'capitalize' },
};
