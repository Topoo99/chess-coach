// Small IndexedDB layer. Every write is one transaction, so closing the app never leaves half a record.
export const STORES = ['kv', 'themes', 'attempts', 'games', 'cards', 'sessions', 'endgames', 'lessons', 'topics', 'backups'] as const;
export type Store = (typeof STORES)[number];
let dbp: Promise<IDBDatabase> | null = null;
export function open(): Promise<IDBDatabase> {
  return (dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open('chess-coach', 2);
    r.onupgradeneeded = () => { for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: s === 'kv' ? 'k' : s === 'themes' ? 'theme' : 'id' }); };
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbp = null; }; r.result.onclose = () => { dbp = null; }; res(r.result); };
    r.onerror = () => { dbp = null; rej(r.error); };
  }));
}
export async function tx<R>(stores: readonly Store[], mode: IDBTransactionMode, f: (s: (n: Store) => IDBObjectStore) => IDBRequest<R> | void): Promise<R> {
  const db = await open();
  return new Promise((res, rej) => { const t = db.transaction(stores as string[], mode); const r = f((n) => t.objectStore(n)); t.oncomplete = () => res(r ? r.result : (undefined as R)); t.onerror = t.onabort = () => rej(t.error); });
}
export const all = <R>(s: Store) => tx<R[]>([s], 'readonly', (o) => o(s).getAll());
export const get = <R>(s: Store, k: string) => tx<R | undefined>([s], 'readonly', (o) => o(s).get(k));
export const put = (s: Store, v: unknown) => tx<void>([s], 'readwrite', (o) => { o(s).put(v); });
export const putMany = (w: [Store, unknown][]) => (w.length ? tx<void>([...new Set(w.map((x) => x[0]))], 'readwrite', (o) => { for (const [s, v] of w) o(s).put(v); }) : Promise.resolve());
export const del = (s: Store, k: string) => tx<void>([s], 'readwrite', (o) => { o(s).delete(k); });
export const kvGet = async <R>(k: string) => (await get<{ k: string; v: R }>('kv', k))?.v;
export const kvPut = (k: string, v: unknown) => put('kv', { k, v });
/** Replaces everything except local safety backups, atomically. */
export const replaceAll = (d: Partial<Record<Store, unknown[]>>) =>
  tx<void>(STORES.filter((s) => s !== 'backups'), 'readwrite', (o) => { for (const s of STORES) if (s !== 'backups') { o(s).clear(); for (const v of d[s] ?? []) o(s).put(v); } });
