/**
 * Minimal promise wrapper around IndexedDB.
 *
 * Assets (image/audio blobs) are far too large for localStorage, so they live
 * here; the project JSON itself stays in localStorage where it is cheap to read
 * synchronously on boot. No third-party dependency — the surface we need is
 * four calls wide.
 */

const DB_NAME = 'stop-motion-studio';
const DB_VERSION = 1;
export const ASSET_STORE = 'assets';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in this browser'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(ASSET_STORE)) {
        db.createObjectStore(ASSET_STORE, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });

  // Allow a later retry if the very first open failed (private mode, quota, …).
  dbPromise.catch(() => {
    dbPromise = null;
  });

  return dbPromise;
}

function runTransaction<T>(
  storeName: string,
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDatabase().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const request = work(tx.objectStore(storeName));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
      }),
  );
}

export function idbPut<T>(storeName: string, value: T): Promise<IDBValidKey> {
  return runTransaction(storeName, 'readwrite', (store) => store.put(value));
}

export function idbGet<T>(storeName: string, key: IDBValidKey): Promise<T | undefined> {
  return runTransaction<T | undefined>(storeName, 'readonly', (store) => store.get(key));
}

export function idbGetAll<T>(storeName: string): Promise<T[]> {
  return runTransaction<T[]>(storeName, 'readonly', (store) => store.getAll());
}

export function idbDelete(storeName: string, key: IDBValidKey): Promise<undefined> {
  return runTransaction<undefined>(storeName, 'readwrite', (store) => store.delete(key));
}

export function idbClear(storeName: string): Promise<undefined> {
  return runTransaction<undefined>(storeName, 'readwrite', (store) => store.clear());
}
