// Pure operations for the relationship map. Every function takes the whole library
// and returns a new one; unrelated fields are carried over untouched.
import { normalizeLibrary } from '../library-model.mjs';

export const CARD = { width: 190, height: 68 };
const CELL = { width: 300, height: 150 };
const COLUMNS = 4;

const isPoint = value => Number.isFinite(value?.x) && Number.isFinite(value?.y);
const roundPoint = ({ x, y }) => ({ x: Math.round(x), y: Math.round(y) });
const overlaps = (a, b) => Math.abs(a.x - b.x) < CARD.width + 24 && Math.abs(a.y - b.y) < CARD.height + 24;
const isFree = (spot, taken) => !taken.some(other => overlaps(spot, other));

export const isOnMap = (item, positions) => item.kind === 'npc' || isPoint(positions[item.id]);

// NPCs without a saved place fill a fixed grid in item order, skipping saved cards.
export function mapCards(library) {
  const { items, relations: { positions } } = normalizeLibrary(library);
  const visible = items.filter(item => isOnMap(item, positions));
  const taken = visible.filter(item => isPoint(positions[item.id])).map(item => positions[item.id]);
  let slot = 0;
  return visible.map(item => {
    if (isPoint(positions[item.id])) return { item, position: { x: positions[item.id].x, y: positions[item.id].y }, auto: false };
    let spot;
    do { spot = { x: (slot % COLUMNS) * CELL.width, y: Math.floor(slot / COLUMNS) * CELL.height }; slot++; } while (!isFree(spot, taken));
    taken.push(spot);
    return { item, position: spot, auto: true };
  });
}

// A place for a new card that covers neither a card nor an existing line.
export function freeSpot(library, around) {
  const cards = mapCards(library);
  const taken = cards.map(card => card.position);
  const places = new Map(cards.map(card => [card.item.id, card.position]));
  const lines = normalizeLibrary(library).relations.links.filter(link => places.has(link.source) && places.has(link.target))
    .map(link => [places.get(link.source), places.get(link.target)]);
  const covers = spot => lines.some(([a, b]) => Array.from({ length: 19 }, (_, i) => (i + 1) / 20).some(t => {
    const x = a.x + (b.x - a.x) * t + CARD.width / 2, y = a.y + (b.y - a.y) * t + CARD.height / 2;
    return x > spot.x - 12 && x < spot.x + CARD.width + 12 && y > spot.y - 12 && y < spot.y + CARD.height + 12;
  }));
  const start = roundPoint(around);
  for (let ring = 0; ; ring++) {
    for (let row = -ring; row <= ring; row++) for (let column = -ring; column <= ring; column++) {
      if (Math.max(Math.abs(row), Math.abs(column)) !== ring) continue;
      const spot = { x: start.x + column * (CARD.width + 40), y: start.y + row * (CARD.height + 40) };
      if (isFree(spot, taken) && !covers(spot)) return spot;
    }
  }
}

const withRelations = (library, patch) => ({ ...library, relations: { ...library.relations, ...patch } });

// Called before the first change so that automatic places stop depending on each other.
export function materialize(library) {
  const current = normalizeLibrary(library);
  const positions = { ...current.relations.positions };
  mapCards(current).forEach(card => { if (card.auto) positions[card.item.id] = { ...positions[card.item.id], ...card.position }; });
  return withRelations(current, { positions });
}

export function moveCards(library, moves) {
  const current = materialize(library);
  const positions = { ...current.relations.positions };
  Object.entries(moves).forEach(([id, point]) => {
    if (isPoint(point) && current.items.some(item => item.id === id)) positions[id] = { ...positions[id], ...roundPoint(point) };
  });
  return withRelations(current, { positions });
}

export function addNpc(library, { id, title }, position) {
  const current = materialize(library);
  const next = { ...current, items: [...current.items, { id, kind: 'npc', title: title.trim(), body: '', tags: [] }] };
  return moveCards(next, { [id]: position });
}

export const addToMap = (library, id, position) => moveCards(library, { [id]: position });

// NPCs are always on the map, so only other cards can leave it. The item stays.
export function removeFromMap(library, id) {
  const current = materialize(library);
  const item = current.items.find(entry => entry.id === id);
  if (!item || item.kind === 'npc' || !current.relations.positions[id]) return null;
  const { [id]: position, ...positions } = current.relations.positions;
  const touches = link => link.source === id || link.target === id;
  return {
    library: withRelations(current, { positions, links: current.relations.links.filter(link => !touches(link)) }),
    removed: { itemId: id, position, links: current.relations.links.filter(touches) }
  };
}

export function addLink(library, source, target, id) {
  const current = materialize(library);
  const known = key => current.items.some(item => item.id === key);
  if (source === target || !known(source) || !known(target)) return null;
  const existing = current.relations.links.find(link => link.source === source && link.target === target);
  if (existing) return { library: current, id: existing.id };
  return { library: withRelations(current, { links: [...current.relations.links, { id, source, target, label: '' }] }), id };
}

function changeLink(library, id, change) {
  const current = materialize(library);
  return withRelations(current, { links: current.relations.links.map(link => link.id === id ? change(link) : link) });
}
export const setLinkLabel = (library, id, label) => changeLink(library, id, link => ({ ...link, label: label.trim() }));
export const reverseLink = (library, id) => changeLink(library, id, link => ({ ...link, source: link.target, target: link.source }));

export function removeLink(library, id) {
  const current = materialize(library);
  const link = current.relations.links.find(entry => entry.id === id);
  if (!link) return null;
  return { library: withRelations(current, { links: current.relations.links.filter(entry => entry !== link) }), removed: { links: [link] } };
}

// Puts back only what was removed, keeping any edit made since.
export function restore(library, { itemId, position, links }) {
  const current = materialize(library);
  const known = key => current.items.some(item => item.id === key);
  const positions = itemId && known(itemId) ? { ...current.relations.positions, [itemId]: position } : current.relations.positions;
  const back = links.filter(link => known(link.source) && known(link.target) && !current.relations.links.some(entry => entry.id === link.id));
  return withRelations(current, { positions, links: [...current.relations.links, ...back] });
}

export const bodyLine = body => String(body || '').split(/\r?\n/).map(line => line.trim()).find(Boolean) || '';

export const labelWidth = label => Math.min(170, 18 + [...String(label || '')].reduce((sum, char) => sum + (char.charCodeAt(0) > 255 ? 12 : 7), 0));

// Lines between the same two cards share a pair; `index` spreads them apart.
export function linkSlots(links) {
  const pairs = new Map();
  links.forEach(link => {
    const key = JSON.stringify([link.source, link.target].sort());
    pairs.set(key, [...(pairs.get(key) || []), link]);
  });
  const slots = new Map();
  pairs.forEach(group => {
    const width = Math.max(...group.map(link => labelWidth(link.label)));
    group.forEach((link, index) => slots.set(link.id, { shift: index - (group.length - 1) / 2, width }));
  });
  return slots;
}

function edgeOfCard(center, toward) {
  const dx = toward.x - center.x, dy = toward.y - center.y;
  const t = Math.min(dx ? CARD.width / 2 / Math.abs(dx) : Infinity, dy ? CARD.height / 2 / Math.abs(dy) : Infinity, 1);
  return { x: center.x + dx * t, y: center.y + dy * t };
}

// A straight line, or a curve bent far enough that the labels of a pair do not cover each other.
export function linkGeometry(link, sourcePosition, targetPosition, slot = { shift: 0, width: 0 }) {
  const center = point => ({ x: point.x + CARD.width / 2, y: point.y + CARD.height / 2 });
  const from = center(sourcePosition), to = center(targetPosition);
  // The same side for both directions, so A to B and B to A bend apart.
  const [a, b] = link.source < link.target ? [from, to] : [to, from];
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const normal = { x: -(b.y - a.y) / length, y: (b.x - a.x) / length };
  const gap = Math.min(normal.x ? slot.width / Math.abs(normal.x) : Infinity, normal.y ? 22 / Math.abs(normal.y) : Infinity);
  const offset = slot.shift ? slot.shift * (Math.max(34, Number.isFinite(gap) ? gap : 34) + 6) : 0;
  const label = { x: (from.x + to.x) / 2 + normal.x * offset, y: (from.y + to.y) / 2 + normal.y * offset };
  const control = { x: label.x + normal.x * offset, y: label.y + normal.y * offset };
  const start = edgeOfCard(from, offset ? control : to), end = edgeOfCard(to, offset ? control : from);
  // The label sits on the visible part of the line, not halfway between card centres.
  const middle = { x: (start.x + 2 * control.x + end.x) / 4, y: (start.y + 2 * control.y + end.y) / 4 };
  const point = offset ? middle : { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
  const path = offset ? `M ${start.x},${start.y} Q ${control.x},${control.y} ${end.x},${end.y}` : `M ${start.x},${start.y} L ${end.x},${end.y}`;
  return { path, label: point };
}
