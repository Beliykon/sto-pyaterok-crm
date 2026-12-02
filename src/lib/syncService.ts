import { db, OperationType, handleFirestoreError, testConnection } from './firebase';
import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  getDoc,
  runTransaction,
  enableNetwork,
} from 'firebase/firestore';
import { Appointment, Manager, Tutor, TutorScheduleDoc } from './types';

export interface SchoolSyncData {
  appointments: Appointment[];
  openSlots: Record<string, boolean>;
  closedSlots?: Record<string, boolean>;
  tutors: Tutor[];
  managers: Manager[];
  deletedTutorIds?: string[];
  tutorSchedules?: Record<string, TutorScheduleDoc>;
  updatedAt: string;
  updatedBy: string;
  senderId?: string;
}

export interface SyncPushOptions {
  scopedTutorId?: string;
  scopedWeekDates?: string[];
  deletedTutorId?: string;
}

const STATE_DOC_ID = 'main_crm_state';
const TUTOR_SCHEDULE_PREFIX = 'tutor_schedule_';
const QUOTA_STORAGE_KEY = 'stopyaterok_firestore_quota_exhausted_until';
const PENDING_TUTOR_SCHEDULES_KEY = 'stopyaterok_pending_tutor_schedules';

export const CLIENT_INSTANCE_ID =
  'client_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now();

// Instantly clear any legacy quota lockout from localStorage on startup
try {
  localStorage.removeItem(QUOTA_STORAGE_KEY);
  enableNetwork(db).catch(() => {});
  testConnection().catch(() => {});
} catch {
  // ignore
}

export function isFirestoreQuotaExhausted(): boolean {
  return false;
}

export function setFirestoreQuotaExhausted(_hours: number = 0) {
  // No-op
}

export function clearFirestoreQuotaExhausted() {
  try {
    localStorage.removeItem(QUOTA_STORAGE_KEY);
    enableNetwork(db).catch(() => {});
  } catch {
    // ignore
  }
}

export async function reconnectCloudSync() {
  clearFirestoreQuotaExhausted();
  try {
    await enableNetwork(db);
    await testConnection();
  } catch {
    // ignore
  }
}

function cleanBooleanMap(raw: unknown): Record<string, boolean> {
  const result: Record<string, boolean> = {};
  if (raw && typeof raw === 'object') {
    Object.entries(raw as Record<string, unknown>).forEach(([k, v]) => {
      if (v === true) {
        result[k] = true;
      }
    });
  }
  return result;
}

// ---------- Pending Tutor Schedule Queue (Survives page reloads) ----------

export function getPendingTutorSchedules(): Record<string, TutorScheduleDoc> {
  try {
    const raw = localStorage.getItem(PENDING_TUTOR_SCHEDULES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, TutorScheduleDoc>;
    }
  } catch {
    // ignore
  }
  return {};
}

export function markTutorSchedulePending(docData: TutorScheduleDoc) {
  try {
    const current = getPendingTutorSchedules();
    current[docData.tutorId] = docData;
    localStorage.setItem(PENDING_TUTOR_SCHEDULES_KEY, JSON.stringify(current));
  } catch {
    // ignore
  }
}

function clearTutorSchedulePending(tutorId: string, expectedUpdatedAt: string) {
  try {
    const current = getPendingTutorSchedules();
    const existing = current[tutorId];
    if (existing && existing.updatedAt === expectedUpdatedAt) {
      delete current[tutorId];
      if (Object.keys(current).length === 0) {
        localStorage.removeItem(PENDING_TUTOR_SCHEDULES_KEY);
      } else {
        localStorage.setItem(PENDING_TUTOR_SCHEDULES_KEY, JSON.stringify(current));
      }
    }
  } catch {
    // ignore
  }
}

// Per-tutor serialized async write queue so rapid clicks never commit out of order
const tutorWriteQueues = new Map<string, Promise<boolean>>();

/**
 * Saves a single tutor's permanent schedule, one-off open slots, and single-date closed exceptions
 * to its dedicated lightweight Firestore doc `school_state/tutor_schedule_${tutorId}`.
 */
export function saveTutorScheduleToCloud(
  tutorId: string,
  recurringSchedule: Record<string, boolean>,
  tutorOpenSlots: Record<string, boolean>,
  tutorClosedSlots: Record<string, boolean>,
  userName: string = 'Преподаватель'
): Promise<boolean> {
  const cleanRecurring = cleanBooleanMap(recurringSchedule);
  const cleanOpen = cleanBooleanMap(tutorOpenSlots);
  const cleanClosed = cleanBooleanMap(tutorClosedSlots);

  const payload: TutorScheduleDoc = {
    tutorId,
    recurringSchedule: cleanRecurring,
    openSlots: cleanOpen,
    closedSlots: cleanClosed,
    updatedAt: new Date().toISOString(),
    updatedBy: userName,
    senderId: CLIENT_INSTANCE_ID,
  };

  // Persist pending marker synchronously before async write
  markTutorSchedulePending(payload);

  const docPath = `school_state/${TUTOR_SCHEDULE_PREFIX}${tutorId}`;
  const prevQueue = tutorWriteQueues.get(tutorId) || Promise.resolve(true);

  const nextTask = prevQueue
    .catch(() => true)
    .then(async (): Promise<boolean> => {
      try {
        const docRef = doc(db, 'school_state', `${TUTOR_SCHEDULE_PREFIX}${tutorId}`);
        await setDoc(docRef, payload);
        clearTutorSchedulePending(tutorId, payload.updatedAt);
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, docPath, false);
        return false;
      }
    });

  tutorWriteQueues.set(tutorId, nextTask);
  return nextTask;
}

/**
 * Flushes any pending tutor schedule saves stored in localStorage (e.g., if the user
 * reloaded the page before an earlier cloud write completed).
 */
export async function flushPendingTutorSchedules(): Promise<number> {
  const pending = getPendingTutorSchedules();
  const entries = Object.values(pending);
  if (entries.length === 0) return 0;

  let flushed = 0;
  await Promise.all(
    entries.map(async (item) => {
      if (!item || !item.tutorId) return;
      const ok = await saveTutorScheduleToCloud(
        item.tutorId,
        item.recurringSchedule || {},
        item.openSlots || {},
        item.closedSlots || {},
        item.updatedBy || 'Преподаватель'
      );
      if (ok) flushed++;
    })
  );
  return flushed;
}

// ---------- Real-time Subscription (main_crm_state + all tutor_schedule_* docs) ----------

export function subscribeToSchoolState(
  onData: (data: SchoolSyncData) => void,
  onError?: (error: unknown) => void
) {
  const colRef = collection(db, 'school_state');

  return onSnapshot(
    colRef,
    (querySnapshot) => {
      // Skip pure local latency-compensation snapshots where nothing came from server yet
      if (querySnapshot.metadata.hasPendingWrites && querySnapshot.metadata.fromCache) {
        return;
      }

      let mainRaw: Partial<SchoolSyncData> | null = null;
      const tutorSchedules: Record<string, TutorScheduleDoc> = {};

      querySnapshot.forEach((docSnap) => {
        if (docSnap.id === STATE_DOC_ID) {
          mainRaw = docSnap.data() as Partial<SchoolSyncData>;
        } else if (docSnap.id.startsWith(TUTOR_SCHEDULE_PREFIX)) {
          const tutorId = docSnap.id.slice(TUTOR_SCHEDULE_PREFIX.length);
          const raw = docSnap.data() as Partial<TutorScheduleDoc>;
          tutorSchedules[tutorId] = {
            tutorId,
            recurringSchedule: cleanBooleanMap(raw.recurringSchedule),
            openSlots: cleanBooleanMap(raw.openSlots),
            closedSlots: cleanBooleanMap(raw.closedSlots),
            updatedAt: raw.updatedAt || new Date().toISOString(),
            updatedBy: raw.updatedBy || 'Преподаватель',
            senderId: raw.senderId,
          };
        }
      });

      if (mainRaw) {
        const rawData = mainRaw as Partial<SchoolSyncData>;
        const cleanedSlots = cleanBooleanMap(rawData.openSlots);
        const cleanedClosed = cleanBooleanMap(rawData.closedSlots);

        const data: SchoolSyncData = {
          appointments: Array.isArray(rawData.appointments) ? rawData.appointments : [],
          openSlots: cleanedSlots,
          closedSlots: cleanedClosed,
          tutors: Array.isArray(rawData.tutors) ? rawData.tutors : [],
          managers: Array.isArray(rawData.managers) ? rawData.managers : [],
          deletedTutorIds: Array.isArray(rawData.deletedTutorIds) ? rawData.deletedTutorIds : [],
          tutorSchedules,
          updatedAt: rawData.updatedAt || new Date().toISOString(),
          updatedBy: rawData.updatedBy || 'Сотрудник',
          senderId: rawData.senderId,
        };

        onData(data);
      } else {
        onData({
          appointments: [],
          openSlots: {},
          closedSlots: {},
          tutors: [],
          managers: [],
          deletedTutorIds: [],
          tutorSchedules,
          updatedAt: new Date().toISOString(),
          updatedBy: 'Начальная инициализация',
        });
      }
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'school_state', false);
      if (onError) onError(err);
    }
  );
}

// ---------- Core State Push (Serialized queue, never cancels scoped saves) ----------

let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let coreWriteQueue: Promise<boolean> = Promise.resolve(true);

function enqueueCoreWrite(task: () => Promise<boolean>): Promise<boolean> {
  const next = coreWriteQueue.catch(() => true).then(task);
  coreWriteQueue = next;
  return next;
}

export function pushSchoolStateToCloud(
  data: {
    appointments: Appointment[];
    openSlots: Record<string, boolean>;
    closedSlots?: Record<string, boolean>;
    tutors: Tutor[];
    managers: Manager[];
  },
  userName: string = 'Сотрудник',
  immediate: boolean = false,
  options?: SyncPushOptions
): Promise<boolean> {
  const performSave = async (): Promise<boolean> => {
    const docPath = `school_state/${STATE_DOC_ID}`;
    try {
      const docRef = doc(db, 'school_state', STATE_DOC_ID);
      const cleanLocalSlots = cleanBooleanMap(data.openSlots);
      const cleanLocalClosed = cleanBooleanMap(data.closedSlots);

      await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(docRef);

        let remoteTutors: Tutor[] = [];
        let remoteSlots: Record<string, boolean> = {};
        let remoteClosed: Record<string, boolean> = {};
        let remoteAppointments: Appointment[] = [];
        let remoteManagers: Manager[] = [];
        let remoteDeletedIds: string[] = [];

        if (snap.exists()) {
          const raw = snap.data() as Partial<SchoolSyncData>;
          if (Array.isArray(raw.tutors)) remoteTutors = raw.tutors;
          if (raw.openSlots && typeof raw.openSlots === 'object') remoteSlots = raw.openSlots;
          if (raw.closedSlots && typeof raw.closedSlots === 'object') remoteClosed = raw.closedSlots;
          if (Array.isArray(raw.appointments)) remoteAppointments = raw.appointments;
          if (Array.isArray(raw.managers)) remoteManagers = raw.managers;
          if (Array.isArray(raw.deletedTutorIds)) remoteDeletedIds = raw.deletedTutorIds;
        }

        const deletedSet = new Set<string>(remoteDeletedIds);
        if (options?.deletedTutorId) {
          deletedSet.add(options.deletedTutorId);
        }

        // 1. Tutors merging: preserve recurringSchedule if remote has newer/existing one and local didn't override
        const tutorMap = new Map<string, Tutor>();
        remoteTutors.forEach((t) => {
          if (!deletedSet.has(t.id)) {
            tutorMap.set(t.id, t);
          }
        });
        data.tutors.forEach((t) => {
          if (!deletedSet.has(t.id)) {
            const existing = tutorMap.get(t.id);
            tutorMap.set(t.id, {
              ...existing,
              ...t,
              recurringSchedule: t.recurringSchedule ?? existing?.recurringSchedule,
            });
          }
        });
        const mergedTutors = Array.from(tutorMap.values());

        // 2. Open Slots & Closed Slots merging (scoped when specified)
        const mergedSlots: Record<string, boolean> = {};
        const mergedClosed: Record<string, boolean> = {};

        if (options?.scopedTutorId) {
          const scopedPrefix = `${options.scopedTutorId}_`;
          Object.entries(remoteSlots).forEach(([k, v]) => {
            if (v === true && !k.startsWith(scopedPrefix)) {
              mergedSlots[k] = true;
            }
          });
          Object.entries(cleanLocalSlots).forEach(([k, v]) => {
            if (v === true && k.startsWith(scopedPrefix)) {
              mergedSlots[k] = true;
            }
          });

          Object.entries(remoteClosed).forEach(([k, v]) => {
            if (v === true && !k.startsWith(scopedPrefix)) {
              mergedClosed[k] = true;
            }
          });
          Object.entries(cleanLocalClosed).forEach(([k, v]) => {
            if (v === true && k.startsWith(scopedPrefix)) {
              mergedClosed[k] = true;
            }
          });
        } else {
          Object.entries(remoteSlots).forEach(([k, v]) => {
            if (v === true) mergedSlots[k] = true;
          });
          Object.entries(cleanLocalSlots).forEach(([k, v]) => {
            if (v === true) mergedSlots[k] = true;
          });

          Object.entries(remoteClosed).forEach(([k, v]) => {
            if (v === true) mergedClosed[k] = true;
          });
          Object.entries(cleanLocalClosed).forEach(([k, v]) => {
            if (v === true) mergedClosed[k] = true;
          });
        }

        // Remove slots of deleted tutors
        if (deletedSet.size > 0) {
          [mergedSlots, mergedClosed].forEach((targetMap) => {
            Object.keys(targetMap).forEach((k) => {
              const firstUnderscore = k.indexOf('_');
              if (firstUnderscore !== -1) {
                const tutId = k.slice(0, firstUnderscore);
                if (deletedSet.has(tutId)) {
                  delete targetMap[k];
                }
              }
            });
          });
        }

        // 3. Appointments merging: local state takes precedence for deletions/updates when non-empty
        const appMap = new Map<string, Appointment>();
        remoteAppointments.forEach((a) => appMap.set(a.id, a));
        data.appointments.forEach((a) => appMap.set(a.id, a));
        const mergedAppointments = Array.from(appMap.values());

        // 4. Managers
        const mgrMap = new Map<string, Manager>();
        remoteManagers.forEach((m) => mgrMap.set(m.id, m));
        data.managers.forEach((m) => mgrMap.set(m.id, m));
        const mergedManagers = Array.from(mgrMap.values());

        const payload: SchoolSyncData = {
          appointments: mergedAppointments,
          openSlots: mergedSlots,
          closedSlots: mergedClosed,
          tutors: mergedTutors,
          managers: mergedManagers,
          deletedTutorIds: Array.from(deletedSet),
          updatedAt: new Date().toISOString(),
          updatedBy: userName,
          senderId: CLIENT_INSTANCE_ID,
        };

        transaction.set(docRef, payload);
      });

      return true;
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, docPath, false);
      try {
        const docRef = doc(db, 'school_state', STATE_DOC_ID);
        const snap = await getDoc(docRef);
        let remoteTutors: Tutor[] = [];
        let remoteSlots: Record<string, boolean> = {};
        let remoteClosed: Record<string, boolean> = {};
        let remoteDeletedIds: string[] = [];
        if (snap.exists()) {
          const raw = snap.data() as Partial<SchoolSyncData>;
          if (Array.isArray(raw.tutors)) remoteTutors = raw.tutors;
          if (raw.openSlots && typeof raw.openSlots === 'object') remoteSlots = raw.openSlots;
          if (raw.closedSlots && typeof raw.closedSlots === 'object') remoteClosed = raw.closedSlots;
          if (Array.isArray(raw.deletedTutorIds)) remoteDeletedIds = raw.deletedTutorIds;
        }

        const deletedSet = new Set<string>(remoteDeletedIds);
        if (options?.deletedTutorId) deletedSet.add(options.deletedTutorId);

        const tutorMap = new Map<string, Tutor>();
        remoteTutors.forEach((t) => {
          if (!deletedSet.has(t.id)) tutorMap.set(t.id, t);
        });
        data.tutors.forEach((t) => {
          if (!deletedSet.has(t.id)) tutorMap.set(t.id, t);
        });

        const fallbackPayload: SchoolSyncData = {
          appointments: data.appointments,
          openSlots: { ...cleanBooleanMap(remoteSlots), ...cleanBooleanMap(data.openSlots) },
          closedSlots: { ...cleanBooleanMap(remoteClosed), ...cleanBooleanMap(data.closedSlots) },
          tutors: Array.from(tutorMap.values()),
          managers: data.managers,
          deletedTutorIds: Array.from(deletedSet),
          updatedAt: new Date().toISOString(),
          updatedBy: userName,
          senderId: CLIENT_INSTANCE_ID,
        };

        await setDoc(docRef, fallbackPayload);
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, docPath, false);
        return false;
      }
    }
  };

  if (immediate || options?.scopedTutorId || options?.deletedTutorId) {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    return enqueueCoreWrite(performSave);
  }

  if (debounceTimer) {
    clearTimeout(debounceTimer);
  }
  return new Promise((resolve) => {
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      enqueueCoreWrite(performSave).then(resolve);
    }, 350);
  });
}
