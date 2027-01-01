// Writing-feel preferences, kept on this device only.
export const typingKey = 'trpg-typing';
export const typingDefaults = Object.freeze({ caret: true, focus: false, typewriter: false, blockEntrance: true, sound: false, volume: 40 });

export function normalizeTyping(value) {
  const source = value && typeof value === 'object' ? value : {};
  const result = { ...typingDefaults };
  for (const key of Object.keys(result)) if (typeof source[key] === typeof result[key]) result[key] = source[key];
  result.volume = Number.isFinite(result.volume) ? Math.min(100, Math.max(0, Math.round(result.volume))) : typingDefaults.volume;
  return result;
}

const listeners = new Set();
let current = null;
export function getTypingSettings() {
  if (!current) {
    let stored = null;
    try { stored = JSON.parse(localStorage.getItem(typingKey)); } catch {}
    current = normalizeTyping(stored);
  }
  return current;
}
export function setTypingSettings(patch) {
  current = normalizeTyping({ ...getTypingSettings(), ...patch });
  // A full disk must not stop the setting from applying to this session.
  try { localStorage.setItem(typingKey, JSON.stringify(current)); } catch {}
  listeners.forEach(listener => listener());
}
export function subscribeTyping(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
