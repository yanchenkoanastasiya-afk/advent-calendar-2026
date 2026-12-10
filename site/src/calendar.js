import { calendarConfig, eventContent, ornaments } from './events.js';

export function isLocalHost(hostname) {
  return ['localhost', '127.0.0.1', '[::1]', '::1'].includes(hostname);
}

export function previewOptions(hostname, search = '') {
  const local = isLocalHost(hostname);
  const params = new URLSearchParams(search);
  const candidate = params.get('date');
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(candidate ?? '') &&
    !Number.isNaN(Date.parse(candidate)) && new Date(candidate).toISOString().slice(0, 10) === candidate;
  return {
    local,
    preview: local && params.get('preview') === '1',
    simulatedDate: local && validDate ? candidate : null,
  };
}

export function dateKey(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: calendarConfig.timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function releaseDate(day) {
  return `${calendarConfig.year}-${String(calendarConfig.month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function dayState(day, { now = new Date(), preview = false, simulatedDate = null } = {}) {
  if (!Number.isInteger(day) || day < 1 || day > calendarConfig.days) return 'invalid';
  return eventState(`day-${String(day).padStart(2, '0')}`, { now, preview, simulatedDate });
}

export function availableDays(options) {
  return ornaments.filter(item => !item.bonus && eventState(item.id, options) === 'ready').map(item => item.day);
}

export function eventState(id, { now = new Date(), preview = false, simulatedDate = null } = {}) {
  const ornament = ornaments.find(item => item.id === id);
  if (!ornament) return 'invalid';
  const hasContent = Boolean(eventContent[id]?.media.length || eventContent[id]?.textOnly);
  if (preview && hasContent) return 'ready';
  if ((simulatedDate ?? dateKey(now)) < releaseDate(ornament.day)) return 'locked';
  return hasContent ? 'ready' : 'pending';
}

export function availableEvents(options) {
  return ornaments.filter(item => eventState(item.id, options) === 'ready').map(item => item.id);
}

export function initialEventId(opened = new Set(), { now = new Date(), simulatedDate = null } = {}) {
  const today = simulatedDate ?? dateKey(now);
  // Preview unlocks future stories, but the starting position still follows the date.
  const ready = ornaments.filter(item => eventState(item.id, { simulatedDate: today }) === 'ready');
  const current = ornaments.find(item => !item.bonus && releaseDate(item.day) === today);
  if (current && !opened.has(current.id) && ready.includes(current)) return current.id;
  return ready.findLast(item => !opened.has(item.id))?.id
    ?? current?.id ?? ready.at(-1)?.id ?? ornaments[0].id;
}

export function readOpened(storage, key) {
  try {
    const value = JSON.parse(storage.getItem(key) ?? '[]');
    return new Set(Array.isArray(value) ? value.filter(id => typeof id === 'string' && (eventContent[id]?.media.length || eventContent[id]?.textOnly)) : []);
  } catch { return new Set(); }
}
