import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import {
  DEFAULT_APP_ADVANCED_SETTINGS,
  DEFAULT_STYLUS_SETTINGS,
  INITIAL_FOLDERS,
  INITIAL_NOTES,
  mergeAppAdvancedSettings,
} from '../data/seed';
import type {
  AppAdvancedSettings,
  FolderItem,
  NoteItem,
  NoteTemplatePreset,
  StoredAttachmentRecord,
  StylusSettings,
  WorkspaceSnapshot,
} from '../types';
import { getResolvedStyleConfig, stripUndefinedDeep } from '../utils/stylePresets';

interface NoteStylusDB extends DBSchema {
  notes: {
    key: string;
    value: NoteItem;
    indexes: { 'by-updated': number; 'by-folder': string };
  };
  folders: {
    key: string;
    value: FolderItem;
  };
  attachments: {
    key: string;
    value: StoredAttachmentRecord;
    indexes: { 'by-note': string; 'by-page': string };
  };
  meta: {
    key: string;
    value: unknown;
  };
}

const DB_NAME = 'note_and_stylus_db';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<NoteStylusDB>> | null = null;

function getDB(): Promise<IDBPDatabase<NoteStylusDB>> {
  if (!dbPromise) {
    dbPromise = openDB<NoteStylusDB>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        if (oldVersion < 1) {
          const noteStore = db.createObjectStore('notes', { keyPath: 'id' });
          noteStore.createIndex('by-updated', 'updatedAt');
          noteStore.createIndex('by-folder', 'folderId');

          db.createObjectStore('folders', { keyPath: 'id' });

          const attachStore = db.createObjectStore('attachments', { keyPath: 'id' });
          attachStore.createIndex('by-note', 'noteId');
          attachStore.createIndex('by-page', 'pageId');

          db.createObjectStore('meta');
        }
      },
    });
  }
  return dbPromise;
}

function normalizeNote(raw: NoteItem): NoteItem {
  const normalized: NoteItem = {
    ...raw,
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    pageSize: raw.pageSize ?? 'auto',
    pageOrientation: raw.pageOrientation ?? 'vertical',
    pages: (raw.pages ?? []).map((p) => {
      const page = {
        ...p,
        strokes: Array.isArray(p.strokes) ? p.strokes : [],
        attachments: Array.isArray(p.attachments) ? p.attachments : [],
        stickyNotes: Array.isArray(p.stickyNotes) ? p.stickyNotes : [],
        textBoxes: Array.isArray(p.textBoxes) ? p.textBoxes : [],
      };
      if (Array.isArray(p.blocks)) {
        page.blocks = p.blocks;
      }
      return page;
    }),
  };
  if (raw.editorPrefs) {
    normalized.editorPrefs = { ...raw.editorPrefs };
  }
  if (raw.styleConfig) {
    normalized.styleConfig = getResolvedStyleConfig(raw);
  }
  return stripUndefinedDeep(normalized);
}

function normalizeStyleTemplates(raw: unknown): NoteTemplatePreset[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is NoteTemplatePreset =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as NoteTemplatePreset).id === 'string' &&
        typeof (item as NoteTemplatePreset).name === 'string' &&
        Boolean((item as NoteTemplatePreset).styleConfig),
    )
    .map((item) => stripUndefinedDeep(item));
}

const DEMO_NOTE_IDS = new Set([
  'doc-1', 'doc-2', 'doc-3',
  'note-1', 'note-2', 'note-3', 'note-4', 'note-5', 'note-6', 'note-7',
]);

const DEMO_FOLDER_IDS = new Set([
  'me', 'admission', 'pdf-books', 'secret', 'others', 'practice-sheet',
]);

export async function loadWorkspaceFromDB(): Promise<WorkspaceSnapshot> {
  const db = await getDB();
  const initialized = await db.get('meta', 'initialized');

  if (!initialized) {
    const tx = db.transaction(['notes', 'folders', 'meta'], 'readwrite');
    for (const f of INITIAL_FOLDERS) {
      await tx.objectStore('folders').put(f);
    }
    for (const n of INITIAL_NOTES) {
      await tx.objectStore('notes').put(n);
    }
    await tx.objectStore('meta').put(true, 'initialized');
    await tx.objectStore('meta').put(true, 'demoPurged');
    await tx.objectStore('meta').put(null, 'lastOpenedId');
    await tx.objectStore('meta').put(true, 'darkMode');
    await tx.objectStore('meta').put(DEFAULT_STYLUS_SETTINGS, 'stylusSettings');
    await tx.objectStore('meta').put(DEFAULT_APP_ADVANCED_SETTINGS, 'appSettings');
    await tx.objectStore('meta').put([], 'savedStyleTemplates');
    await tx.objectStore('meta').put(DB_VERSION, 'schemaVersion');
    await tx.done;

    return {
      notes: INITIAL_NOTES,
      folders: INITIAL_FOLDERS,
      lastOpenedId: null,
      darkMode: true,
      stylusSettings: DEFAULT_STYLUS_SETTINGS,
      appSettings: mergeAppAdvancedSettings(DEFAULT_APP_ADVANCED_SETTINGS),
      savedStyleTemplates: [],
    };
  }

  // One-time cleanup for existing installations that were previously seeded with demo data
  const demoPurged = await db.get('meta', 'demoPurged');
  if (!demoPurged) {
    const tx = db.transaction(['notes', 'folders', 'meta'], 'readwrite');
    for (const noteId of DEMO_NOTE_IDS) {
      await tx.objectStore('notes').delete(noteId);
    }
    for (const folderId of DEMO_FOLDER_IDS) {
      await tx.objectStore('folders').delete(folderId);
    }
    const prevLast = (await tx.objectStore('meta').get('lastOpenedId')) as string | null | undefined;
    if (prevLast && DEMO_NOTE_IDS.has(prevLast)) {
      await tx.objectStore('meta').put(null, 'lastOpenedId');
    }
    await tx.objectStore('meta').put(true, 'demoPurged');
    await tx.done;
  }

  const [notes, folders, lastOpenedId, darkMode, stylusSettings, appSettings, lockPolicy, savedStyleTemplates] = await Promise.all([
    db.getAll('notes'),
    db.getAll('folders'),
    db.get('meta', 'lastOpenedId') as Promise<string | null | undefined>,
    db.get('meta', 'darkMode') as Promise<boolean | undefined>,
    db.get('meta', 'stylusSettings') as Promise<StylusSettings | undefined>,
    db.get('meta', 'appSettings') as Promise<Partial<AppAdvancedSettings> | undefined>,
    db.get('meta', 'lockPolicy') as Promise<import('../utils/noteSecurity').NoteLockPolicy | undefined>,
    db.get('meta', 'savedStyleTemplates') as Promise<unknown>,
  ]);

  return {
    notes: notes.map(normalizeNote).sort((a, b) => b.updatedAt - a.updatedAt),
    folders,
    lastOpenedId: lastOpenedId ?? notes[0]?.id ?? null,
    darkMode: darkMode ?? true,
    stylusSettings: { ...DEFAULT_STYLUS_SETTINGS, ...(stylusSettings ?? {}) },
    appSettings: mergeAppAdvancedSettings(appSettings),
    lockPolicy,
    savedStyleTemplates: normalizeStyleTemplates(savedStyleTemplates),
  };
}

export async function saveNoteToDB(note: NoteItem): Promise<void> {
  const db = await getDB();
  await db.put('notes', stripUndefinedDeep(note));
}

export async function deleteNoteFromDB(noteId: string): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['notes', 'attachments'], 'readwrite');
  await tx.objectStore('notes').delete(noteId);
  const attachIdx = tx.objectStore('attachments').index('by-note');
  const keys = await attachIdx.getAllKeys(noteId);
  for (const key of keys) {
    await tx.objectStore('attachments').delete(key);
  }
  await tx.done;
}

export async function saveFolderToDB(folder: FolderItem): Promise<void> {
  const db = await getDB();
  await db.put('folders', stripUndefinedDeep(folder));
}

export async function getMetaFromDB<T = unknown>(key: string): Promise<T | undefined> {
  const db = await getDB();
  return (await db.get('meta', key)) as T | undefined;
}

export async function saveMetaToDB(key: string, value: unknown): Promise<void> {
  const db = await getDB();
  await db.put('meta', stripUndefinedDeep(value), key);
}

export async function saveStyleTemplatesToDB(templates: NoteTemplatePreset[]): Promise<void> {
  const db = await getDB();
  await db.put('meta', stripUndefinedDeep(templates), 'savedStyleTemplates');
}

export async function saveAttachmentToDB(record: StoredAttachmentRecord): Promise<void> {
  const db = await getDB();
  await db.put('attachments', record);
}

export async function getAttachmentFromDB(id: string): Promise<StoredAttachmentRecord | undefined> {
  const db = await getDB();
  return db.get('attachments', id);
}

export async function deleteAttachmentFromDB(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('attachments', id);
}

export async function getAllAttachmentsForNote(noteId: string): Promise<StoredAttachmentRecord[]> {
  const db = await getDB();
  return db.getAllFromIndex('attachments', 'by-note', noteId);
}

export async function resetDatabaseToSeed(): Promise<WorkspaceSnapshot> {
  const db = await getDB();
  const tx = db.transaction(['notes', 'folders', 'attachments', 'meta'], 'readwrite');
  await tx.objectStore('notes').clear();
  await tx.objectStore('folders').clear();
  await tx.objectStore('attachments').clear();
  for (const f of INITIAL_FOLDERS) {
    await tx.objectStore('folders').put(f);
  }
  for (const n of INITIAL_NOTES) {
    await tx.objectStore('notes').put(n);
  }
  await tx.objectStore('meta').put(true, 'initialized');
  await tx.objectStore('meta').put(true, 'demoPurged');
  await tx.objectStore('meta').put(null, 'lastOpenedId');
  await tx.objectStore('meta').put(true, 'darkMode');
  await tx.objectStore('meta').put(DEFAULT_STYLUS_SETTINGS, 'stylusSettings');
  await tx.objectStore('meta').put(DEFAULT_APP_ADVANCED_SETTINGS, 'appSettings');
  await tx.objectStore('meta').put([], 'savedStyleTemplates');
  await tx.done;

  return {
    notes: [],
    folders: [],
    lastOpenedId: null,
    darkMode: true,
    stylusSettings: DEFAULT_STYLUS_SETTINGS,
    appSettings: mergeAppAdvancedSettings(DEFAULT_APP_ADVANCED_SETTINGS),
    savedStyleTemplates: [],
  };
}
