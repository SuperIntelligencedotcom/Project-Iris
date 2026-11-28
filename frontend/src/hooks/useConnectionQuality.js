import { useState, useEffect, useCallback } from 'react';

/**
 * Monitors network quality and returns the current level.
 * good    → video call
 * poor    → voice only
 * offline → text chat
 */
export function useConnectionQuality() {
  const [quality, setQuality] = useState('good');

  const measure = useCallback(async () => {
    if (!navigator.onLine) {
      setQuality('offline');
      return;
    }
    try {
      const start = Date.now();
      await fetch('https://www.gstatic.com/generate_204', { mode: 'no-cors', cache: 'no-store' });
      const rtt = Date.now() - start;

      if (rtt < 500) setQuality('good');
      else if (rtt < 2000) setQuality('poor');
      else setQuality('offline');
    } catch {
      setQuality('offline');
    }
  }, []);

  useEffect(() => {
    measure();
    const interval = setInterval(measure, 10000);
    window.addEventListener('online', measure);
    window.addEventListener('offline', () => setQuality('offline'));
    return () => {
      clearInterval(interval);
      window.removeEventListener('online', measure);
      window.removeEventListener('offline', () => setQuality('offline'));
    };
  }, [measure]);

  return quality;
}
