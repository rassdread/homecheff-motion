/**
 * Private browser draft for one voice profile.
 * The bytes stay in IndexedDB. Nothing here talks to a provider.
 */

export type ComedyVoiceDraft = {
  profileId: string;
  name: string;
  language: string;
  accent: string;
  consent: boolean;
  savedAt: string;
  mime: string;
  bytes: ArrayBuffer;
};

const DB_NAME = "hc-comedy-voice";
const STORE = "drafts";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("DRAFT_DB_FAILED"));
  });
}

export async function readComedyVoiceDraft(profileId: string): Promise<ComedyVoiceDraft | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readonly").objectStore(STORE).get(profileId);
    request.onsuccess = () => resolve((request.result as ComedyVoiceDraft | undefined) ?? null);
    request.onerror = () => reject(request.error ?? new Error("DRAFT_READ_FAILED"));
  });
}

export async function saveComedyVoiceDraft(draft: ComedyVoiceDraft): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readwrite").objectStore(STORE).put(draft, draft.profileId);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error ?? new Error("DRAFT_SAVE_FAILED"));
  });
}

export async function deleteComedyVoiceDraft(profileId: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readwrite").objectStore(STORE).delete(profileId);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error ?? new Error("DRAFT_DELETE_FAILED"));
  });
}
