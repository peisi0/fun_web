import { MemoRecord } from '../types/audio';

const DB_NAME = 'vm7_field_tape_db';
const DB_VERSION = 1;
const STORE_NAME = 'memos';

interface StoredMemo {
  id: string;
  reelNumber: number;
  title: string;
  createdAt: number;
  sampleRate: number;
  channelBuffers: ArrayBuffer[];
  durationSec: number;
  inSec: number;
  outSec: number;
  fadeInSec: number;
  fadeOutSec: number;
  cues: MemoRecord['cues'];
  dsp: MemoRecord['dsp'];
  favorite: boolean;
  sourceInfo?: string;
}

function toStored(memo: MemoRecord): StoredMemo {
  return {
    id: memo.id,
    reelNumber: memo.reelNumber,
    title: memo.title,
    createdAt: memo.createdAt,
    sampleRate: memo.sampleRate,
    channelBuffers: memo.channels.map((ch) => {
      const copy = new Float32Array(ch);
      return copy.buffer;
    }),
    durationSec: memo.durationSec,
    inSec: memo.inSec,
    outSec: memo.outSec,
    fadeInSec: memo.fadeInSec,
    fadeOutSec: memo.fadeOutSec,
    cues: memo.cues,
    dsp: memo.dsp,
    favorite: memo.favorite,
    sourceInfo: memo.sourceInfo,
  };
}

function fromStored(row: StoredMemo): MemoRecord {
  return {
    id: row.id,
    reelNumber: row.reelNumber,
    title: row.title,
    createdAt: row.createdAt,
    sampleRate: row.sampleRate,
    channels: row.channelBuffers.map((buf) => new Float32Array(buf)),
    durationSec: row.durationSec,
    inSec: row.inSec,
    outSec: row.outSec,
    fadeInSec: row.fadeInSec,
    fadeOutSec: row.fadeOutSec,
    cues: row.cues ?? [],
    dsp: row.dsp,
    favorite: Boolean(row.favorite),
    sourceInfo: row.sourceInfo,
  };
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadAllMemos(): Promise<MemoRecord[]> {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as StoredMemo[]) || [];
        rows.sort((a, b) => a.reelNumber - b.reelNumber);
        resolve(rows.map(fromStored));
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function saveMemoToDb(memo: MemoRecord): Promise<void> {
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(toStored(memo));
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function deleteMemoFromDb(id: string): Promise<void> {
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
