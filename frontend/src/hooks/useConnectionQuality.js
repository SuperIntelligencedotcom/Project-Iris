import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';

const API = process.env.REACT_APP_API_URL || 'http://localhost:5001/api';

/**
 * Monitors network quality and returns the current level.
 * good    → video call
 * poor    → voice only
 * offline → text chat
 *
 * Every downgrade is reported, so the admin impact view can show the
 * video→voice→text story as measured behaviour rather than a slide.
 */
export function useConnectionQuality() {
  const [quality, setQuality] = useState('good');

  const apply = useCallback((next) => {
    setQuality((current) => {
      if (next !== current) {
        const order = { good: 0, poor: 1, offline: 2 };
        if (order[next] > order[current]) {
          axios.post(`${API}/metrics`, {
            kind: 'degradation', data: { from: current, to: next },
          }).catch(() => {});
        }
      }
      return next;
    });
  }, []);

  const measure = useCallback(async () => {
    if (!navigator.onLine) {
      apply('offline');
      return;
    }
    try {
      const start = Date.now();
      await fetch('https://www.gstatic.com/generate_204', { mode: 'no-cors', cache: 'no-store' });
      const rtt = Date.now() - start;

      if (rtt < 500) apply('good');
      else if (rtt < 2000) apply('poor');
      else apply('offline');
    } catch {
      apply('offline');
    }
  }, [apply]);

  useEffect(() => {
    measure();
    const interval = setInterval(measure, 10000);
    const onOffline = () => apply('offline');
    window.addEventListener('online', measure);
    window.addEventListener('offline', onOffline);
    return () => {
      clearInterval(interval);
      window.removeEventListener('online', measure);
      window.removeEventListener('offline', onOffline);
    };
  }, [measure, apply]);

  return quality;
}
