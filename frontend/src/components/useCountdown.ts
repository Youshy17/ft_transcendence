import { useCallback, useEffect, useState } from 'react';

// Seconds left before something is allowed again. start(60) begins a new countdown.
export function useCountdown(initialSeconds = 0): [left: number, start: (seconds: number) => void] {
  const [deadline, setDeadline] = useState(() => Date.now() + initialSeconds * 1000);
  const [left, setLeft] = useState(initialSeconds);

  useEffect(() => {
    const timer = window.setInterval(() => {
      // from the clock, not by counting ticks: a background tab runs its timers late
      const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setLeft(seconds);
      if (seconds === 0) window.clearInterval(timer);
    }, 500);
    return () => window.clearInterval(timer);
  }, [deadline]);

  const start = useCallback((seconds: number) => {
    setDeadline(Date.now() + seconds * 1000);
    setLeft(seconds);
  }, []);

  return [left, start];
}
