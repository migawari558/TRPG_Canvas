import { useEffect } from 'react';

// Stores a preference on this device whenever it changes. null means "not chosen yet".
export function useSavedPreference(key, value, onError, message) {
  useEffect(() => {
    if (value === null) return;
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { onError(message); }
  }, [value]);
}
