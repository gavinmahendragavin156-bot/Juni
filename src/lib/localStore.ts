import type { ChangeLogEntry, RecoveryBundle, SchoolDatabase } from '../types/school';
import { createEmptyDatabase, normalizeSchoolDatabase } from './emptyTemplate';

const IDB_NAME = 'sdn_saladang_isolated_store';
const IDB_STORE = 'workspace';
const IDB_KEY = 'state_v1';
const LS_KEY = 'sdn_saladang_isolated_v1';
const MAX_SNAPSHOTS = 60;

export interface WorkspaceState {
  database: SchoolDatabase;
  changeLog: ChangeLogEntry[];
  unexportedCount: number;
}

export function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const idb = req.result;
      if (!idb.objectStoreNames.contains(IDB_STORE)) {
        idb.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function readFromIdb(): Promise<WorkspaceState | null> {
  try {
    const idb = await openIdb();
    return await new Promise((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_KEY);
      req.onsuccess = () => resolve((req.result as WorkspaceState | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function writeToIdb(state: WorkspaceState): Promise<void> {
  try {
    const idb = await openIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      const req = store.put(state, IDB_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Fallback handled by localStorage
  }
}

function createInitialState(): WorkspaceState {
  const emptyDb = createEmptyDatabase();
  const initialEntry: ChangeLogEntry = {
    id: makeId('log'),
    timestamp: new Date().toISOString(),
    modul: 'Sistem',
    aksi: 'Inisialisasi',
    ringkasan: 'Workspace baru dibuat dalam keadaan kosong (siap diisi mandiri).',
    snapshot: JSON.stringify(emptyDb),
  };
  return {
    database: emptyDb,
    changeLog: [initialEntry],
    unexportedCount: 0,
  };
}

export async function loadWorkspace(): Promise<WorkspaceState> {
  const idbState = await readFromIdb();
  if (idbState && idbState.database && Array.isArray(idbState.changeLog)) {
    return {
      ...idbState,
      database: normalizeSchoolDatabase(idbState.database),
    };
  }

  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WorkspaceState;
      if (parsed && parsed.database && Array.isArray(parsed.changeLog)) {
        const normalizedState: WorkspaceState = {
          ...parsed,
          database: normalizeSchoolDatabase(parsed.database),
        };
        await writeToIdb(normalizedState);
        return normalizedState;
      }
    }
  } catch {
    // Ignore invalid localStorage
  }

  const fresh = createInitialState();
  await persistWorkspace(fresh);
  return fresh;
}

export async function persistWorkspace(state: WorkspaceState): Promise<WorkspaceState> {
  // Trim oldest snapshots beyond MAX_SNAPSHOTS while keeping every log text record permanently!
  const trimmedLog = state.changeLog.map((entry, idx) =>
    idx < MAX_SNAPSHOTS ? entry : { ...entry, snapshot: undefined }
  );
  const cleanState: WorkspaceState = {
    ...state,
    changeLog: trimmedLog,
  };

  await writeToIdb(cleanState);
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(cleanState));
  } catch {
    // If localStorage quota is tight, store database + lightweight log without old snapshots
    try {
      const liteState: WorkspaceState = {
        ...cleanState,
        changeLog: cleanState.changeLog.map((e, i) => (i < 10 ? e : { ...e, snapshot: undefined })),
      };
      localStorage.setItem(LS_KEY, JSON.stringify(liteState));
    } catch {
      // IndexedDB still holds full state
    }
  }
  return cleanState;
}

export async function recordMutation(
  current: WorkspaceState,
  nextDb: SchoolDatabase,
  meta: {
    modul: string;
    aksi: ChangeLogEntry['aksi'];
    ringkasan: string;
  }
): Promise<WorkspaceState> {
  const stampedDb: SchoolDatabase = {
    ...nextDb,
    lastUpdated: new Date().toISOString(),
  };

  const entry: ChangeLogEntry = {
    id: makeId('log'),
    timestamp: stampedDb.lastUpdated,
    modul: meta.modul,
    aksi: meta.aksi,
    ringkasan: meta.ringkasan,
    snapshot: JSON.stringify(stampedDb),
  };

  const nextState: WorkspaceState = {
    database: stampedDb,
    changeLog: [entry, ...current.changeLog],
    unexportedCount: current.unexportedCount + 1,
  };

  return persistWorkspace(nextState);
}

export function buildRecoveryBundle(state: WorkspaceState): RecoveryBundle {
  return {
    appVersion: 'administrasi-sekolah-terpadu-v2',
    exportedAt: new Date().toISOString(),
    database: state.database,
    changeLog: state.changeLog,
  };
}
