import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';

export default function AdminPanel() {
  const { t } = useTranslation();
  const { API } = useAuth();
  const navigate = useNavigate();
  const [pending, setPending] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionMsg, setActionMsg] = useState('');

  useEffect(() => { load(); }, []);

  const load = async () => {
    setLoading(true);
    try {
      const res = await axios.get(`${API}/admin/pending-credentials`);
      setPending(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const decide = async (userId, status) => {
    try {
      await axios.patch(`${API}/admin/verify/${userId}`, { status });
      setActionMsg(`User ${status === 'approved' ? '✅ approved' : '❌ rejected'}`);
      load();
    } catch (err) {
      setActionMsg('Error: ' + (err.response?.data?.error || err.message));
    }
  };

  return (
    <div style={styles.page}>
      <div style={styles.header}>
        <button style={styles.back} onClick={() => navigate('/dashboard')}>← Back</button>
        <h2 style={styles.title}>🔎 {t('verifyCredentials')}</h2>
      </div>

      {actionMsg && <div style={styles.msg}>{actionMsg}</div>}

      {loading ? (
        <p style={styles.info}>Loading...</p>
      ) : pending.length === 0 ? (
        <div style={styles.empty}>
          <span style={{ fontSize: 48 }}>✅</span>
          <p>No pending verifications.</p>
        </div>
      ) : (
        pending.map((u) => (
          <div key={u.id} style={styles.card}>
            <div style={styles.cardHeader}>
              <div>
                <div style={styles.name}>{u.name}</div>
                <div style={styles.meta}>{t(u.role)} · {u.phone}</div>
                {u.specialization && <div style={styles.meta}>Specialization: {u.specialization}</div>}
                {u.licenseNumber && <div style={styles.meta}>License: {u.licenseNumber}</div>}
              </div>
              <span style={styles.pendingBadge}>{t('pending')}</span>
            </div>
            {u.credentialUrl && (
              <a
                href={`http://localhost:5000/${u.credentialUrl.replace('./src/', '')}`}
                target="_blank"
                rel="noreferrer"
                style={styles.viewLink}
              >
                📄 {t('viewCredential')}
              </a>
            )}
            <div style={styles.actions}>
              <button style={styles.approveBtn} onClick={() => decide(u.id, 'approved')}>✅ {t('approve')}</button>
              <button style={styles.rejectBtn} onClick={() => decide(u.id, 'rejected')}>❌ {t('reject')}</button>
            </div>
          </div>
        ))
      )}
    </div>
  );
}

const styles = {
  page: { minHeight: '100vh', background: '#f2f0ed', paddingBottom: 32 },
  header: { background: 'linear-gradient(100deg, #000 0%, #1a1817 42%, #3a3734 72%, #6b6763 100%)', padding: '20px', display: 'flex', alignItems: 'center', gap: 16 },
  back: { background: 'rgba(255,255,255,0.2)', color: '#fff', border: 'none', borderRadius: 10, padding: '8px 14px', cursor: 'pointer', fontWeight: 600 },
  title: { color: '#fff', margin: 0, fontSize: 20, fontWeight: 800 },
  msg: { background: '#f7f5f3', color: '#2e2c2a', padding: '12px 20px', fontSize: 14, fontWeight: 500 },
  info: { textAlign: 'center', color: '#98938d', padding: 24 },
  empty: { textAlign: 'center', color: '#98938d', padding: '48px 20px' },
  card: { background: '#fff', borderRadius: 16, margin: '16px', padding: '20px', boxShadow: '0 2px 8px rgba(0,0,0,0.07)' },
  cardHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 },
  name: { fontWeight: 800, fontSize: 17, color: '#1d1b1a' },
  meta: { color: '#6b6763', fontSize: 13, marginTop: 2 },
  pendingBadge: { background: '#f2f0ed', color: '#2e2c2a', borderRadius: 20, padding: '4px 12px', fontSize: 12, fontWeight: 600 },
  viewLink: { display: 'inline-block', color: '#131211', textDecoration: 'none', fontWeight: 600, fontSize: 14, marginBottom: 14 },
  actions: { display: 'flex', gap: 12 },
  approveBtn: { flex: 1, background: '#131211', color: '#fff', border: 'none', borderRadius: 10, padding: '14px', fontWeight: 700, cursor: 'pointer', fontSize: 15 },
  rejectBtn: { flex: 1, background: '#131211', color: '#fff', border: 'none', borderRadius: 10, padding: '14px', fontWeight: 700, cursor: 'pointer', fontSize: 15 },
};
