// The browser's database, as few promises: IndexedDB is the one storage that Chrome, Edge and Firefox share for files.

const DATABASE_NAME = "solder-web";
const DATABASE_VERSION = 1;

/** The stores: the files of the workspace, by path, and the unsaved work of the OVIs open, by id. */
export const STORES = Object.freeze({ files: "files", drafts: "drafts" });
type StoreName = (typeof STORES)[keyof typeof STORES];

export interface Database {
  get<Value>(store: StoreName, key: string): Promise<Value | undefined>;
  all<Value>(store: StoreName): Promise<Value[]>;
  put(store: StoreName, value: object): Promise<void>;
  putAll(store: StoreName, values: object[]): Promise<void>;
  delete(store: StoreName, key: string): Promise<void>;
}

const answerOf = <Value>(request: IDBRequest<Value>) =>
  new Promise<Value>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/** Settles when the transaction does: a write is only safe then, not when its request succeeds. */
const committed = (transaction: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error("The browser refused to store it."));
  });

function open(): Promise<IDBDatabase> {
  const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
  request.onupgradeneeded = () => {
    request.result.createObjectStore(STORES.files, { keyPath: "path" });
    request.result.createObjectStore(STORES.drafts, { keyPath: "id" });
  };
  return answerOf(request);
}

export async function openDatabase(): Promise<Database> {
  const database = await open();
  const reading = (store: StoreName) => database.transaction(store).objectStore(store);
  const writing = async (store: StoreName, change: (objects: IDBObjectStore) => void) => {
    const transaction = database.transaction(store, "readwrite", { durability: "strict" });
    change(transaction.objectStore(store));
    await committed(transaction);
  };
  return {
    get: (store, key) => answerOf(reading(store).get(key)),
    all: (store) => answerOf(reading(store).getAll()),
    put: (store, value) => writing(store, (objects) => void objects.put(value)),
    putAll: (store, values) => writing(store, (objects) => values.forEach((value) => objects.put(value))),
    delete: (store, key) => writing(store, (objects) => void objects.delete(key)),
  };
}
