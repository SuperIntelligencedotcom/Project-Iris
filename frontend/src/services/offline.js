import { openDB } from 'idb';
import axios from 'axios';

const DB_NAME = 'telemedicine_offline';
const DB_VERSION = 2;

/**
 * IndexedDB is absent in jsdom and in a few hardened/private browser modes.
 * Offline support is an enhancement there: every helper degrades to a no-op
 * rather than taking the consultation down with it.
 */
async function getDB() {
  if (typeof indexedDB === 'undefined') return null;
  try {
    return await openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('messages')) {
          const store = db.createObjectStore('messages', { keyPath: 'offlineId' });
          store.createIndex('consultationId', 'consultationId');
          store.createIndex('synced', 'synced');
        }
        if (!db.objectStoreNames.contains('consultations')) {
          db.createObjectStore('consultations', { keyPath: 'id' });
        }
        // The front door and the agent must work before the network does.
        if (!db.objectStoreNames.contains('careRequests')) {
          const store = db.createObjectStore('careRequests', { keyPath: 'offlineId' });
          store.createIndex('synced', 'synced');
        }
        if (!db.objectStoreNames.contains('agentTurns')) {
          const store = db.createObjectStore('agentTurns', { keyPath: 'offlineId' });
          store.createIndex('synced', 'synced');
        }
      },
    });
  } catch {
    return null;
  }
}

const offlineId = (prefix) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

/**
 * IndexedDB keys may be numbers, strings, dates, buffers or arrays — never
 * booleans. The old `synced: false` values therefore never entered the index,
 * and querying `getAllFromIndex(..., false)` threw DataError. Read the store
 * and filter in memory instead; an offline queue is only a handful of rows.
 * `!row.synced` accepts both legacy booleans and the numeric 0/1 written now.
 */
async function pendingFrom(db, store) {
  const rows = await db.getAll(store);
  return rows.filter((row) => !row.synced);
}

export async function saveMessageOffline(msg) {
  const db = await getDB();
  if (db) await db.put('messages', { ...msg, synced: 0 });
}

export async function getPendingMessages() {
  const db = await getDB();
  return db ? pendingFrom(db, 'messages') : [];
}

export async function markMessageSynced(offlineIdValue) {
  const db = await getDB();
  if (!db) return;
  const msg = await db.get('messages', offlineIdValue);
  if (msg) await db.put('messages', { ...msg, synced: 1 });
}

export async function cacheConsultation(consultation) {
  const db = await getDB();
  if (db) await db.put('consultations', consultation);
}

export async function getCachedConsultations() {
  const db = await getDB();
  return db ? db.getAll('consultations') : [];
}

// ─── Offline-first care front door ────────────────────────────────────────────

export async function queueCareRequest(payload) {
  const db = await getDB();
  const id = offlineId('care');
  if (!db) return id;
  await db.put('careRequests', { ...payload, offlineId: id, synced: 0, createdAt: new Date().toISOString() });
  return id;
}

export async function getPendingCareRequests() {
  const db = await getDB();
  return db ? pendingFrom(db, 'careRequests') : [];
}

export async function markCareRequestSynced(id, careRequestId) {
  const db = await getDB();
  if (!db) return;
  const row = await db.get('careRequests', id);
  if (row) await db.put('careRequests', { ...row, synced: 1, careRequestId, syncedAt: new Date().toISOString() });
}

export async function queueAgentTurn(payload) {
  const db = await getDB();
  const id = offlineId('turn');
  if (!db) return id;
  await db.put('agentTurns', { ...payload, offlineId: id, synced: 0, createdAt: new Date().toISOString() });
  return id;
}

export async function getPendingAgentTurns() {
  const db = await getDB();
  return db ? pendingFrom(db, 'agentTurns') : [];
}

export async function markAgentTurnSynced(id) {
  const db = await getDB();
  if (!db) return;
  const row = await db.get('agentTurns', id);
  if (row) await db.put('agentTurns', { ...row, synced: 1, syncedAt: new Date().toISOString() });
}

/**
 * Send queued complaints once connectivity returns.
 * Returns the care requests that were created, so the caller can resume the
 * conversation rather than making the patient start over.
 */
export async function syncCareRequests(API) {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return [];
  const pending = await getPendingCareRequests();
  const created = [];
  for (const row of pending) {
    try {
      const { data } = await axios.post(`${API}/care-requests`, { complaint: row.complaint });
      await markCareRequestSynced(row.offlineId, data.id);
      await axios.post(`${API}/metrics`, { kind: 'offline_synced', careRequestId: data.id, data: { type: 'care_request' } }).catch(() => {});
      created.push(data);
    } catch {
      // Still offline or server unavailable — leave it queued for the next try.
      break;
    }
  }
  return created;
}

/** Send queued agent turns. `onReply(data, messages)` lets the UI continue. */
export async function syncAgentTurns(API, onReply) {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return 0;
  const pending = await getPendingAgentTurns();
  let synced = 0;
  for (const row of pending) {
    try {
      const { data } = await axios.post(`${API}/ai/agent`, {
        messages: row.messages, language: row.language, careRequestId: row.careRequestId,
      });
      await markAgentTurnSynced(row.offlineId);
      await axios.post(`${API}/metrics`, {
        kind: 'offline_synced', careRequestId: row.careRequestId, data: { type: 'agent_turn' },
      }).catch(() => {});
      await onReply?.(data, row.messages);
      synced += 1;
    } catch {
      break;
    }
  }
  return synced;
}
