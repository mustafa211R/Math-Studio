import Dexie, { Table } from 'dexie';
import { EditorSettings, FileNode, GitCommit } from '../types/ide';

interface SettingsRecord {
  key: string;
  value: EditorSettings;
}

export interface ChallengeProgressRecord {
  id: string;
  passed: boolean;
  passedAssertions: number;
  totalAssertions: number;
  attempts: number;
  lastAttemptAt: number;
}

class MathStudioDatabase extends Dexie {
  files!: Table<FileNode, string>;
  commits!: Table<GitCommit, string>;
  settings!: Table<SettingsRecord, string>;
  challengeProgress!: Table<ChallengeProgressRecord, string>;

  constructor() {
    super('MathStudioDB');
    this.version(1).stores({
      files: 'id, parentId, type, name',
      commits: 'id, timestamp',
      settings: 'key',
    });
    // Version 2 adds a separate progress store. It does not rewrite workspace files.
    this.version(2).stores({
      files: 'id, parentId, type, name',
      commits: 'id, timestamp',
      settings: 'key',
      challengeProgress: 'id, lastAttemptAt, passed',
    });
  }
}

export const db = new MathStudioDatabase();

const FILES_FALLBACK_KEY = 'mathstudio.files.v1';
const SETTINGS_FALLBACK_KEY = 'mathstudio.settings.v1';

function loadFilesFromLocalStorage(): FileNode[] | null {
  try {
    const raw = localStorage.getItem(FILES_FALLBACK_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    // Validate the minimum FileNode shape before restoring persisted workspace data.
    const valid = parsed.every((item) =>
      item &&
      typeof item === 'object' &&
      typeof (item as FileNode).id === 'string' &&
      typeof (item as FileNode).name === 'string' &&
      ((item as FileNode).type === 'file' || (item as FileNode).type === 'folder') &&
      ((item as FileNode).parentId === null || typeof (item as FileNode).parentId === 'string') &&
      typeof (item as FileNode).updatedAt === 'number'
    );
    return valid ? (parsed as FileNode[]) : null;
  } catch {
    // localStorage may be unavailable or contain invalid JSON in private/restricted contexts.
    return null;
  }
}

export async function loadPersistedFiles(): Promise<FileNode[] | null> {
  try {
    const count = await db.files.count();
    if (count > 0) {
      // Never discard an existing workspace just because it does not contain project.ms.
      return await db.files.toArray();
    }
  } catch {
    // IndexedDB may be unavailable (for example, in a restricted/private context).
  }

  // Read the same fallback key used by savePersistedFiles() when IndexedDB writes fail.
  return loadFilesFromLocalStorage();
}

export async function savePersistedFiles(files: FileNode[]): Promise<void> {
  try {
    await db.transaction('rw', db.files, async () => {
      await db.files.clear();
      await db.files.bulkPut(files);
    });
  } catch {
    try {
      localStorage.setItem(FILES_FALLBACK_KEY, JSON.stringify(files));
    } catch {
      // ignore quota errors
    }
  }
}

export async function loadPersistedCommits(): Promise<GitCommit[] | null> {
  try {
    const list = await db.commits.orderBy('timestamp').reverse().toArray();
    if (list.length > 0) return list;
  } catch {
    // ignore
  }
  return null;
}

export async function savePersistedCommits(commits: GitCommit[]): Promise<void> {
  try {
    await db.transaction('rw', db.commits, async () => {
      await db.commits.clear();
      await db.commits.bulkPut(commits);
    });
  } catch {
    // ignore
  }
}

export async function loadPersistedSettings(): Promise<Partial<EditorSettings> | null> {
  try {
    const rec = await db.settings.get('main');
    if (rec) return rec.value;
  } catch {
    // IndexedDB may be unavailable; try the localStorage fallback below.
  }

  try {
    const raw = localStorage.getItem(SETTINGS_FALLBACK_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Partial<EditorSettings>)
      : null;
  } catch {
    return null;
  }
}

export async function savePersistedSettings(settings: EditorSettings): Promise<void> {
  try {
    await db.settings.put({ key: 'main', value: settings });
  } catch {
    // ignore
  }
  try {
    localStorage.setItem(SETTINGS_FALLBACK_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}


const CHALLENGE_PROGRESS_FALLBACK_KEY = 'mathstudio.challenge-progress.v1';

function readChallengeProgressFallback(): ChallengeProgressRecord[] {
  try {
    const raw = localStorage.getItem(CHALLENGE_PROGRESS_FALLBACK_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is ChallengeProgressRecord => Boolean(
      item && typeof item === 'object' &&
      typeof (item as ChallengeProgressRecord).id === 'string' &&
      typeof (item as ChallengeProgressRecord).passed === 'boolean' &&
      typeof (item as ChallengeProgressRecord).attempts === 'number' &&
      typeof (item as ChallengeProgressRecord).passedAssertions === 'number' &&
      typeof (item as ChallengeProgressRecord).totalAssertions === 'number' &&
      typeof (item as ChallengeProgressRecord).lastAttemptAt === 'number'
    ));
  } catch {
    return [];
  }
}

export async function loadChallengeProgress(): Promise<ChallengeProgressRecord[]> {
  let indexedDbRecords: ChallengeProgressRecord[] = [];
  try {
    indexedDbRecords = await db.challengeProgress.toArray();
  } catch {
    // IndexedDB may be unavailable in a restricted browser context.
  }

  // Merge both stores so records created during an IndexedDB outage are not
  // lost when IndexedDB becomes available again on a later visit.
  const merged = new Map<string, ChallengeProgressRecord>();
  for (const record of [...readChallengeProgressFallback(), ...indexedDbRecords]) {
    const previous = merged.get(record.id);
    if (!previous || record.lastAttemptAt >= previous.lastAttemptAt) merged.set(record.id, record);
  }
  return [...merged.values()];
}

export async function saveChallengeProgress(record: ChallengeProgressRecord): Promise<void> {
  const current = await loadChallengeProgress();
  const next = [...current.filter((item) => item.id !== record.id), record];
  try {
    await db.challengeProgress.bulkPut(next);
  } catch {
    // The localStorage mirror retains learner progress when IndexedDB is unavailable.
  }
  try {
    localStorage.setItem(CHALLENGE_PROGRESS_FALLBACK_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota or privacy-mode failures; IndexedDB remains the primary store.
  }
}
