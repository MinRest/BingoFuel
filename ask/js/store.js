(function (root) {
  const DB_NAME = "pocket-ask";
  const DB_VERSION = 1;

  function openDb() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains("docs")) db.createObjectStore("docs", { keyPath: "id" });
        if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta", { keyPath: "key" });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  function txDone(tx) {
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }

  async function withStore(name, mode, fn) {
    const db = await openDb();
    const tx = db.transaction(name, mode);
    const store = tx.objectStore(name);
    const result = await fn(store);
    await txDone(tx);
    db.close();
    return result;
  }

  function requestToPromise(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function listDocs() {
    return withStore("docs", "readonly", (store) => requestToPromise(store.getAll()));
  }

  async function getDoc(id) {
    return withStore("docs", "readonly", (store) => requestToPromise(store.get(id)));
  }

  async function saveDoc(doc) {
    return withStore("docs", "readwrite", (store) => requestToPromise(store.put(doc)));
  }

  async function deleteDoc(id) {
    return withStore("docs", "readwrite", (store) => requestToPromise(store.delete(id)));
  }

  async function getMeta(key) {
    const row = await withStore("meta", "readonly", (store) => requestToPromise(store.get(key)));
    return row ? row.value : null;
  }

  async function setMeta(key, value) {
    return withStore("meta", "readwrite", (store) => requestToPromise(store.put({ key, value })));
  }

  root.DocStore = { listDocs, getDoc, saveDoc, deleteDoc, getMeta, setMeta };
})(typeof globalThis !== "undefined" ? globalThis : this);
