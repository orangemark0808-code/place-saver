// 保存先。まずは端末内（localStorage）。友達との共有（Firebase）に切り替えるときは、
// 同じ形（load / save / remove / getSetting / setSetting）の保存先を差し替える。

const KEY = 'place-saver:v1';
const SETTINGS_KEY = 'place-saver:settings';

export function createLocalStore(storage = globalThis.localStorage) {
  const read = (key, fallback) => {
    try {
      const raw = storage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  };
  const write = (key, value) => storage.setItem(key, JSON.stringify(value));

  return {
    kind: 'local',
    load() {
      const list = read(KEY, []);
      return Array.isArray(list) ? list : [];
    },
    save(place) {
      const list = this.load();
      const i = list.findIndex(p => p.id === place.id);
      if (i >= 0) list[i] = place;
      else list.push(place);
      write(KEY, list);
    },
    remove(id) {
      write(KEY, this.load().filter(p => p.id !== id));
    },
    getSetting(name, fallback = '') {
      return read(SETTINGS_KEY, {})[name] ?? fallback;
    },
    setSetting(name, value) {
      write(SETTINGS_KEY, { ...read(SETTINGS_KEY, {}), [name]: value });
    },
    exportJson() {
      return JSON.stringify({ app: 'place-saver', version: 1, places: this.load() }, null, 2);
    },
    importJson(text) {
      const data = JSON.parse(text);
      const incoming = Array.isArray(data) ? data : data.places;
      if (!Array.isArray(incoming)) throw new Error('形式が違います');
      const have = new Map(this.load().map(p => [p.id, p]));
      let added = 0;
      for (const p of incoming) {
        if (!p || !p.id || (!p.url && !p.name)) continue;
        if (!have.has(p.id)) added += 1;
        have.set(p.id, p);
      }
      write(KEY, [...have.values()]);
      return added;
    },
  };
}
