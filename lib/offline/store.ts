/** Small key-value storage in IndexedDB, one database per signed-in person. */
export const AUTH_KEY = "ambrand-admin-auth";

export function savedSession(): { user?: { id?: string }; access_token?: string; refresh_token?: string } | null {
  try { return JSON.parse(localStorage.getItem(AUTH_KEY) ?? "null"); } catch { return null; }
}

const open = new Map<string, Promise<IDBDatabase>>();
const nameFor = (uid: string) => `ambrand-${uid}`;

function database(): Promise<IDBDatabase> {
  const uid = savedSession()?.user?.id;
  if (!uid) return Promise.reject(new Error("Not signed in"));
  const name = nameFor(uid);
  let db = open.get(name);
  if (!db) {
    db = new Promise((resolve, reject) => {
      const r = indexedDB.open(name, 1);
      r.onupgradeneeded = () => r.result.createObjectStore("kv");
      r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); open.delete(name); }; resolve(r.result); };
      r.onerror = () => { open.delete(name); reject(r.error); };
    });
    open.set(name, db);
  }
  return db;
}

async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const tx = (await database()).transaction("kv", mode);
  const req = f(tx.objectStore("kv"));
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

export const get = <T>(key: string) => run<T | undefined>("readonly", (s) => s.get(key));
export const put = (key: string, value: unknown) => run("readwrite", (s) => s.put(value, key));

/** Removes everything kept on this device for the signed-in person. */
export async function wipe() {
  const uid = savedSession()?.user?.id;
  if (!uid) return;
  const db = await open.get(nameFor(uid))?.catch(() => null);
  db?.close();
  open.delete(nameFor(uid));
  await new Promise<void>((done) => { const r = indexedDB.deleteDatabase(nameFor(uid)); r.onsuccess = r.onerror = r.onblocked = () => done(); });
}

/** One writer at a time, across tabs. */
export function exclusive<T>(name: string, f: () => Promise<T>): Promise<T> {
  return navigator.locks ? (navigator.locks.request(`ambrand-${name}`, f) as Promise<T>) : f();
}
