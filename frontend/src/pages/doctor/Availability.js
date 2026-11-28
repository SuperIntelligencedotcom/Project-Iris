import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Clock, Save } from 'lucide-react';
import Layout from '../../components/Layout';
import Card, { SectionHeader, PrimaryButton } from '../../components/Card';
import { useAuth } from '../../context/AuthContext';

const DAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

const defaultDay = (dayOfWeek) => ({
  dayOfWeek,
  startTime: '09:00',
  endTime: '17:00',
  slotMinutes: 30,
  isOff: dayOfWeek === 0 || dayOfWeek === 6,
});

export default function Availability() {
  const { API } = useAuth();
  const [schedule, setSchedule] = useState(DAYS.map((_, i) => defaultDay(i)));
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    axios.get(`${API}/doctors/me`).then(({ data }) => {
      if (data.availability?.length) {
        const filled = DAYS.map((_, i) => {
          const existing = data.availability.find((a) => a.dayOfWeek === i);
          return existing || defaultDay(i);
        });
        setSchedule(filled);
      }
    });
  }, [API]);

  const update = (i, field, value) => {
    setSchedule((prev) => {
      const next = [...prev];
      next[i] = { ...next[i], [field]: value };
      return next;
    });
  };

  const save = async () => {
    setSaving(true);
    try {
      await axios.put(`${API}/doctors/me/availability`, { schedule });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      alert(err.response?.data?.error || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Layout title="Availability">
      <Card style={{ marginBottom: 16 }}>
        <SectionHeader title="Weekly Schedule" icon={Clock} />
        <p style={{ color: '#6b6b6b', fontSize: 13, marginBottom: 20 }}>
          Set your working hours. Patients will only see available slots within these times.
        </p>
        {schedule.map((day, i) => (
          <div key={i} style={{ ...s.dayRow, ...(day.isOff ? s.dayOff : {}) }}>
            <div style={s.dayLabel}>
              <input type="checkbox" checked={!day.isOff} onChange={(e) => update(i, 'isOff', !e.target.checked)} style={{ marginRight: 8 }} />
              <span style={{ fontWeight: 600, color: day.isOff ? '#9a9a9a' : '#1c1c1c', width: 90 }}>{DAYS[i]}</span>
            </div>
            {!day.isOff ? (
              <div style={s.timeRow}>
                <div style={s.timeGroup}>
                  <label style={s.timeLabel}>From</label>
                  <input type="time" value={day.startTime} onChange={(e) => update(i, 'startTime', e.target.value)} style={s.timeInput} />
                </div>
                <div style={s.timeGroup}>
                  <label style={s.timeLabel}>To</label>
                  <input type="time" value={day.endTime} onChange={(e) => update(i, 'endTime', e.target.value)} style={s.timeInput} />
                </div>
                <div style={s.timeGroup}>
                  <label style={s.timeLabel}>Slot</label>
                  <select value={day.slotMinutes} onChange={(e) => update(i, 'slotMinutes', Number(e.target.value))} style={s.slotSelect}>
                    <option value={15}>15 min</option>
                    <option value={20}>20 min</option>
                    <option value={30}>30 min</option>
                    <option value={45}>45 min</option>
                    <option value={60}>60 min</option>
                  </select>
                </div>
              </div>
            ) : (
              <span style={{ color: '#9a9a9a', fontSize: 13 }}>Day off</span>
            )}
          </div>
        ))}
      </Card>
      <PrimaryButton onClick={save} disabled={saving} size="lg" fullWidth>
        <Save size={16} /> {saving ? 'Saving...' : saved ? 'Saved!' : 'Save Schedule'}
      </PrimaryButton>
    </Layout>
  );
}

const s = {
  dayRow: { display: 'flex', alignItems: 'center', gap: 16, padding: '12px 0', borderBottom: '1px solid #f2f2f2', flexWrap: 'wrap' },
  dayOff: { opacity: 0.6 },
  dayLabel: { display: 'flex', alignItems: 'center', width: 120 },
  timeRow: { display: 'flex', gap: 12, flexWrap: 'wrap' },
  timeGroup: { display: 'flex', flexDirection: 'column', gap: 4 },
  timeLabel: { fontSize: 11, color: '#9a9a9a', fontWeight: 600 },
  timeInput: { padding: '7px 10px', borderRadius: 7, border: '1.5px solid #e4e4e4', fontSize: 13, outline: 'none' },
  slotSelect: { padding: '7px 10px', borderRadius: 7, border: '1.5px solid #e4e4e4', fontSize: 13, outline: 'none', background: '#fff' },
};
