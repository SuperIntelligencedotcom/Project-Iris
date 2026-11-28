import { openDB } from 'idb';

const DB_NAME = 'telemedicine_offline';
const DB_VERSION = 1;

async function getDB() {
  return openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('messages')) {
        const store = db.createObjectStore('messages', { keyPath: 'offlineId' });
        store.createIndex('consultationId', 'consultationId');
        store.createIndex('synced', 'synced');
      }
      if (!db.objectStoreNames.contains('consultations')) {
        db.createObjectStore('consultations', { keyPath: 'id' });
      }
    },
  });
}

export async function saveMessageOffline(msg) {
  const db = await getDB();
  await db.put('messages', { ...msg, synced: false });
}

export async function getPendingMessages() {
  const db = await getDB();
  return db.getAllFromIndex('messages', 'synced', false);
}

export async function markMessageSynced(offlineId) {
  const db = await getDB();
  const msg = await db.get('messages', offlineId);
  if (msg) await db.put('messages', { ...msg, synced: true });
}

export async function cacheConsultation(consultation) {
  const db = await getDB();
  await db.put('consultations', consultation);
}

export async function getCachedConsultations() {
  const db = await getDB();
  return db.getAll('consultations');
}
