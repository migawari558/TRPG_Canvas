export const itemKinds = [['info', '情報'], ['npc', 'NPC'], ['data', 'データ']];
// A kind written by a newer version is kept as saved and shown as 情報.
export const displayKind = kind => itemKinds.some(([id]) => id === kind) ? kind : 'info';
export const kindLabel = kind => itemKinds.find(([id]) => id === displayKind(kind))[1];

const isObject = value => !!value && typeof value === 'object' && !Array.isArray(value);
const text = value => typeof value === 'string' ? value : '';
export const cleanTitle = value => text(value).replace(/[\r\n\u2028\u2029]+/g, ' ').trim();

export function parseTags(value) {
  return [...new Set(text(value).split(/[,，、\r\n]+/).map(tag => tag.trim()).filter(Boolean))];
}

export function normalizeLibrary(raw) {
  const source = isObject(raw) ? raw : {};
  const seen = new Set();
  const items = (Array.isArray(source.items) ? source.items : []).flatMap((item, index) => {
    if (!isObject(item)) return [];
    let id = text(item.id) || `item-${index}`;
    while (seen.has(id)) id += '-2';
    seen.add(id);
    const tags = Array.isArray(item.tags) ? item.tags.filter(tag => typeof tag === 'string' && tag.trim()).map(tag => tag.trim()) : [];
    return [{ ...item, id, kind: text(item.kind) || 'info', title: cleanTitle(item.title), body: text(item.body), tags: [...new Set(tags)] }];
  });
  const relations = isObject(source.relations) ? source.relations : {};
  return { ...source, items, relations: { ...relations, positions: isObject(relations.positions) ? relations.positions : {}, links: Array.isArray(relations.links) ? relations.links.filter(isObject) : [] } };
}

export const findByTitle = (library, title) => normalizeLibrary(library).items.find(item => item.title === cleanTitle(title));

// One rule for naming an item, wherever it is named. '' means the name can be used.
export function titleError(library, id, value) {
  const title = cleanTitle(value);
  if (!title) return '名前を入れてください';
  return normalizeLibrary(library).items.some(item => item.id !== id && item.title === title) ? '同じ名前の情報があります' : '';
}

export function upsertItem(library, item) {
  const current = normalizeLibrary(library);
  const exists = current.items.some(entry => entry.id === item.id);
  return normalizeLibrary({ ...current, items: exists ? current.items.map(entry => entry.id === item.id ? { ...entry, ...item } : entry) : [...current.items, item] });
}

// Relations are kept for a later feature; only those of the removed item go.
export function removeItem(library, id) {
  const current = normalizeLibrary(library);
  const { [id]: _removed, ...positions } = current.relations.positions;
  return { ...current, items: current.items.filter(item => item.id !== id), relations: { ...current.relations, positions, links: current.relations.links.filter(link => link.source !== id && link.target !== id) } };
}

export const allTags = library => [...new Set(normalizeLibrary(library).items.flatMap(item => item.tags))];

export function filterItems(items, { kind = 'all', query = '', tags = [] } = {}) {
  const needle = query.trim().toLowerCase();
  return items.filter(item => (kind === 'all' || displayKind(item.kind) === kind)
    && tags.every(tag => item.tags.includes(tag))
    && (!needle || [item.title, item.body, ...item.tags].some(value => value.toLowerCase().includes(needle))));
}
