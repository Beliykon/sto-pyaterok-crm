import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Tutor, Appointment, Manager, CurrentUser, TrialSalesResult, PostLessonFeedback, LessonHomework, ConfirmationStatus } from './lib/types';
import { TUTORS, INITIAL_MANAGERS, getInitialAppointments } from './lib/mockData';
import ScheduleGrid from './components/ScheduleGrid';
import BookingsList from './components/BookingsList';
import FastBookingModal from './components/FastBookingModal';
import LessonDetailModal from './components/LessonDetailModal';
import RescheduleModal from './components/RescheduleModal';
import DatePickerModal from './components/DatePickerModal';
import TutorManagerModal from './components/TutorManagerModal';
import AuthModal from './components/AuthModal';
import TutorSlotsModal from './components/TutorSlotsModal';
import AnalyticsModal from './components/AnalyticsModal';
import SyncModal from './components/SyncModal';
import { PermanentLinkModal } from './components/PermanentLinkModal';
import { copyTextToClipboard } from './lib/clipboardUtils';
import { getRuWeekRange } from './lib/dateUtils';
import { 
  startOfWeek, 
  addDays, 
  format, 
  isSameDay 
} from 'date-fns';
import { 
  Calendar as CalendarIcon, 
  Grid3X3, 
  List, 
  Plus, 
  ChevronLeft, 
  ChevronRight,
  Search,
  CheckCircle2,
  X,
  User,
  Sparkles,
  Users,
  Briefcase,
  ShieldCheck,
  Lock,
  Award,
  Crown,
  TrendingUp,
  Zap,
  Target,
  GraduationCap,
  Filter,
  Share2,
  Cloud,
  Wifi,
  BookOpen,
  Smartphone,
  Bot,
  AlertTriangle
} from 'lucide-react';
import TelegramBotModal from './components/TelegramBotModal';
import UserGuideModal from './components/UserGuideModal';
import { 
  sendTelegramMessage, 
  formatBookingNotification, 
  formatRescheduleNotification, 
  formatCancelNotification 
} from './lib/telegramService';
import { 
  subscribeToSchoolState, 
  pushSchoolStateToCloud, 
  saveTutorScheduleToCloud,
  flushPendingTutorSchedules,
  getPendingTutorSchedules,
  isFirestoreQuotaExhausted 
} from './lib/syncService';
import { 
  matchesGradeFilter, 
  matchesGoalFilter, 
  matchesLessonTypeFilter, 
  tutorMatchesFilters 
} from './lib/filterUtils';
import {
  SCHEDULE_HOURS,
  isTutorSlotAvailable,
  toggleDateSlot,
  filterMapByTutorId,
  replaceTutorEntriesInMap,
} from './lib/scheduleUtils';

const SUBJECT_PILLS = [
  { id: 'all', label: 'Все предметы' },
  { id: 'математика', label: 'Математика' },
  { id: 'русский', label: 'Русский язык' },
  { id: 'обществознание', label: 'Обществознание' },
  { id: 'английский', label: 'Английский' },
  { id: 'физика', label: 'Физика' },
  { id: 'химия', label: 'Химия / Биология' },
  { id: 'история', label: 'История' },
];

const GRADE_PILLS = [
  { id: 'all', label: 'Все классы' },
  { id: '1-4', label: '1–4 кл' },
  { id: '5-8', label: '5–8 кл' },
  { id: '9', label: '9 кл (ОГЭ)' },
  { id: '10', label: '10 кл' },
  { id: '11', label: '11 кл (ЕГЭ)' },
];

const GOAL_PILLS = [
  { id: 'all', label: 'Все цели' },
  { id: 'ege', label: '🎯 ЕГЭ' },
  { id: 'oge', label: '📘 ОГЭ' },
  { id: 'olympiad', label: '🏆 Олимпиады' },
  { id: 'grades', label: '📈 Успеваемость' },
];

export default function App() {
  // Current logged in user (Admin or Tutor)
  const [currentUser, setCurrentUser] = useState<CurrentUser>(() => {
    const saved = localStorage.getItem('stopyaterok_user');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.role === 'manager') {
          return {
            id: 'admin',
            name: 'Руководитель (Администратор)',
            role: 'admin',
          };
        }
        return parsed;
      } catch (e) {
        console.error('Failed to parse user', e);
      }
    }
    return {
      id: 'admin',
      name: 'Руководитель (Администратор)',
      role: 'admin',
    };
  });

  const [selectedTutorId, setSelectedTutorId] = useState<string>(() => {
    return currentUser.tutorId || TUTORS[0].id;
  });



  // Active view: 'grid' | 'list' (for schedule view)
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // Selected date & filters (Subject, Grade, Goal, Type)
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [selectedGradeFilter, setSelectedGradeFilter] = useState<string>('all');
  const [selectedGoalFilter, setSelectedGoalFilter] = useState<string>('all');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Tutors (persisted to localStorage)
  const [tutors, setTutors] = useState<Tutor[]>(() => {
    const saved = localStorage.getItem('stopyaterok_tutors');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length >= 50 && !parsed.some(t => t.id === 'tutor-1')) {
          return parsed;
        }
      } catch (e) {
        console.error('Failed to parse saved tutors', e);
      }
    }
    return TUTORS;
  });

  // Managers (persisted to localStorage)
  const [managers, setManagers] = useState<Manager[]>(() => {
    const saved = localStorage.getItem('stopyaterok_managers');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error('Failed to parse saved managers', e);
      }
    }
    return INITIAL_MANAGERS;
  });

  // Appointments (persisted to localStorage)
  const [appointments, setAppointments] = useState<Appointment[]>(() => {
    const saved = localStorage.getItem('stopyaterok_appointments');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error('Failed to parse saved appointments', e);
      }
    }
    return getInitialAppointments();
  });

  // Tutor Open Windows (Slots) State
  const [openSlots, setOpenSlots] = useState<Record<string, boolean>>(() => {
    const saved = localStorage.getItem('stopyaterok_open_slots');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error('Failed to parse open slots', e);
      }
    }
    // Initialize default available windows across current and next week
    const initial: Record<string, boolean> = {};
    const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 });
    for (let d = 0; d < 14; d++) {
      const dayDate = addDays(weekStart, d);
      const dayStr = format(dayDate, 'yyyy-MM-dd');
      const dayOfWeek = dayDate.getDay() === 0 ? 7 : dayDate.getDay();

      TUTORS.forEach(t => {
        if (t.availableDays.includes(dayOfWeek)) {
          ['10:00', '14:00', '16:00', '18:00', '19:00'].forEach(time => {
            initial[`${t.id}_${dayStr}_${time}`] = true;
          });
        }
      });
    }
    return initial;
  });

  // Tutor Closed Slot Exceptions (persisted to localStorage)
  const [closedSlots, setClosedSlots] = useState<Record<string, boolean>>(() => {
    const saved = localStorage.getItem('stopyaterok_closed_slots');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error('Failed to parse closed slots', e);
      }
    }
    return {};
  });

  // Refs for synchronous access in async cloud/toggle handlers
  const tutorsRef = useRef(tutors);
  const managersRef = useRef(managers);
  const appointmentsRef = useRef(appointments);
  const openSlotsRef = useRef(openSlots);
  const closedSlotsRef = useRef(closedSlots);
  const currentUserRef = useRef(currentUser);

  tutorsRef.current = tutors;
  managersRef.current = managers;
  appointmentsRef.current = appointments;
  openSlotsRef.current = openSlots;
  closedSlotsRef.current = closedSlots;
  currentUserRef.current = currentUser;

  // Save to localStorage
  useEffect(() => {
    localStorage.setItem('stopyaterok_user', JSON.stringify(currentUser));
  }, [currentUser]);

  useEffect(() => {
    localStorage.setItem('stopyaterok_tutors', JSON.stringify(tutors));
  }, [tutors]);

  useEffect(() => {
    localStorage.setItem('stopyaterok_managers', JSON.stringify(managers));
  }, [managers]);

  useEffect(() => {
    localStorage.setItem('stopyaterok_appointments', JSON.stringify(appointments));
  }, [appointments]);

  useEffect(() => {
    localStorage.setItem('stopyaterok_open_slots', JSON.stringify(openSlots));
  }, [openSlots]);

  useEffect(() => {
    localStorage.setItem('stopyaterok_closed_slots', JSON.stringify(closedSlots));
  }, [closedSlots]);

  // Support permanent direct links via ?tutor=... or ?role=... or ?manager=...
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const hash = window.location.hash.replace(/^#\/?/, '');
      const hashParams = new URLSearchParams(hash.includes('?') ? hash.split('?')[1] : hash);

      const handleCheckUrlParams = () => {
        try {
          const urlParams = new URLSearchParams(window.location.search);
          const hash = window.location.hash.replace(/^#\/?/, '');
          const hashParams = new URLSearchParams(hash.includes('?') ? hash.split('?')[1] : hash);

          const tutorParam = urlParams.get('tutor') || hashParams.get('tutor') || (hash.startsWith('tutor=') ? hash.split('=')[1] : null);
          const roleParam = urlParams.get('role') || hashParams.get('role');
          const managerParam = urlParams.get('manager') || hashParams.get('manager');

          if (tutorParam && tutors.length > 0) {
            const decoded = decodeURIComponent(tutorParam).trim().toLowerCase();
            const matched = tutors.find(t => 
              t.id.toLowerCase() === decoded ||
              t.name.toLowerCase() === decoded ||
              t.name.toLowerCase().includes(decoded) ||
              t.shortName.toLowerCase().includes(decoded)
            );
            if (matched) {
              const user: CurrentUser = {
                id: matched.id,
                name: matched.name,
                role: 'tutor',
                tutorId: matched.id,
                avatar: matched.avatar,
              };
              setCurrentUser(user);
              setSelectedTutorId(matched.id);
              localStorage.setItem('stopyaterok_user', JSON.stringify(user));
            }
          } else if (roleParam === 'admin' || roleParam === 'manager' || managerParam) {
            const adminUser: CurrentUser = {
              id: 'admin',
              name: 'Руководитель (Администратор)',
              role: 'admin',
            };
            setCurrentUser(adminUser);
            localStorage.setItem('stopyaterok_user', JSON.stringify(adminUser));
          }
        } catch (e) {
          console.warn('URL parsing error', e);
        }
      };

      handleCheckUrlParams();
      window.addEventListener('popstate', handleCheckUrlParams);
      return () => {
        window.removeEventListener('popstate', handleCheckUrlParams);
      };
    } catch (e) {
      console.warn('URL effect error', e);
    }
  }, [tutors.length]);

  // Real-time Cloud Synchronization status
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'connected' | 'syncing' | 'offline'>('connected');
  const [lastSyncTime, setLastSyncTime] = useState<string>('Онлайн');
  const hasLoadedCloudRef = React.useRef(false);
  const isRemoteUpdate = React.useRef(false);
  const lastPushedStateRef = React.useRef<string>('');
  const tutorForSlotsModalRef = React.useRef<Tutor | null>(null);

  // 1. Subscribe to Cloud Updates from other team members in real-time
  useEffect(() => {
    let flushedPendingOnce = false;

    const unsubscribe = subscribeToSchoolState(
      (data) => {
        if (data) {
          hasLoadedCloudRef.current = true;
          isRemoteUpdate.current = true;

          const deletedSet = new Set<string>(data.deletedTutorIds || []);
          const pendingTutorMap = getPendingTutorSchedules();
          const activeModalTutorId = tutorForSlotsModalRef.current?.id;
          const tutorSchedules = data.tutorSchedules || {};

          // Merge tutors + recurringSchedule (protecting any tutor with pending unsent local edits)
          const baseTutors =
            data.tutors && Array.isArray(data.tutors) && data.tutors.length > 0
              ? data.tutors.filter((t) => !deletedSet.has(t.id) && t.id !== 'tutor-1')
              : tutorsRef.current.filter((t) => !deletedSet.has(t.id) && t.id !== 'tutor-1');

          const localTutorById = new Map<string, Tutor>();
          tutorsRef.current.forEach((t) => localTutorById.set(t.id, t));

          const mergedTutors = baseTutors.map((t) => {
            const isProtected = Boolean(pendingTutorMap[t.id] || activeModalTutorId === t.id);
            if (isProtected) {
              const localTutor = localTutorById.get(t.id);
              return {
                ...t,
                recurringSchedule:
                  pendingTutorMap[t.id]?.recurringSchedule ??
                  localTutor?.recurringSchedule ??
                  t.recurringSchedule,
              };
            }
            const dedicatedSchedule = tutorSchedules[t.id];
            if (dedicatedSchedule) {
              return {
                ...t,
                recurringSchedule: dedicatedSchedule.recurringSchedule,
              };
            }
            return t;
          });

          setTutors(mergedTutors);
          tutorsRef.current = mergedTutors;
          localStorage.setItem('stopyaterok_tutors', JSON.stringify(mergedTutors));

          // Merge openSlots and closedSlots per tutor:
          // Priority: pending/active local edits > dedicated tutor_schedule_{id} doc > main_crm_state
          const nextOpen: Record<string, boolean> = {};
          const nextClosed: Record<string, boolean> = {};

          const remoteOpen = data.openSlots || {};
          const remoteClosed = data.closedSlots || {};

          Object.entries(remoteOpen).forEach(([k, v]) => {
            if (v !== true) return;
            const firstIdx = k.indexOf('_');
            const tutId = firstIdx !== -1 ? k.slice(0, firstIdx) : '';
            if (tutId && (pendingTutorMap[tutId] || activeModalTutorId === tutId || tutorSchedules[tutId] || deletedSet.has(tutId))) {
              return;
            }
            nextOpen[k] = true;
          });

          Object.entries(remoteClosed).forEach(([k, v]) => {
            if (v !== true) return;
            const firstIdx = k.indexOf('_');
            const tutId = firstIdx !== -1 ? k.slice(0, firstIdx) : '';
            if (tutId && (pendingTutorMap[tutId] || activeModalTutorId === tutId || tutorSchedules[tutId] || deletedSet.has(tutId))) {
              return;
            }
            nextClosed[k] = true;
          });

          // Apply authoritative dedicated tutor_schedule_* docs
          Object.values(tutorSchedules).forEach((schedDoc) => {
            if (deletedSet.has(schedDoc.tutorId)) return;
            if (pendingTutorMap[schedDoc.tutorId] || activeModalTutorId === schedDoc.tutorId) return;
            Object.entries(schedDoc.openSlots || {}).forEach(([k, v]) => {
              if (v === true) nextOpen[k] = true;
            });
            Object.entries(schedDoc.closedSlots || {}).forEach(([k, v]) => {
              if (v === true) nextClosed[k] = true;
            });
          });

          // Preserve local slots for any tutor with pending writes or open modal
          const protectedIds = new Set<string>(Object.keys(pendingTutorMap));
          if (activeModalTutorId) protectedIds.add(activeModalTutorId);

          protectedIds.forEach((tutId) => {
            const pendingDoc = pendingTutorMap[tutId];
            if (pendingDoc) {
              Object.entries(pendingDoc.openSlots || {}).forEach(([k, v]) => {
                if (v === true) nextOpen[k] = true;
              });
              Object.entries(pendingDoc.closedSlots || {}).forEach(([k, v]) => {
                if (v === true) nextClosed[k] = true;
              });
            } else {
              const localOpen = filterMapByTutorId(openSlotsRef.current, tutId);
              const localClosed = filterMapByTutorId(closedSlotsRef.current, tutId);
              Object.assign(nextOpen, localOpen);
              Object.assign(nextClosed, localClosed);
            }
          });

          setOpenSlots(nextOpen);
          openSlotsRef.current = nextOpen;
          localStorage.setItem('stopyaterok_open_slots', JSON.stringify(nextOpen));

          setClosedSlots(nextClosed);
          closedSlotsRef.current = nextClosed;
          localStorage.setItem('stopyaterok_closed_slots', JSON.stringify(nextClosed));

          if (data.appointments && Array.isArray(data.appointments) && data.appointments.length > 0) {
            setAppointments(data.appointments);
            appointmentsRef.current = data.appointments;
            localStorage.setItem('stopyaterok_appointments', JSON.stringify(data.appointments));
          }

          if (data.managers && Array.isArray(data.managers) && data.managers.length > 0) {
            setManagers(data.managers);
            managersRef.current = data.managers;
            localStorage.setItem('stopyaterok_managers', JSON.stringify(data.managers));
          }

          setCloudSyncStatus('connected');
          setLastSyncTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));

          if (!flushedPendingOnce) {
            flushedPendingOnce = true;
            flushPendingTutorSchedules().catch(() => {});
          }
        }
      },
      (err) => {
        console.warn('Sync connection warning:', err);
        setCloudSyncStatus('offline');
        setLastSyncTime('Переподключение...');
      }
    );

    const handleOnline = () => {
      flushPendingTutorSchedules().catch(() => {});
    };
    window.addEventListener('online', handleOnline);

    // Safety timeout: ensure local user actions are enabled even if offline
    const safetyTimer = setTimeout(() => {
      if (!hasLoadedCloudRef.current) {
        hasLoadedCloudRef.current = true;
      }
    }, 3500);

    return () => {
      clearTimeout(safetyTimer);
      window.removeEventListener('online', handleOnline);
      unsubscribe();
    };
  }, []);

  // 2. Automatically push core CRM changes (appointments, managers, tutor profiles) to Cloud
  // Per-tutor slot/recurring schedule saves go independently via saveTutorScheduleToCloud so they never collide or cancel!
  useEffect(() => {
    if (!hasLoadedCloudRef.current) {
      return;
    }

    if (isRemoteUpdate.current) {
      isRemoteUpdate.current = false;
      lastPushedStateRef.current = JSON.stringify({ appointments, tutors, managers });
      return;
    }

    const currentState = JSON.stringify({ appointments, tutors, managers });
    if (currentState === lastPushedStateRef.current) {
      return;
    }
    lastPushedStateRef.current = currentState;

    setCloudSyncStatus('syncing');
    pushSchoolStateToCloud(
      {
        appointments,
        openSlots: openSlotsRef.current,
        closedSlots: closedSlotsRef.current,
        tutors,
        managers,
      },
      currentUser.name
    ).then((success) => {
      if (success) {
        setCloudSyncStatus('connected');
        setLastSyncTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      }
    });
  }, [appointments, tutors, managers, currentUser.name]);

  // Management modals state
  const [isTutorManagerOpen, setIsTutorManagerOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isAnalyticsOpen, setIsAnalyticsOpen] = useState(false);
  const [isSyncOpen, setIsSyncOpen] = useState(false);
  const [isPermanentLinkModalOpen, setIsPermanentLinkModalOpen] = useState(false);
  const [isTelegramModalOpen, setIsTelegramModalOpen] = useState(false);
  const [isUserGuideOpen, setIsUserGuideOpen] = useState(false);
  const [userGuideTab, setUserGuideTab] = useState<'tutors' | 'managers' | 'troubleshooting' | 'pwa'>('tutors');
  const [tutorForSlotsModal, setTutorForSlotsModal] = useState<Tutor | null>(null);
  useEffect(() => {
    tutorForSlotsModalRef.current = tutorForSlotsModal;
  }, [tutorForSlotsModal]);

  // Booking & Lesson modals state
  const [isBookingOpen, setIsBookingOpen] = useState(false);
  const [bookingPrefill, setBookingPrefill] = useState<{
    tutorId?: string;
    date?: string;
    time?: string;
  }>({});
  const [selectedLesson, setSelectedLesson] = useState<Appointment | null>(null);
  const [rescheduleLesson, setRescheduleLesson] = useState<Appointment | null>(null);
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(curr => (curr === msg ? null : curr));
    }, 3500);
  };

  // Save complete schedule (permanent recurring + one-off openSlots + date exceptions closedSlots) for one tutor
  const handleSaveTutorSchedule = async (
    tutorId: string,
    recurringSchedule: Record<string, boolean>,
    tutorOpenSlots: Record<string, boolean>,
    tutorClosedSlots: Record<string, boolean>
  ): Promise<boolean> => {
    const nextTutors = tutorsRef.current.map((t) =>
      t.id === tutorId ? { ...t, recurringSchedule } : t
    );
    const nextOpenSlots = replaceTutorEntriesInMap(openSlotsRef.current, tutorId, tutorOpenSlots);
    const nextClosedSlots = replaceTutorEntriesInMap(closedSlotsRef.current, tutorId, tutorClosedSlots);

    tutorsRef.current = nextTutors;
    openSlotsRef.current = nextOpenSlots;
    closedSlotsRef.current = nextClosedSlots;

    localStorage.setItem('stopyaterok_tutors', JSON.stringify(nextTutors));
    localStorage.setItem('stopyaterok_open_slots', JSON.stringify(nextOpenSlots));
    localStorage.setItem('stopyaterok_closed_slots', JSON.stringify(nextClosedSlots));

    setTutors(nextTutors);
    setOpenSlots(nextOpenSlots);
    setClosedSlots(nextClosedSlots);

    setCloudSyncStatus('syncing');
    const savedOk = await saveTutorScheduleToCloud(
      tutorId,
      recurringSchedule,
      tutorOpenSlots,
      tutorClosedSlots,
      currentUserRef.current.name
    );

    if (savedOk) {
      setCloudSyncStatus('connected');
      setLastSyncTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      const targetName = nextTutors.find((t) => t.id === tutorId)?.shortName || 'преподавателя';
      showToast(`Расписание (${targetName}) сохранено в облаке ✓`);
    } else {
      setCloudSyncStatus('offline');
      showToast('Сохранено локально. Проверьте интернет для синхронизации с облаком');
    }

    return savedOk;
  };

  // Free slots counter for the selected date taking permanent + one-off + exceptions + filters into account
  const freeSlotsCount = useMemo(() => {
    const dayStr = format(selectedDate, 'yyyy-MM-dd');
    let count = 0;
    const eligibleTutors = tutors.filter(t => {
      if (currentUser.role === 'tutor' && currentUser.tutorId && t.id !== currentUser.tutorId) {
        return false;
      }
      return tutorMatchesFilters(
        t,
        {
          subject: selectedSubject,
          grade: selectedGradeFilter,
          goal: selectedGoalFilter,
          type: selectedTypeFilter,
        },
        appointments
      );
    });

    const dayAppointments = appointments.filter(
      a => a.date === dayStr && a.status !== 'cancelled'
    );

    const now = new Date();
    const isToday = isSameDay(selectedDate, now);
    const nowTimeStr = format(now, 'HH:mm');

    eligibleTutors.forEach(t => {
      SCHEDULE_HOURS.forEach(time => {
        if (isToday && time <= nowTimeStr) {
          return;
        }
        const isBooked = dayAppointments.some(a => a.tutorId === t.id && a.startTime === time);
        if (isBooked) return;

        if (isTutorSlotAvailable(t, dayStr, time, openSlots, closedSlots)) {
          count++;
        }
      });
    });

    return count;
  }, [selectedDate, selectedSubject, selectedGradeFilter, selectedGoalFilter, selectedTypeFilter, tutors, appointments, openSlots, closedSlots, currentUser]);

  // Handle Tutor CRUD
  const handleAddTutor = (newTutorData: Omit<Tutor, 'id'>) => {
    const newTutor: Tutor = {
      ...newTutorData,
      id: `tutor-${Date.now()}`,
    };
    setTutors(prev => {
      const next = [...prev, newTutor];
      localStorage.setItem('stopyaterok_tutors', JSON.stringify(next));
      pushSchoolStateToCloud(
        { appointments, openSlots, tutors: next, managers },
        currentUser.name,
        true
      );
      return next;
    });
    showToast(`Преподаватель ${newTutor.name} добавлен и сохранен в облаке ✓`);
  };

  const handleUpdateTutor = (updated: Tutor) => {
    setTutors(prev => {
      const next = prev.map(t => (t.id === updated.id ? updated : t));
      localStorage.setItem('stopyaterok_tutors', JSON.stringify(next));
      pushSchoolStateToCloud(
        { appointments, openSlots, tutors: next, managers },
        currentUser.name,
        true
      );
      return next;
    });
    showToast(`Профиль преподавателя ${updated.shortName} обновлен ✓`);
  };

  const handleDeleteTutor = (id: string) => {
    const target = tutors.find(t => t.id === id);
    setTutors(prev => {
      const next = prev.filter(t => t.id !== id);
      localStorage.setItem('stopyaterok_tutors', JSON.stringify(next));
      pushSchoolStateToCloud(
        { appointments, openSlots, tutors: next, managers },
        currentUser.name,
        true,
        { deletedTutorId: id }
      );
      return next;
    });
    showToast(`Преподаватель ${target?.name || ''} удален из системы ✓`);
  };

  // Handle Manager CRUD
  const handleAddManager = (newManagerData: Omit<Manager, 'id'>) => {
    const newManager: Manager = {
      ...newManagerData,
      id: `mgr-${Date.now()}`,
    };
    setManagers(prev => [...prev, newManager]);
    showToast(`Менеджер ${newManager.name} успешно добавлен`);
  };

  const handleUpdateManager = (updated: Manager) => {
    setManagers(prev => prev.map(m => (m.id === updated.id ? updated : m)));
    showToast(`Данные менеджера ${updated.name} сохранены`);
  };

  const handleDeleteManager = (id: string) => {
    const target = managers.find(m => m.id === id);
    setManagers(prev => prev.filter(m => m.id !== id));
    showToast(`Менеджер ${target?.name || ''} удален`);
  };

  // Switch role / Auth handler
  const handleSelectUser = (user: CurrentUser) => {
    setCurrentUser(user);
    if (user.role === 'tutor' && user.tutorId) {
      setSelectedTutorId(user.tutorId);
    }
    showToast(`Вы вошли как: ${user.name}`);
  };

  // Tutor Workspace: Submit Post-Lesson Feedback
  const handleSaveFeedback = (appointmentId: string, feedback: PostLessonFeedback) => {
    setAppointments(prev =>
      prev.map(app => {
        if (app.id === appointmentId) {
          return {
            ...app,
            status: 'completed',
            postLessonFeedback: feedback,
          };
        }
        return app;
      })
    );
    showToast('Рекомендация по курсу передана менеджеру отдела продаж! 🔥');
  };

  // Tutor Workspace: Save Lesson Context (whiteboard, notes, student goal)
  const handleSaveLessonContext = (appointmentId: string, notes: string, goal: string, whiteboardUrl: string) => {
    setAppointments(prev =>
      prev.map(app => {
        if (app.id === appointmentId) {
          return {
            ...app,
            tutorNotes: notes,
            studentGoal: goal,
            whiteboardUrl: whiteboardUrl,
          };
        }
        return app;
      })
    );
    showToast('Контекст урока сохранен ✓');
  };

  // Tutor Workspace: Save Homework
  const handleSaveHomework = (appointmentId: string, homework: LessonHomework) => {
    setAppointments(prev =>
      prev.map(app => {
        if (app.id === appointmentId) {
          return {
            ...app,
            homework: homework,
          };
        }
        return app;
      })
    );
    showToast('Домашнее задание обновлено ✓');
  };

  // Tutor Workspace: Update Tutor Ergonomics & Settings
  const handleUpdateTutorSettings = (tutorId: string, settings: Partial<Tutor>) => {
    setTutors(prev =>
      prev.map(t => (t.id === tutorId ? { ...t, ...settings } : t))
    );
    showToast('Настройки преподавателя сохранены ✓');
  };

  // Manager Workspace: Update Confirmation Status (Call reminder / confirmed)
  const handleUpdateConfirmationStatus = (appointmentId: string, status: ConfirmationStatus) => {
    setAppointments(prev =>
      prev.map(app => (app.id === appointmentId ? { ...app, confirmationStatus: status } : app))
    );
    showToast(status === 'confirmed' ? 'Урок подтвержден родителем ✓' : 'Статус напоминания обновлен');
  };

  // Week navigation
  const weekStart = useMemo(() => startOfWeek(selectedDate, { weekStartsOn: 1 }), [selectedDate]);
  const weekDays = useMemo(() => Array.from({ length: 7 }).map((_, i) => addDays(weekStart, i)), [weekStart]);

  const handlePrevWeek = () => {
    setSelectedDate(prev => addDays(prev, -7));
  };

  const handleNextWeek = () => {
    setSelectedDate(prev => addDays(prev, 7));
  };

  const handleToday = () => {
    setSelectedDate(new Date());
  };

  // Open booking modal
  const handleOpenBooking = (tutorId?: string, dateStr?: string, timeStr?: string) => {
    if (dateStr && timeStr) {
      const [year, month, day] = dateStr.split('-').map(Number);
      const [startH, startM] = timeStr.split(':').map(Number);
      const chosenDateTime = new Date(year, month - 1, day, startH, startM, 0, 0);
      if (chosenDateTime.getTime() < Date.now()) {
        showToast('Невозможно записать, т.к. время уже прошло');
        return;
      }
    }

    setBookingPrefill({
      tutorId: tutorId || (currentUser.role === 'tutor' ? currentUser.tutorId : undefined),
      date: dateStr || format(selectedDate, 'yyyy-MM-dd'),
      time: timeStr || '11:00',
    });
    setIsBookingOpen(true);
  };

  // Toggle single slot cleanly (handles both one-off slots and single-date exceptions for permanent schedule)
  const handleToggleSlot = (tutorId: string, dateStr: string, hour: string) => {
    const foundTutor = tutorsRef.current.find((t) => t.id === tutorId);
    const targetTutor: Pick<Tutor, 'id' | 'recurringSchedule'> = foundTutor || {
      id: tutorId,
      recurringSchedule: {},
    };
    const { nextOpenSlots, nextClosedSlots, becameOpen, wasRecurring } = toggleDateSlot(
      targetTutor,
      dateStr,
      hour,
      openSlotsRef.current,
      closedSlotsRef.current
    );

    openSlotsRef.current = nextOpenSlots;
    closedSlotsRef.current = nextClosedSlots;

    localStorage.setItem('stopyaterok_open_slots', JSON.stringify(nextOpenSlots));
    localStorage.setItem('stopyaterok_closed_slots', JSON.stringify(nextClosedSlots));

    setOpenSlots(nextOpenSlots);
    setClosedSlots(nextClosedSlots);

    if (becameOpen) {
      showToast('Свободное окно открыто и сохраняется в облако...');
    } else if (wasRecurring) {
      showToast('Окно закрыто только на этот день (постоянный график сохранён)');
    } else {
      showToast('Слот убран (окно закрыто)');
    }

    setCloudSyncStatus('syncing');
    saveTutorScheduleToCloud(
      tutorId,
      targetTutor.recurringSchedule || {},
      filterMapByTutorId(nextOpenSlots, tutorId),
      filterMapByTutorId(nextClosedSlots, tutorId),
      currentUserRef.current.name
    ).then((ok) => {
      if (ok) {
        setCloudSyncStatus('connected');
        setLastSyncTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      } else {
        setCloudSyncStatus('offline');
      }
    });
  };

  // Create Appointment
  const handleCreateAppointment = (data: Omit<Appointment, 'id' | 'createdAt' | 'status'>) => {
    // Validate past time
    const [year, month, day] = data.date.split('-').map(Number);
    const [startH, startM] = data.startTime.split(':').map(Number);
    const chosenDateTime = new Date(year, month - 1, day, startH, startM, 0, 0);
    if (chosenDateTime.getTime() < Date.now()) {
      showToast('Невозможно записать, т.к. время уже прошло');
      return;
    }

    const newAppointment: Appointment = {
      ...data,
      id: `app-${Date.now()}`,
      status: 'confirmed',
      createdAt: format(new Date(), 'yyyy-MM-dd HH:mm'),
    };

    setAppointments(prev => [...prev, newAppointment]);

    // Close one-off slot if present
    const slotKey = `${data.tutorId}_${data.date}_${data.startTime}`;
    if (openSlotsRef.current[slotKey]) {
      const next = { ...openSlotsRef.current };
      delete next[slotKey];
      openSlotsRef.current = next;
      localStorage.setItem('stopyaterok_open_slots', JSON.stringify(next));
      setOpenSlots(next);
    }

    // Send automated Telegram notification to school chat/channel
    try {
      const tgMsg = formatBookingNotification({
        studentName: data.studentName,
        grade: data.grade,
        subject: data.subject,
        tutorName: data.tutorName,
        date: data.date,
        startTime: data.startTime,
        endTime: data.endTime,
        parentPhone: data.parentPhone,
        type: data.type,
        notes: data.notes,
        mopRequestText: data.mopRequest?.requestText,
        meetingUrl: data.meetingUrl,
      });
      sendTelegramMessage(tgMsg).catch(() => {});
    } catch (e) {
      console.warn('Failed to dispatch telegram notification', e);
    }

    showToast(`Ученик ${data.studentName} успешно записан к ${data.tutorName}`);
  };

  // Reschedule Appointment (Drag & Drop or Modal)
  const handleReschedule = (
    appointmentId: string,
    newTutorId: string,
    newDate: string,
    newStartTime: string
  ) => {
    const targetTutor = tutors.find(t => t.id === newTutorId);
    if (!targetTutor) return;

    // 1. Check if target time is in the past
    const [year, month, day] = newDate.split('-').map(Number);
    const [startH, startM] = newStartTime.split(':').map(Number);
    const chosenDateTime = new Date(year, month - 1, day, startH, startM, 0, 0);
    if (chosenDateTime.getTime() < Date.now()) {
      showToast('Невозможно перенести: выбранное время уже прошло');
      return;
    }

    // 2. Check if target slot is already occupied by another active appointment
    const isConflict = appointments.some(
      a => a.id !== appointmentId &&
           a.tutorId === newTutorId &&
           a.date === newDate &&
           a.startTime === newStartTime &&
           a.status !== 'cancelled'
    );
    if (isConflict) {
      showToast('Невозможно перенести: этот слот уже занят другим уроком');
      return;
    }

    // Calculate new end time (+1 hour)
    const [h, m] = newStartTime.split(':').map(Number);
    const endH = String(h + 1).padStart(2, '0');
    const newEndTime = `${endH}:${String(m).padStart(2, '0')}`;

    const targetApp = appointments.find(a => a.id === appointmentId);

    setAppointments(prev =>
      prev.map(app => {
        if (app.id === appointmentId) {
          return {
            ...app,
            tutorId: targetTutor.id,
            tutorName: targetTutor.name,
            date: newDate,
            startTime: newStartTime,
            endTime: newEndTime,
          };
        }
        return app;
      })
    );

    // Clear one-off slot if present
    const newSlotKey = `${newTutorId}_${newDate}_${newStartTime}`;
    if (openSlotsRef.current[newSlotKey]) {
      const next = { ...openSlotsRef.current };
      delete next[newSlotKey];
      openSlotsRef.current = next;
      localStorage.setItem('stopyaterok_open_slots', JSON.stringify(next));
      setOpenSlots(next);
    }

    // Send Telegram Reschedule Notification
    if (targetApp) {
      try {
        const tgMsg = formatRescheduleNotification({
          studentName: targetApp.studentName,
          subject: targetApp.subject,
          tutorName: targetTutor.name,
          oldDate: targetApp.date,
          oldTime: targetApp.startTime,
          newDate: newDate,
          newTime: newStartTime,
        });
        sendTelegramMessage(tgMsg).catch(() => {});
      } catch (e) {
        console.warn('Failed to dispatch telegram reschedule alert', e);
      }
    }

    showToast(`Урок перенесён на ${newDate} в ${newStartTime}`);
  };

  // Mark Completed
  const handleMarkCompleted = (appointmentId: string, recommendation?: string) => {
    setAppointments(prev =>
      prev.map(app => {
        if (app.id === appointmentId) {
          return {
            ...app,
            status: 'completed',
            postLessonFeedback: {
              completed: true,
              studentLevel: app.postLessonFeedback?.studentLevel || 'Средний',
              readyToBuy: app.postLessonFeedback?.readyToBuy || 'high',
              recommendation: recommendation || app.postLessonFeedback?.recommendation || 'Рекомендован пакет занятий',
              notes: app.postLessonFeedback?.notes,
              submittedAt: new Date().toISOString(),
            },
          };
        }
        return app;
      })
    );
    showToast('Урок отмечен как проведённый');
  };

  // Mark Absent
  const handleMarkAbsent = (appointmentId: string, notes?: string) => {
    setAppointments(prev =>
      prev.map(app => {
        if (app.id === appointmentId) {
          return {
            ...app,
            status: 'cancelled',
            notes: notes || 'Неявка ученика',
          };
        }
        return app;
      })
    );
    showToast('Зафиксирована неявка ученика');
  };

  // Save Trial Outcome (Point 4: Purchases and Declines)
  const handleSaveTrialResult = (appointmentId: string, result: TrialSalesResult) => {
    setAppointments(prev =>
      prev.map(app => {
        if (app.id === appointmentId) {
          return {
            ...app,
            trialResult: result,
            status: result.outcome === 'no_show' ? 'cancelled' : 'completed',
          };
        }
        return app;
      })
    );

    if (result.outcome === 'purchased') {
      showToast(`Оплата ${(result.purchaseAmount || 27200).toLocaleString('ru-RU')} ₽ зафиксирована в аналитике! 💰`);
    } else if (result.outcome === 'declined') {
      showToast('Отказ после пробного зафиксирован в воронке');
    } else if (result.outcome === 'thinking') {
      showToast('Статус «Клиент думает» сохранен');
    } else {
      showToast('Результат пробного урока обновлен');
    }
  };

  // Update Appointment (Edit lesson details)
  const handleUpdateAppointment = (updatedAppointment: Appointment) => {
    setAppointments(prev =>
      prev.map(app => (app.id === updatedAppointment.id ? updatedAppointment : app))
    );
    setSelectedLesson(updatedAppointment);
    showToast('Данные урока успешно обновлены ✓');
  };

  // Cancel Appointment
  const handleCancelAppointment = (appointmentId: string) => {
    const targetApp = appointments.find(app => app.id === appointmentId);
    setAppointments(prev => prev.filter(app => app.id !== appointmentId));

    if (targetApp) {
      try {
        const tgMsg = formatCancelNotification({
          studentName: targetApp.studentName,
          subject: targetApp.subject,
          tutorName: targetApp.tutorName,
          date: targetApp.date,
          time: targetApp.startTime,
        });
        sendTelegramMessage(tgMsg).catch(() => {});
      } catch (e) {
        console.warn('Failed to dispatch telegram cancel alert', e);
      }
    }

    showToast('Запись отменена');
  };

  // Restore Database Backup
  const handleRestoreData = (data: {
    appointments?: Appointment[];
    tutors?: Tutor[];
    managers?: Manager[];
    openSlots?: Record<string, boolean>;
    closedSlots?: Record<string, boolean>;
  }) => {
    if (data.appointments && Array.isArray(data.appointments)) {
      setAppointments(data.appointments);
    }
    if (data.tutors && Array.isArray(data.tutors)) {
      setTutors(data.tutors);
    }
    if (data.managers && Array.isArray(data.managers)) {
      setManagers(data.managers);
    }
    if (data.openSlots && typeof data.openSlots === 'object') {
      setOpenSlots(data.openSlots);
      openSlotsRef.current = data.openSlots;
    }
    if (data.closedSlots && typeof data.closedSlots === 'object') {
      setClosedSlots(data.closedSlots);
      closedSlotsRef.current = data.closedSlots;
    }
    showToast('База данных успешно восстановлена!');
  };

  // Reset to Defaults
  const handleResetToDefaults = () => {
    localStorage.removeItem('stopyaterok_appointments');
    localStorage.removeItem('stopyaterok_tutors');
    localStorage.removeItem('stopyaterok_managers');
    localStorage.removeItem('stopyaterok_open_slots');
    localStorage.removeItem('stopyaterok_closed_slots');
    localStorage.removeItem('stopyaterok_pending_tutor_schedules');

    setAppointments(getInitialAppointments());
    setTutors(TUTORS);
    setManagers(INITIAL_MANAGERS);
    setClosedSlots({});
    closedSlotsRef.current = {};

    const initial: Record<string, boolean> = {};
    const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 });
    for (let d = 0; d < 14; d++) {
      const dayDate = addDays(weekStart, d);
      const dayStr = format(dayDate, 'yyyy-MM-dd');
      const dayOfWeek = dayDate.getDay() === 0 ? 7 : dayDate.getDay();

      TUTORS.forEach(t => {
        if (t.availableDays.includes(dayOfWeek)) {
          ['10:00', '14:00', '16:00', '18:00', '19:00'].forEach(time => {
            initial[`${t.id}_${dayStr}_${time}`] = true;
          });
        }
      });
    }
    setOpenSlots(initial);
    openSlotsRef.current = initial;
    showToast('База данных сброшена к исходным демо-данным');
  };

  // Check if any extra filter is active
  const hasActiveFilters = 
    selectedSubject !== 'all' || 
    selectedGradeFilter !== 'all' || 
    selectedGoalFilter !== 'all' ||
    selectedTypeFilter !== 'all';

  const resetAllFilters = () => {
    setSelectedSubject('all');
    setSelectedGradeFilter('all');
    setSelectedGoalFilter('all');
    setSelectedTypeFilter('all');
    showToast('Фильтры сброшены');
  };

  // Filtered appointments for list view / search
  const filteredAppointments = useMemo(() => {
    return appointments.filter(app => {
      if (app.status === 'cancelled') return false;
      if (selectedSubject !== 'all' && !app.subject.toLowerCase().includes(selectedSubject.toLowerCase())) {
        return false;
      }
      if (!matchesGradeFilter(app.grade, selectedGradeFilter)) {
        return false;
      }
      if (!matchesGoalFilter(app, selectedGoalFilter)) {
        return false;
      }
      if (!matchesLessonTypeFilter(app, selectedTypeFilter)) {
        return false;
      }
      if (searchTerm) {
        const term = searchTerm.toLowerCase();
        const match =
          app.studentName.toLowerCase().includes(term) ||
          app.tutorName.toLowerCase().includes(term) ||
          app.parentPhone.includes(term) ||
          app.subject.toLowerCase().includes(term) ||
          (app.notes && app.notes.toLowerCase().includes(term));
        if (!match) return false;
      }
      return true;
    });
  }, [appointments, selectedSubject, selectedGradeFilter, selectedGoalFilter, selectedTypeFilter, searchTerm]);

  // Current logged in tutor object if tutor
  const currentTutor = useMemo(() => {
    if (currentUser.role === 'tutor' && currentUser.tutorId) {
      return tutors.find(t => t.id === currentUser.tutorId) || tutors[0];
    }
    return tutors[0];
  }, [currentUser, tutors]);

  // Hot leads awaiting deal closure in sales pipeline
  const hotLeadsCount = useMemo(() => {
    return appointments.filter(
      a => a.postLessonFeedback && a.status !== 'cancelled' && (!a.trialResult || a.trialResult.outcome === 'thinking')
    ).length;
  }, [appointments]);

  // Today's lessons count for the active tutor
  const tutorTodayLessonsCount = useMemo(() => {
    const todayStr = format(new Date(), 'yyyy-MM-dd');
    const targetTutorId = currentUser.role === 'tutor' ? currentUser.tutorId : selectedTutorId;
    return appointments.filter(
      a => a.tutorId === targetTutorId && a.date === todayStr && a.status !== 'cancelled'
    ).length;
  }, [appointments, currentUser, selectedTutorId]);

  return (
    <div className="min-h-screen bg-slate-100/70 text-slate-800 font-sans flex flex-col antialiased">
      {/* Individual Tutor Profile Banner */}
      {currentUser.role === 'tutor' && (
        <div className="bg-indigo-950 text-white px-4 py-2 text-xs font-semibold shadow-xs border-b border-indigo-900">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center space-x-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>
                <strong>Индивидуальный кабинет преподавателя:</strong> <u>{currentUser.name}</u>. Отображаются только ваши индивидуальные уроки и слоты.
              </span>
            </div>
            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={() => setTutorForSlotsModal(currentTutor)}
                className="text-[11px] font-bold bg-emerald-500 hover:bg-emerald-400 text-white px-3 py-1 rounded-lg shadow-2xs transition-colors flex items-center space-x-1 cursor-pointer"
              >
                <Zap size={12} className="text-white" />
                <span>♾️ Постоянное расписание (Навсегда)</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const url = new URL(window.location.origin + window.location.pathname);
                    url.searchParams.set('tutor', currentUser.tutorId || '');
                    const copied = await copyTextToClipboard(url.toString());
                    if (copied) {
                      showToast('Ваша персональная ссылка скопирована! Сохраните её в закладки.');
                    }
                  } catch (e) {
                    console.error(e);
                  }
                }}
                className="text-[11px] font-bold bg-indigo-800 hover:bg-indigo-700 text-white border border-indigo-600 px-2.5 py-1 rounded-lg transition-colors flex items-center space-x-1 cursor-pointer"
                title="Скопировать персональную ссылку на этот кабинет"
              >
                <Share2 size={12} />
                <span>Моя ссылка</span>
              </button>
              <button
                type="button"
                onClick={() => setIsAuthModalOpen(true)}
                className="text-[11px] font-bold bg-white/10 hover:bg-white/20 text-indigo-100 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
              >
                Выйти / Вход администратора
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 1. Top Navbar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40 shadow-2xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          {/* Logo & Subtitle */}
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white font-black text-base flex items-center justify-center shadow-xs">
              5
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-extrabold text-sm tracking-tight text-slate-900">
                  СТО ПЯТЁРОК
                </span>
                <span className="text-[11px] font-semibold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-md">
                  {currentUser.role === 'tutor' ? 'Кабинет учителя' : 'CRM & График'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 hidden sm:block">
                {currentUser.role === 'tutor'
                  ? 'Индивидуальное расписание, свободные слоты и учет учеников'
                  : 'Запись на вводные уроки, слоты учителей и аналитика школы'}
              </p>
            </div>
          </div>

          {/* View Switcher: Grid vs List */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Grid3X3 size={14} />
              <span>Шахматка</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List size={14} />
              <span>Список записей</span>
            </button>
          </div>

          {/* Free Slots Counter */}
          <div 
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200/90 text-xs font-bold shadow-2xs"
            title="Количество свободных открытых слотов для записи на выбранный день"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>
              {isSameDay(selectedDate, new Date()) ? 'Свободно сегодня:' : 'Свободно окон:'}{' '}
              <strong className="text-emerald-950 font-black text-sm">{freeSlotsCount}</strong>
            </span>
          </div>

          {/* Actions: Analytics, Teachers, Auth Profile */}
          <div className="flex items-center space-x-2">
            {/* Analytics Button (Admin only) */}
            {currentUser.role === 'admin' && (
              <button
                type="button"
                onClick={() => setIsAnalyticsOpen(true)}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all shadow-xs cursor-pointer"
                title="Аналитика конверсии пробных, продаж и отказов"
              >
                <TrendingUp size={14} />
                <span>Аналитика</span>
              </button>
            )}

            {/* Tutor Quick Slots Button if tutor */}
            {currentUser.role === 'tutor' && (
              <button
                type="button"
                onClick={() => setTutorForSlotsModal(currentTutor)}
                className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-colors shadow-2xs cursor-pointer"
                title="Управление своими свободными окнами"
              >
                <Zap size={14} className="text-indigo-600" />
                <span className="hidden sm:inline">Мои слоты</span>
              </button>
            )}

            {/* Manage Teachers Button (Admin only) */}
            {currentUser.role === 'admin' && (
              <button
                type="button"
                onClick={() => setIsTutorManagerOpen(true)}
                className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200/80 text-slate-700 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-colors border border-slate-200/60 cursor-pointer"
                title="Управление составом преподавателей"
              >
                <Users size={14} className="text-indigo-600" />
                <span className="hidden sm:inline">Преподаватели ({tutors.length})</span>
              </button>
            )}

            {/* Live Cloud Sync Badge */}
            <button
              type="button"
              onClick={() => setIsSyncOpen(true)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition-colors border cursor-pointer ${
                cloudSyncStatus === 'connected'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                  : cloudSyncStatus === 'syncing'
                  ? 'bg-blue-50 text-blue-800 border-blue-200 animate-pulse'
                  : 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
              }`}
              title="Статус синхронизации базы данных (нажмите для подробностей)"
            >
              <Cloud size={13} className={cloudSyncStatus === 'connected' ? 'text-emerald-600' : cloudSyncStatus === 'syncing' ? 'text-blue-600' : 'text-amber-600'} />
              <span className="hidden sm:inline">
                {cloudSyncStatus === 'syncing'
                  ? 'Синхронизация...'
                  : cloudSyncStatus === 'connected'
                  ? `Общая база • ${lastSyncTime}`
                  : 'База в браузере (локально)'}
              </span>
            </button>

            {/* Sync & Backup Button (Admin only) */}
            {currentUser.role === 'admin' && (
              <button
                type="button"
                onClick={() => setIsSyncOpen(true)}
                className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200/80 text-slate-700 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-colors border border-slate-200/60 cursor-pointer"
                title="Резервное сохранение базы (JSON), экспорт расписания (iCal) и Telegram"
              >
                <Share2 size={14} className="text-emerald-600" />
                <span className="hidden lg:inline">Экспорт / Резерв</span>
              </button>
            )}

            {/* Telegram Bot Notification Button */}
            <button
              type="button"
              onClick={() => setIsTelegramModalOpen(true)}
              className="px-2.5 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200/90 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-colors cursor-pointer shadow-2xs"
              title="Настройка Telegram-бота для мгновенных уведомлений о записях и переносах"
            >
              <Bot size={14} className="text-sky-600" />
              <span className="hidden md:inline">Telegram бот</span>
            </button>

            {/* Permanent Link & PWA Button */}
            <button
              type="button"
              onClick={() => setIsPermanentLinkModalOpen(true)}
              className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200/90 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-colors cursor-pointer shadow-2xs"
              title="Постоянная ссылка для школы и учителей, инструкции по установке на телефон"
            >
              <Smartphone size={14} className="text-indigo-600" />
              <span className="hidden sm:inline">Ссылка & PWA</span>
            </button>

            {/* User Guide & Knowledge Base Button */}
            <button
              type="button"
              onClick={() => setIsUserGuideOpen(true)}
              className="px-3 py-1.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-extrabold rounded-xl text-xs flex items-center space-x-1.5 shadow-xs transition-all cursor-pointer ring-1 ring-amber-400/50 hover:shadow-sm"
              title="Инструкция: как пользоваться расписанием, что куда нажимать репетиторам и МОП, и что делать при сбоях"
            >
              <BookOpen size={14} className="text-amber-100" />
              <span>Инструкция</span>
              <span className="text-[10px] bg-amber-700/60 text-amber-100 px-1.5 py-0.2 rounded-full font-bold uppercase tracking-wider">
                Помощь
              </span>
            </button>

            {/* Profile / Auth Button */}
            <button
              type="button"
              onClick={() => setIsAuthModalOpen(true)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all shadow-xs border cursor-pointer ${
                currentUser.role === 'admin'
                  ? 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                  : 'bg-blue-50 text-blue-900 border-blue-200 hover:bg-blue-100'
              }`}
              title={currentUser.role === 'admin' ? 'Администратор школы' : 'Личный кабинет преподавателя'}
            >
              {currentUser.role === 'admin' ? (
                <Crown size={14} className="text-amber-600" />
              ) : (
                <GraduationCap size={14} className="text-blue-600" />
              )}
              <span className="max-w-[140px] truncate">
                {currentUser.name}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* 2. Sub-header Controls */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 space-y-3">
          {/* Row 1: Week Navigator + Search + Add Button */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Center Week Navigator & 1-2 Year Calendar Button */}
            <div className="flex items-center space-x-2">
                  <div className="flex items-center bg-slate-100 p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={handlePrevWeek}
                      className="p-1.5 text-slate-600 hover:bg-white rounded-lg transition-colors"
                      title="Предыдущая неделя"
                    >
                      <ChevronLeft size={16} />
                    </button>
                <button
                  type="button"
                  onClick={handleToday}
                  className="px-3 py-1 text-xs font-bold text-slate-700 hover:bg-white rounded-lg transition-colors"
                >
                  Сегодня
                </button>
                <button
                  type="button"
                  onClick={handleNextWeek}
                  className="p-1.5 text-slate-600 hover:bg-white rounded-lg transition-colors"
                  title="Следующая неделя"
                >
                  <ChevronRight size={16} />
                </button>
              </div>

              {/* Clickable week label */}
              <button
                type="button"
                onClick={() => setIsDatePickerOpen(true)}
                className="text-xs font-bold text-slate-800 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-300 hover:text-indigo-900 px-3 py-2 rounded-xl border border-slate-200 transition-all flex items-center space-x-1.5 shadow-2xs cursor-pointer"
                title="Нажмите, чтобы открыть календарь на 1–2 года вперед"
              >
                <CalendarIcon size={14} className="text-indigo-600" />
                <span>{getRuWeekRange(weekStart)}</span>
              </button>

              {/* Dedicated Calendar Button */}
              <button
                type="button"
                onClick={() => setIsDatePickerOpen(true)}
                className="hidden sm:flex items-center space-x-1.5 px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold rounded-xl border border-indigo-200 transition-colors shadow-2xs cursor-pointer"
                title="Выбор месяца и года (2026–2028)"
              >
                <CalendarIcon size={14} />
                <span>Календарь (1–2 года)</span>
              </button>
            </div>

            {/* Quick search input and Add Booking button */}
            <div className="flex items-center space-x-2 flex-1 sm:flex-initial justify-end">
              <div className="relative w-full sm:w-64">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  placeholder="Поиск по ученику, запросу МОП..."
                  className="w-full pl-8 pr-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
                />
                {searchTerm && (
                  <button
                    onClick={() => setSearchTerm('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => handleOpenBooking()}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center space-x-1.5 flex-shrink-0"
              >
                <Plus size={15} />
                <span>+ Записать на пробное</span>
              </button>
            </div>
          </div>

          {/* Row 2: Point 3 - Filters by Subject, Grade, and Goal */}
          <div className="space-y-2 pt-1 border-t border-slate-100">
            {/* Filter pills: Subjects */}
            <div className="flex items-center space-x-1.5 overflow-x-auto pb-0.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1 flex items-center space-x-1">
                <span>Предмет:</span>
              </span>
              {SUBJECT_PILLS.map(p => {
                const isSelected = selectedSubject === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedSubject(p.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                      isSelected
                        ? 'bg-slate-900 text-white shadow-2xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            {/* Filter pills: Point 3 - Classes & Goals (ЕГЭ, ОГЭ, Олимпиады) */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-3">
                {/* Lesson Type */}
                <div className="flex items-center space-x-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1 flex items-center space-x-1">
                    <BookOpen size={12} />
                    <span>Тип:</span>
                  </span>
                  <div className="flex items-center space-x-1 bg-slate-100 p-0.5 rounded-lg">
                    {[
                      { id: 'all', label: 'Все' },
                      { id: 'trial', label: '🔵 Пробные' },
                      { id: 'regular', label: '🟣 Регулярные' },
                    ].map(t => {
                      const isSelected = selectedTypeFilter === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setSelectedTypeFilter(t.id)}
                          className={`px-2 py-0.5 rounded-md text-xs font-semibold transition-all ${
                            isSelected
                              ? 'bg-slate-900 text-white font-bold shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {t.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Grades */}
                <div className="flex items-center space-x-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1 flex items-center space-x-1">
                    <GraduationCap size={12} />
                    <span>Класс:</span>
                  </span>
                  <div className="flex items-center space-x-1 bg-slate-100 p-0.5 rounded-lg">
                    {GRADE_PILLS.map(g => {
                      const isSelected = selectedGradeFilter === g.id;
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => setSelectedGradeFilter(g.id)}
                          className={`px-2 py-0.5 rounded-md text-xs font-semibold transition-all ${
                            isSelected
                              ? 'bg-white text-indigo-900 font-bold shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {g.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Goals */}
                <div className="flex items-center space-x-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1 flex items-center space-x-1">
                    <Target size={12} />
                    <span>Цель:</span>
                  </span>
                  <div className="flex items-center space-x-1 bg-slate-100 p-0.5 rounded-lg">
                    {GOAL_PILLS.map(goal => {
                      const isSelected = selectedGoalFilter === goal.id;
                      return (
                        <button
                          key={goal.id}
                          type="button"
                          onClick={() => setSelectedGoalFilter(goal.id)}
                          className={`px-2 py-0.5 rounded-md text-xs font-semibold transition-all ${
                            isSelected
                              ? 'bg-indigo-600 text-white font-bold shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {goal.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Reset active filters button */}
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="text-xs font-bold text-rose-600 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 px-2.5 py-1 rounded-lg transition-colors flex items-center space-x-1"
                >
                  <X size={12} />
                  <span>Сбросить фильтры</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 3. Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 flex flex-col min-h-0">
        {/* Tutor Friendly Helper Banner */}
        {currentUser.role === 'tutor' && (
          <div className="mb-4 p-4 bg-gradient-to-r from-blue-50 via-indigo-50/70 to-blue-50 border border-blue-200 rounded-2xl flex flex-wrap items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-center space-x-3.5">
              <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold shrink-0 shadow-xs">
                <GraduationCap size={20} />
              </div>
              <div className="text-xs">
                <div className="flex items-center space-x-2">
                  <span className="font-extrabold text-blue-950 text-sm">
                    Кабинет преподавателя: {currentUser.name}
                  </span>
                  <span className="text-[10px] bg-blue-100 text-blue-800 font-bold px-2 py-0.5 rounded-full border border-blue-200">
                    Режим репетитора
                  </span>
                </div>
                <p className="text-blue-900/80 text-[11px] mt-0.5">
                  👉 <strong>Чтобы не ставить окна каждую неделю:</strong> нажмите <strong>«♾️ Расписание навсегда»</strong>, выберите удобные дни недели 1 раз и нажмите <strong>«Сохранить»</strong> — слоты автоматически появятся на все будущие недели!
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setTutorForSlotsModal(currentTutor)}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-xs flex items-center space-x-1.5 transition-colors cursor-pointer"
              >
                <Zap size={14} />
                <span>♾️ Расписание навсегда</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setUserGuideTab('tutors');
                  setIsUserGuideOpen(true);
                }}
                className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs rounded-xl shadow-xs flex items-center space-x-1.5 transition-colors cursor-pointer"
              >
                <BookOpen size={14} />
                <span>Шпаргалка «Что нажимать»</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setUserGuideTab('troubleshooting');
                  setIsUserGuideOpen(true);
                }}
                className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs rounded-xl transition-colors cursor-pointer flex items-center space-x-1.5"
                title="Что делать, если что-то не работает или зависло"
              >
                <AlertTriangle size={13} className="text-rose-600" />
                <span>Если не работает</span>
              </button>
            </div>
          </div>
        )}

        {viewMode === 'grid' ? (
          <div className="flex-1 min-h-[620px]">
            <ScheduleGrid
              tutors={tutors}
              appointments={appointments}
              selectedDate={selectedDate}
              onSelectDate={d => setSelectedDate(d)}
              weekDays={weekDays}
              role={currentUser.role}
              selectedTutorId={currentUser.role === 'tutor' ? selectedTutorId : undefined}
              openSlots={openSlots}
              closedSlots={closedSlots}
              onToggleSlot={handleToggleSlot}
              onOpenBooking={handleOpenBooking}
              onOpenLessonDetail={app => setSelectedLesson(app)}
              onRescheduleAppointment={handleReschedule}
              selectedSubject={selectedSubject}
              selectedGradeFilter={selectedGradeFilter}
              selectedGoalFilter={selectedGoalFilter}
              selectedTypeFilter={selectedTypeFilter}
              onOpenTutorSlotsModal={tutor => setTutorForSlotsModal(tutor)}
            />
          </div>
        ) : (
          <div className="flex-1">
            <BookingsList
              appointments={filteredAppointments}
              tutors={tutors}
              onCancelAppointment={handleCancelAppointment}
              onOpenBooking={() => handleOpenBooking()}
              onOpenLessonDetail={app => setSelectedLesson(app)}
              role={currentUser.role}
              currentTutorId={currentUser.role === 'tutor' ? selectedTutorId : undefined}
              selectedGradeFilter={selectedGradeFilter}
              selectedGoalFilter={selectedGoalFilter}
              onSelectGradeFilter={g => setSelectedGradeFilter(g)}
              onSelectGoalFilter={g => setSelectedGoalFilter(g)}
            />
          </div>
        )}
      </main>

      {/* 4. Modals */}
      {/* Fast Booking Modal (MOP request: Name, Grade, Goal, Request) */}
      <FastBookingModal
        isOpen={isBookingOpen}
        onClose={() => setIsBookingOpen(false)}
        onBook={handleCreateAppointment}
        tutors={tutors}
        prefillTutorId={bookingPrefill.tutorId}
        prefillDate={bookingPrefill.date}
        prefillTime={bookingPrefill.time}
        existingAppointments={appointments}
      />

      {/* Lesson Detail Card (Trial Result, MOP Request, Anti-Poaching, Edit lesson) */}
      <LessonDetailModal
        isOpen={!!selectedLesson}
        onClose={() => setSelectedLesson(null)}
        appointment={selectedLesson}
        onMarkCompleted={handleMarkCompleted}
        onMarkAbsent={handleMarkAbsent}
        onOpenReschedule={app => setRescheduleLesson(app)}
        onCancelAppointment={handleCancelAppointment}
        onSaveTrialResult={handleSaveTrialResult}
        onUpdateAppointment={handleUpdateAppointment}
        tutors={tutors}
        role={currentUser.role}
      />

      {/* Reschedule Modal */}
      <RescheduleModal
        isOpen={!!rescheduleLesson}
        onClose={() => setRescheduleLesson(null)}
        appointment={rescheduleLesson}
        tutors={tutors}
        onReschedule={handleReschedule}
      />

      {/* 1-2 Year Calendar (2026-2028) */}
      <DatePickerModal
        isOpen={isDatePickerOpen}
        onClose={() => setIsDatePickerOpen(false)}
        selectedDate={selectedDate}
        onSelectDate={d => setSelectedDate(d)}
        appointments={appointments}
      />

      {/* Tutor Profile, Achievements, and Roster Modal */}
      <TutorManagerModal
        isOpen={isTutorManagerOpen}
        onClose={() => setIsTutorManagerOpen(false)}
        tutors={tutors}
        onAddTutor={handleAddTutor}
        onUpdateTutor={handleUpdateTutor}
        onDeleteTutor={handleDeleteTutor}
      />

      {/* Role-based Authorization Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        currentUser={currentUser}
        onSelectUser={handleSelectUser}
        tutors={tutors}
        onOpenUserGuide={() => setIsUserGuideOpen(true)}
      />

      {/* Point 1: Tutor Permanent Schedule & Free Slots Modal */}
      {tutorForSlotsModal && (
        <TutorSlotsModal
          isOpen={!!tutorForSlotsModal}
          onClose={() => setTutorForSlotsModal(null)}
          tutor={tutors.find((t) => t.id === tutorForSlotsModal.id) || tutorForSlotsModal}
          weekStart={weekStart}
          openSlots={openSlots}
          closedSlots={closedSlots}
          appointments={appointments}
          onSaveTutorSchedule={handleSaveTutorSchedule}
        />
      )}

      {/* Point 4: Trial Sales & Outcomes Analytics Modal */}
      <AnalyticsModal
        isOpen={isAnalyticsOpen}
        onClose={() => setIsAnalyticsOpen(false)}
        appointments={appointments}
        tutors={tutors}
      />

      {/* Sync with Calendar & Telegram Modal */}
      <SyncModal
        isOpen={isSyncOpen}
        onClose={() => setIsSyncOpen(false)}
        appointments={appointments}
        tutors={tutors}
        managers={managers}
        openSlots={openSlots}
        closedSlots={closedSlots}
        onRestoreData={handleRestoreData}
        onResetToDefaults={handleResetToDefaults}
        onOpenTelegramBot={() => {
          setIsSyncOpen(false);
          setIsTelegramModalOpen(true);
        }}
      />

      {/* Point 2: Permanent Link, Teacher Links & PWA Installation Modal */}
      <PermanentLinkModal
        isOpen={isPermanentLinkModalOpen}
        onClose={() => setIsPermanentLinkModalOpen(false)}
        tutors={tutors}
      />

      {/* Telegram Bot Settings and Live Notifications Modal */}
      <TelegramBotModal
        isOpen={isTelegramModalOpen}
        onClose={() => setIsTelegramModalOpen(false)}
        onToast={showToast}
      />

      {/* In-App Guide and Troubleshooting Assistant ("Что куда нажимать") */}
      <UserGuideModal
        isOpen={isUserGuideOpen}
        onClose={() => setIsUserGuideOpen(false)}
        onOpenSyncModal={() => setIsSyncOpen(true)}
        onOpenTelegramModal={() => setIsTelegramModalOpen(true)}
        onOpenPermanentLinkModal={() => setIsPermanentLinkModalOpen(true)}
        onSelectUser={(user) => {
          setCurrentUser(user);
          if (user.tutorId) setSelectedTutorId(user.tutorId);
          localStorage.setItem('stopyaterok_user', JSON.stringify(user));
          showToast(`Вы вошли как ${user.name}`);
        }}
        tutors={tutors}
        currentRole={currentUser.role}
        initialTab={userGuideTab}
      />

      {/* Floating Quick Help Assistant Button ("Что куда нажимать / Если не работает") */}
      <div className="fixed bottom-4 right-4 z-40">
        <button
          type="button"
          onClick={() => {
            setUserGuideTab(currentUser.role === 'tutor' ? 'tutors' : 'troubleshooting');
            setIsUserGuideOpen(true);
          }}
          className="group px-3.5 py-2.5 bg-gradient-to-r from-amber-500 via-amber-600 to-amber-700 hover:from-amber-600 hover:to-amber-800 text-white font-extrabold rounded-2xl shadow-xl hover:shadow-2xl flex items-center space-x-2 text-xs transition-all transform hover:-translate-y-0.5 border border-amber-300/40 cursor-pointer"
          title="Инструкция для преподавателей и МОП: Что куда нажимать и что делать при сбоях"
        >
          <span className="flex h-2.5 w-2.5 relative">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-200 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-white"></span>
          </span>
          <BookOpen size={15} className="text-amber-100 group-hover:rotate-6 transition-transform" />
          <span className="tracking-tight">Шпаргалка: что куда нажимать</span>
        </button>
      </div>

      {/* Floating Notification Toast */}
      {toastMessage && (
        <div className="fixed bottom-16 right-4 sm:bottom-5 sm:right-5 z-50 bg-slate-900 text-white rounded-xl px-4 py-3 shadow-lg border border-slate-700 flex items-center space-x-2.5 text-xs font-semibold animate-in slide-in-from-bottom-3 duration-200">
          <CheckCircle2 size={16} className="text-emerald-400 flex-shrink-0" />
          <span>{toastMessage}</span>
          <button
            onClick={() => setToastMessage(null)}
            className="text-slate-400 hover:text-white ml-2"
          >
            <X size={13} />
          </button>
        </div>
      )}
    </div>
  );
}
