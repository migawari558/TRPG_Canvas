// "Today's characters": net characters added per local day, the run of days, and a
// bounded per-day history for the writing calendar.
export const historyLimit = 400;
// Lowest character count of levels 1 to 4 in the calendar.
export const levelThresholds = [1, 500, 1500, 3000];

const pad = value => String(value).padStart(2, '0');
export function dayKey(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
// Noon keeps whole-day steps on the right date across daylight saving changes.
export function dateOfDay(key) {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}
export function addDays(key, amount) {
  const date = dateOfDay(key);
  date.setDate(date.getDate() + amount);
  return dayKey(date);
}
const validKey = item => typeof item === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item);
const whole = item => Number.isFinite(item) ? Math.trunc(item) : 0;

// The newest entries are kept by count, not by age, so a wrong clock cannot empty the history.
function boundedHistory(entries) {
  return Object.fromEntries(entries.filter(([key, count]) => validKey(key) && whole(count) !== 0)
    .map(([key, count]) => [key, whole(count)])
    .sort(([a], [b]) => a < b ? -1 : 1).slice(-historyLimit));
}
export function normalizeDaily(value) {
  const key = item => validKey(item) ? item : '';
  const days = value?.days && typeof value.days === 'object' && !Array.isArray(value.days) ? value.days : {};
  const day = key(value?.day);
  const count = Number.isFinite(value?.count) ? whole(value.count) : whole(day && days[day]);
  return {
    day, count, base: Math.max(0, whole(value?.base)), baseDay: key(value?.baseDay),
    // Records made before the history existed still know their latest day.
    days: boundedHistory(Object.entries(day ? { ...days, [day]: count } : days))
  };
}
// Days in a row up to today. Before today's first words, yesterday's run still stands.
function streakOf(state) {
  const continues = !!state.day && state.baseDay === addDays(state.day, -1);
  if (state.count <= 0) return continues ? state.base : 0;
  return continues ? state.base + 1 : 1;
}
function rollOver(state, today) {
  if (state.day === today) return state;
  const wrote = state.day && state.count > 0;
  return { ...state, day: today, count: state.days[today] || 0, base: wrote ? streakOf(state) : state.base, baseDay: wrote ? state.day : state.baseDay };
}
export function addToDay(value, delta, today = dayKey()) {
  const state = rollOver(normalizeDaily(value), today);
  return normalizeDaily({ ...state, count: state.count + Math.trunc(delta) });
}
export function dailySummary(value, today = dayKey()) {
  const state = rollOver(normalizeDaily(value), today);
  return { count: Math.max(0, state.count), streak: streakOf(state) };
}

export function levelOf(count) {
  return levelThresholds.filter(threshold => count >= threshold).length;
}
// Columns are weeks (Sunday first) ending with the week of `today`; later days are null.
export function calendarWeeks(value, weeks, today = dayKey()) {
  const { days } = normalizeDaily(value);
  const start = addDays(today, -(dateOfDay(today).getDay() + 7 * (weeks - 1)));
  return Array.from({ length: weeks }, (_, week) => Array.from({ length: 7 }, (_, weekday) => {
    const key = addDays(start, week * 7 + weekday);
    return key > today ? null : { key, count: Math.max(0, days[key] || 0) };
  }));
}
// A month is named above its first week; a sliver of a month at the left edge stays unnamed.
export function monthLabels(columns) {
  const month = column => dateOfDay(column[0].key).getMonth() + 1;
  const starts = columns.map((column, index) => ({ index, month: month(column) }))
    .filter(({ index, month: value }) => !index || value !== month(columns[index - 1]));
  return starts.filter(({ index }, position) => index || !starts[position + 1] || starts[position + 1].index >= 3);
}
