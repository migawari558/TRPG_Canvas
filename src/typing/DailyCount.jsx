import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { dayKey } from './daily.mjs';
import { flushDaily, readDaily, subscribeDaily } from './dailyStore.js';

const snapshot = () => { const { count, streak } = readDaily(); return `${dayKey()},${count},${streak}`; };

// Today's date and count; re-renders when either changes.
export function useDaily() {
  const [, setMinute] = useState(0);
  const [today, count, streak] = useSyncExternalStore(subscribeDaily, snapshot).split(',');
  useEffect(() => {
    // Includes what was typed just before leaving the editor.
    flushDaily();
    // Re-reads the clock so that the count starts over after midnight.
    const timer = setInterval(() => setMinute(value => value + 1), 60_000);
    return () => clearInterval(timer);
  }, []);
  return { today, count: Number(count), streak: Number(streak) };
}

export default function DailyCount({ count, streak }) {
  return <p className="daily-count">{[`今日 ${count.toLocaleString()}字`, streak >= 2 && `${streak}日連続`].filter(Boolean).join(' · ')}</p>;
}
