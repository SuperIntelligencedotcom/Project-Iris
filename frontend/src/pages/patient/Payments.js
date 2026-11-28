import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { CreditCard, CheckCircle, Clock, AlertCircle, Download, Shield } from 'lucide-react';
import Layout from '../../components/Layout';
import Card, { SectionHeader, Badge, PrimaryButton } from '../../components/Card';
import { useAuth } from '../../context/AuthContext';

const statusColor = { paid: 'green', pending: 'yellow', refunded: 'purple', failed: 'red' };

export default function Payments() {
  const { API } = useAuth();
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(null);

  useEffect(() => {
    axios.get(`${API}/payments`).then(({ data }) => { setPayments(data); setLoading(false); }).catch(() => setLoading(false));
  }, [API]);

  const pay = async (payment) => {
    setPaying(payment.id);
    try {
      const { data } = await axios.post(`${API}/payments/demo-pay`, { paymentId: payment.id, method: 'card' });
      setPayments((prev) => prev.map((p) => p.id === data.id ? data : p));
    } finally {
      setPaying(null);
    }
  };

  const claimInsurance = async (id) => {
    const { data } = await axios.patch(`${API}/payments/${id}/insurance`);
    setPayments((prev) => prev.map((p) => p.id === data.id ? data : p));
  };

  const total = payments.filter((p) => p.status === 'paid').reduce((sum, p) => sum + p.amount, 0);
  const pending = payments.filter((p) => p.status === 'pending').reduce((sum, p) => sum + p.amount, 0);

  return (
    <Layout title="Payments">
      {/* Summary */}
      <div style={s.summaryRow}>
        <div style={s.summaryCard}>
          <CheckCircle size={20} color="#131211" />
          <div style={s.summaryAmt}>${total.toFixed(2)}</div>
          <div style={s.summaryLabel}>Total paid</div>
        </div>
        <div style={s.summaryCard}>
          <Clock size={20} color="#4a4744" />
          <div style={s.summaryAmt}>${pending.toFixed(2)}</div>
          <div style={s.summaryLabel}>Outstanding</div>
        </div>
      </div>

      <Card>
        <SectionHeader title="Transaction History" icon={CreditCard} />
        {loading ? <Skeleton /> : payments.length === 0 ? (
          <p style={s.empty}>No payment records yet.</p>
        ) : payments.map((p) => (
          <div key={p.id} style={s.payRow}>
            <div style={{ flex: 1 }}>
              <div style={s.payAmt}>{p.currency} {p.amount.toFixed(2)}</div>
              <div style={s.payDate}>{new Date(p.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
              {p.method && <div style={s.payMethod}>{p.method}</div>}
              {p.insuranceClaimed && <div style={{ ...s.payMethod, color: '#2e2c2a' }}>Insurance claimed</div>}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
              <Badge label={p.status} color={statusColor[p.status] || 'gray'} />
              {p.status === 'pending' && (
                <PrimaryButton size="sm" onClick={() => pay(p)} disabled={paying === p.id}>
                  {paying === p.id ? 'Processing...' : 'Pay now'}
                </PrimaryButton>
              )}
              {p.status === 'paid' && !p.insuranceClaimed && (
                <button style={s.linkBtn} onClick={() => claimInsurance(p.id)}>
                  <Shield size={12} /> Claim insurance
                </button>
              )}
              {p.receiptUrl && (
                <button style={s.linkBtn}>
                  <Download size={12} /> Receipt
                </button>
              )}
            </div>
          </div>
        ))}
      </Card>

      <Card style={{ marginTop: 16 }}>
        <SectionHeader title="Payment Methods" icon={CreditCard} />
        <div style={s.paymentMethods}>
          {[
            { label: 'Credit / Debit Card', icon: CreditCard, desc: 'Visa, Mastercard, Amex' },
            { label: 'Mobile Money', icon: CheckCircle, desc: 'M-Pesa, MTN, Airtel Money' },
            { label: 'Insurance', icon: Shield, desc: 'NHIF, AXA, Jubilee and others' },
          ].map((m) => {
            const Icon = m.icon;
            return (
              <div key={m.label} style={s.methodRow}>
                <Icon size={20} color="#131211" />
                <div>
                  <div style={{ fontWeight: 600, color: '#1d1b1a', fontSize: 14 }}>{m.label}</div>
                  <div style={{ color: '#98938d', fontSize: 12 }}>{m.desc}</div>
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </Layout>
  );
}

function Skeleton() {
  return <div style={{ height: 60, background: '#f2f0ed', borderRadius: 8, margin: '8px 0' }} />;
}

const s = {
  summaryRow: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 20 },
  summaryCard: { background: '#fff', border: '1px solid #e2deda', borderRadius: 12, padding: 16, display: 'flex', flexDirection: 'column', gap: 4 },
  summaryAmt: { fontSize: 24, fontWeight: 800, color: '#1d1b1a' },
  summaryLabel: { fontSize: 12, color: '#6b6763' },
  empty: { color: '#98938d', textAlign: 'center', padding: '32px 0', fontSize: 14 },
  payRow: { display: 'flex', alignItems: 'flex-start', gap: 12, padding: '14px 0', borderBottom: '1px solid #f2f0ed' },
  payAmt: { fontWeight: 700, color: '#1d1b1a', fontSize: 16 },
  payDate: { color: '#98938d', fontSize: 12, marginTop: 2 },
  payMethod: { fontSize: 12, color: '#6b6763', marginTop: 2, textTransform: 'capitalize' },
  linkBtn: { background: 'none', border: 'none', color: '#131211', cursor: 'pointer', fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4, padding: 0 },
  paymentMethods: { display: 'flex', flexDirection: 'column', gap: 4 },
  methodRow: { display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: '1px solid #f2f0ed' },
};
