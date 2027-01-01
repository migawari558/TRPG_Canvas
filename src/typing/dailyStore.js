import { addToDay, dailySummary, normalizeDaily } from './daily.mjs';

const storageKey = 'trpg-typing-days';
const listeners = new Set();
let cachedRaw, cached = null, pending = 0, timer = null;

const stored = () => { try { return localStorage.getItem(storageKey); } catch { return null; } };
// Read again whenever the stored text changed, so another window's days are never overwritten.
function load() {
  const raw = stored();
  if (!cached || raw !== cachedRaw) {
    let value = null;
    try { value = JSON.parse(raw); } catch {}
    cached = normalizeDaily(value); cachedRaw = raw;
  }
  return cached;
}
const notify = () => listeners.forEach(listener => listener());
export function flushDaily() {
  clearTimeout(timer); timer = null;
  if (!pending) return;
  try { localStorage.setItem(storageKey, JSON.stringify(addToDay(load(), pending))); }
  catch { return; } // Kept in `pending` for the next attempt.
  pending = 0;
  notify();
}
// Storage is written shortly after typing pauses rather than on every keystroke.
export function recordCharacters(delta) {
  if (!delta) return;
  pending += delta;
  timer ||= setTimeout(flushDaily, 600);
}
export function readDaily() {
  return dailySummary(load());
}
export function readDailyRecord() {
  return load();
}
export function subscribeDaily(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushDaily);
  window.addEventListener('storage', event => { if (event.key === storageKey) notify(); });
}
