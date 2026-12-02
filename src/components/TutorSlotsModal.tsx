import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Tutor, Appointment } from '../lib/types';
import {
  SCHEDULE_HOURS,
  WEEKDAY_LABELS,
  filterMapByTutorId,
  getEffectiveSlotState,
  getIsoDayOfWeek,
  makeRecurringKey,
  makeSlotKey,
  toggleDateSlot,
} from '../lib/scheduleUtils';
import {
  X,
  Clock,
  Check,
  Trash2,
  Zap,
  Info,
  Infinity as InfinityIcon,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Save,
  Copy,
} from 'lucide-react';
import { format, addDays, isSameDay } from 'date-fns';
import { ru } from 'date-fns/locale';

interface TutorSlotsModalProps {
  isOpen: boolean;
  onClose: () => void;
  tutor: Tutor;
  weekStart: Date;
  openSlots: Record<string, boolean>;
  closedSlots: Record<string, boolean>;
  appointments: Appointment[];
  onSaveTutorSchedule: (
    tutorId: string,
    recurringSchedule: Record<string, boolean>,
    tutorOpenSlots: Record<string, boolean>,
    tutorClosedSlots: Record<string, boolean>
  ) => Promise<boolean>;
}

export default function TutorSlotsModal({
  isOpen,
  onClose,
  tutor,
  weekStart,
  openSlots,
  closedSlots,
  appointments,
  onSaveTutorSchedule,
}: TutorSlotsModalProps) {
  const [activeTab, setActiveTab] = useState<'recurring' | 'week'>('recurring');
  const [modalWeekStart, setModalWeekStart] = useState<Date>(weekStart);

  // Local draft state so rapid clicks are instant and immune to incoming onSnapshot overwrites
  const [draftRecurring, setDraftRecurring] = useState<Record<string, boolean>>({});
  const [draftOpenSlots, setDraftOpenSlots] = useState<Record<string, boolean>>({});
  const [draftClosedSlots, setDraftClosedSlots] = useState<Record<string, boolean>>({});

  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const initializedTutorRef = useRef<string | null>(null);

  // Sync draft state when modal opens or switches tutor
  useEffect(() => {
    if (isOpen && tutor) {
      if (initializedTutorRef.current !== tutor.id) {
        initializedTutorRef.current = tutor.id;
        setDraftRecurring({ ...(tutor.recurringSchedule || {}) });
        setDraftOpenSlots(filterMapByTutorId(openSlots, tutor.id));
        setDraftClosedSlots(filterMapByTutorId(closedSlots, tutor.id));
        setModalWeekStart(weekStart);
        setHasUnsavedChanges(false);
        setSaveStatus('idle');
      }
    } else if (!isOpen) {
      initializedTutorRef.current = null;
    }
  }, [isOpen, tutor, openSlots, closedSlots, weekStart]);

  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => addDays(modalWeekStart, i));
  }, [modalWeekStart]);

  const currentWeekDateStrs = useMemo(
    () => weekDays.map((d) => format(d, 'yyyy-MM-dd')),
    [weekDays]
  );

  const recurringCount = useMemo(
    () => Object.values(draftRecurring).filter((v) => v === true).length,
    [draftRecurring]
  );

  const activeWeekOpenSlotsCount = useMemo(() => {
    let count = 0;
    const draftTutor = { id: tutor.id, recurringSchedule: draftRecurring };
    currentWeekDateStrs.forEach((dateStr) => {
      SCHEDULE_HOURS.forEach((hour) => {
        const booked = appointments.some(
          (a) =>
            a.tutorId === tutor.id &&
            a.date === dateStr &&
            a.startTime === hour &&
            a.status !== 'cancelled'
        );
        if (booked) return;
        const state = getEffectiveSlotState(
          draftTutor,
          dateStr,
          hour,
          draftOpenSlots,
          draftClosedSlots
        );
        if (state !== 'closed') count++;
      });
    });
    return count;
  }, [tutor.id, draftRecurring, currentWeekDateStrs, appointments, draftOpenSlots, draftClosedSlots]);

  if (!isOpen) return null;

  const hasAppointment = (dateStr: string, time: string) => {
    return appointments.some(
      (a) =>
        a.tutorId === tutor.id &&
        a.date === dateStr &&
        a.startTime === time &&
        a.status !== 'cancelled'
    );
  };

  const getAppointmentName = (dateStr: string, time: string) => {
    const app = appointments.find(
      (a) =>
        a.tutorId === tutor.id &&
        a.date === dateStr &&
        a.startTime === time &&
        a.status !== 'cancelled'
    );
    return app ? app.studentName : null;
  };

  const markDirty = () => {
    setHasUnsavedChanges(true);
    setSaveStatus('idle');
  };

  // ---------- Recurring Schedule Actions ----------
  const handleToggleRecurringCell = (dow: number, hour: string) => {
    const key = makeRecurringKey(dow, hour);
    setDraftRecurring((prev) => {
      const next = { ...prev };
      if (next[key]) {
        delete next[key];
      } else {
        next[key] = true;
      }
      return next;
    });
    markDirty();
  };

  const applyRecurringPreset = (dows: number[], hours: string[]) => {
    setDraftRecurring((prev) => {
      const next = { ...prev };
      dows.forEach((dow) => {
        hours.forEach((hour) => {
          next[makeRecurringKey(dow, hour)] = true;
        });
      });
      return next;
    });
    markDirty();
  };

  const handleClearRecurring = () => {
    setDraftRecurring({});
    markDirty();
  };

  // Copy effective slots from current visible week into permanent weekly template
  const handleCopyWeekToRecurring = () => {
    const draftTutor = { id: tutor.id, recurringSchedule: draftRecurring };
    const nextRecurring: Record<string, boolean> = {};
    currentWeekDateStrs.forEach((dateStr) => {
      const dow = getIsoDayOfWeek(dateStr);
      SCHEDULE_HOURS.forEach((hour) => {
        const state = getEffectiveSlotState(
          draftTutor,
          dateStr,
          hour,
          draftOpenSlots,
          draftClosedSlots
        );
        if (state !== 'closed') {
          nextRecurring[makeRecurringKey(dow, hour)] = true;
        }
      });
    });
    setDraftRecurring(nextRecurring);
    markDirty();
    setActiveTab('recurring');
  };

  // ---------- Week Exceptions / One-off Actions ----------
  const handleToggleWeekCell = (dateStr: string, hour: string) => {
    const draftTutor = { id: tutor.id, recurringSchedule: draftRecurring };
    const { nextOpenSlots, nextClosedSlots } = toggleDateSlot(
      draftTutor,
      dateStr,
      hour,
      draftOpenSlots,
      draftClosedSlots
    );
    setDraftOpenSlots(nextOpenSlots);
    setDraftClosedSlots(nextClosedSlots);
    markDirty();
  };

  const applyWeekPreset = (dayIndices: number[], hours: string[]) => {
    const nextOpen = { ...draftOpenSlots };
    const nextClosed = { ...draftClosedSlots };
    dayIndices.forEach((idx) => {
      const dateStr = format(weekDays[idx], 'yyyy-MM-dd');
      const dow = getIsoDayOfWeek(dateStr);
      hours.forEach((hour) => {
        if (hasAppointment(dateStr, hour)) return;
        const key = makeSlotKey(tutor.id, dateStr, hour);
        delete nextClosed[key];
        const isRec = Boolean(draftRecurring[makeRecurringKey(dow, hour)]);
        if (!isRec) {
          nextOpen[key] = true;
        }
      });
    });
    setDraftOpenSlots(nextOpen);
    setDraftClosedSlots(nextClosed);
    markDirty();
  };

  const handleClearWeek = () => {
    const nextOpen = { ...draftOpenSlots };
    const nextClosed = { ...draftClosedSlots };
    currentWeekDateStrs.forEach((dateStr) => {
      const dow = getIsoDayOfWeek(dateStr);
      SCHEDULE_HOURS.forEach((hour) => {
        const key = makeSlotKey(tutor.id, dateStr, hour);
        delete nextOpen[key];
        if (draftRecurring[makeRecurringKey(dow, hour)]) {
          nextClosed[key] = true;
        }
      });
    });
    setDraftOpenSlots(nextOpen);
    setDraftClosedSlots(nextClosed);
    markDirty();
  };

  // ---------- Save to Cloud ----------
  const handleSave = async (): Promise<boolean> => {
    setSaveStatus('saving');
    const ok = await onSaveTutorSchedule(
      tutor.id,
      draftRecurring,
      draftOpenSlots,
      draftClosedSlots
    );
    if (ok) {
      setHasUnsavedChanges(false);
      setSaveStatus('saved');
    } else {
      setSaveStatus('error');
    }
    return ok;
  };

  const handleSaveAndClose = async () => {
    if (hasUnsavedChanges) {
      setSaveStatus('saving');
      await onSaveTutorSchedule(tutor.id, draftRecurring, draftOpenSlots, draftClosedSlots);
      setHasUnsavedChanges(false);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-xs"
      onClick={handleSaveAndClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[94vh] flex flex-col overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/80 shrink-0">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold text-sm shadow-xs shrink-0">
              <Clock size={20} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-slate-900">
                  Расписание и свободные слоты
                </h3>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-200">
                  ♾️ {recurringCount} ч/нед навсегда
                </span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                  {activeWeekOpenSlotsCount} окон на неделе
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Преподаватель: <strong className="text-slate-700">{tutor.name}</strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSaveAndClose}
            disabled={saveStatus === 'saving'}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
            title="Сохранить и закрыть"
          >
            <X size={20} />
          </button>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="px-5 sm:px-6 pt-3 pb-2 bg-white border-b border-slate-200 flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('recurring')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all flex items-center space-x-2 cursor-pointer border ${
              activeTab === 'recurring'
                ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-indigo-50 hover:text-indigo-800'
            }`}
          >
            <InfinityIcon size={15} />
            <span>Постоянное расписание (Навсегда)</span>
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                activeTab === 'recurring'
                  ? 'bg-white/20 text-white'
                  : 'bg-indigo-100 text-indigo-800'
              }`}
            >
              {recurringCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('week')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all flex items-center space-x-2 cursor-pointer border ${
              activeTab === 'week'
                ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-emerald-50 hover:text-emerald-800'
            }`}
          >
            <Calendar size={15} />
            <span>Разовые окна и исключения на неделю</span>
          </button>
        </div>

        {/* TAB 1: PERMANENT WEEKLY SCHEDULE (FOREVER) */}
        {activeTab === 'recurring' && (
          <>
            {/* Explanation Banner */}
            <div className="px-5 sm:px-6 py-3 bg-indigo-50/80 border-b border-indigo-100 space-y-2.5 shrink-0">
              <div className="flex items-start space-x-2 text-xs text-indigo-950">
                <InfinityIcon size={16} className="text-indigo-600 shrink-0 mt-0.5" />
                <p className="leading-snug">
                  <strong>Настройте 1 раз — действует навсегда!</strong> Отметьте дни недели и часы, когда вы обычно свободны. Эти окна будут автоматически открываться на <strong>каждую будущую неделю, месяц и год</strong>. После выбора нажмите <strong>«Сохранить расписание»</strong> внизу.
                </p>
              </div>

              {/* Quick Templates */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-indigo-900 mr-1 flex items-center space-x-1">
                  <Zap size={13} className="text-indigo-600" />
                  <span>Шаблон навсегда:</span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    applyRecurringPreset(
                      [1, 2, 3, 4, 5],
                      ['15:00', '16:00', '17:00', '18:00', '19:00', '20:00']
                    )
                  }
                  className="px-2.5 py-1 text-xs font-bold text-indigo-700 bg-white hover:bg-indigo-100 border border-indigo-200 rounded-lg shadow-2xs transition-colors cursor-pointer"
                >
                  🌙 Будни вечер (15–21)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applyRecurringPreset(
                      [1, 2, 3, 4, 5],
                      ['11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00']
                    )
                  }
                  className="px-2.5 py-1 text-xs font-bold text-indigo-700 bg-white hover:bg-indigo-100 border border-indigo-200 rounded-lg shadow-2xs transition-colors cursor-pointer"
                >
                  ☀️ Будни день (11–20)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applyRecurringPreset(
                      [6, 7],
                      ['10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00']
                    )
                  }
                  className="px-2.5 py-1 text-xs font-bold text-indigo-700 bg-white hover:bg-indigo-100 border border-indigo-200 rounded-lg shadow-2xs transition-colors cursor-pointer"
                >
                  🎯 Выходные (10–18)
                </button>
                <button
                  type="button"
                  onClick={handleClearRecurring}
                  className="px-2.5 py-1 text-xs font-bold text-rose-600 bg-white hover:bg-rose-50 border border-rose-200 rounded-lg shadow-2xs transition-colors flex items-center space-x-1 cursor-pointer"
                >
                  <Trash2 size={12} />
                  <span>Очистить всё</span>
                </button>
              </div>
            </div>

            {/* Mon-Sun Grid */}
            <div className="flex-1 overflow-auto p-4 sm:p-6">
              <div className="min-w-[650px] border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                <div className="grid grid-cols-8 bg-slate-100/90 border-b border-slate-200 text-xs font-bold text-slate-700">
                  <div className="p-2.5 text-center border-r border-slate-200 bg-slate-200/60 flex items-center justify-center">
                    <Clock size={14} className="text-slate-500 mr-1" />
                    <span>Время</span>
                  </div>
                  {WEEKDAY_LABELS.map((day) => {
                    const isWeekend = day.dow >= 6;
                    return (
                      <div
                        key={day.dow}
                        className={`p-2 text-center border-r last:border-r-0 border-slate-200 ${
                          isWeekend ? 'bg-amber-50/50' : ''
                        }`}
                      >
                        <div className="text-xs font-extrabold text-slate-800">{day.short}</div>
                        <div className="text-[10px] font-medium text-slate-500">каждую нед.</div>
                      </div>
                    );
                  })}
                </div>

                <div className="divide-y divide-slate-100">
                  {SCHEDULE_HOURS.map((hour) => (
                    <div
                      key={hour}
                      className="grid grid-cols-8 text-xs hover:bg-slate-50/50 transition-colors"
                    >
                      <div className="p-2 text-center font-bold text-slate-500 border-r border-slate-200 bg-slate-50/50 flex items-center justify-center">
                        {hour}
                      </div>

                      {WEEKDAY_LABELS.map((day) => {
                        const isActive = Boolean(draftRecurring[makeRecurringKey(day.dow, hour)]);
                        if (isActive) {
                          return (
                            <button
                              key={`${day.dow}-${hour}`}
                              type="button"
                              onClick={() => handleToggleRecurringCell(day.dow, hour)}
                              className="p-1.5 border-r last:border-r-0 border-slate-200 bg-emerald-100/90 hover:bg-rose-100 text-emerald-900 hover:text-rose-800 transition-colors flex flex-col items-center justify-center group cursor-pointer"
                              title={`${day.full} ${hour} — открыто навсегда. Нажмите, чтобы убрать`}
                            >
                              <span className="flex items-center space-x-1 font-bold text-[11px] group-hover:hidden">
                                <InfinityIcon size={12} className="text-emerald-700" />
                                <span>Навсегда</span>
                              </span>
                              <span className="hidden group-hover:flex items-center space-x-1 font-bold text-[11px] text-rose-700">
                                <X size={11} className="stroke-[3]" />
                                <span>Убрать</span>
                              </span>
                            </button>
                          );
                        }

                        return (
                          <button
                            key={`${day.dow}-${hour}`}
                            type="button"
                            onClick={() => handleToggleRecurringCell(day.dow, hour)}
                            className="p-1.5 border-r last:border-r-0 border-slate-200 bg-white hover:bg-indigo-50 text-slate-300 hover:text-indigo-700 transition-colors flex items-center justify-center group cursor-pointer"
                            title={`Открывать каждый ${day.full.toLowerCase()} в ${hour}`}
                          >
                            <span className="text-[11px] font-medium opacity-0 group-hover:opacity-100 transition-opacity text-indigo-700">
                              + Навсегда
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}

        {/* TAB 2: SPECIFIC WEEK EXCEPTIONS & ONE-OFF SLOTS */}
        {activeTab === 'week' && (
          <>
            {/* Week Navigator & Presets */}
            <div className="px-5 sm:px-6 py-3 bg-emerald-50/70 border-b border-emerald-100 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => setModalWeekStart((prev) => addDays(prev, -7))}
                  className="p-1.5 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg text-slate-700 cursor-pointer"
                  title="Предыдущая неделя"
                >
                  <ChevronLeft size={15} />
                </button>
                <span className="text-xs font-bold text-slate-800 px-2">
                  {format(modalWeekStart, 'd MMM', { locale: ru })} –{' '}
                  {format(addDays(modalWeekStart, 6), 'd MMM yyyy', { locale: ru })}
                </span>
                <button
                  type="button"
                  onClick={() => setModalWeekStart((prev) => addDays(prev, 7))}
                  className="p-1.5 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg text-slate-700 cursor-pointer"
                  title="Следующая неделя"
                >
                  <ChevronRight size={15} />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyWeekToRecurring}
                  className="px-2.5 py-1 text-xs font-bold text-indigo-700 bg-white hover:bg-indigo-100 border border-indigo-200 rounded-lg shadow-2xs transition-colors flex items-center space-x-1 cursor-pointer"
                  title="Сделать окна этой недели вашим постоянным графиком на все будущие недели"
                >
                  <Copy size={12} />
                  <span>Сделать эту неделю постоянной ♾️</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applyWeekPreset(
                      [0, 1, 2, 3, 4],
                      ['15:00', '16:00', '17:00', '18:00', '19:00', '20:00']
                    )
                  }
                  className="px-2.5 py-1 text-xs font-bold text-emerald-700 bg-white hover:bg-emerald-100 border border-emerald-200 rounded-lg shadow-2xs transition-colors cursor-pointer"
                >
                  🌙 Вечер недели
                </button>
                <button
                  type="button"
                  onClick={handleClearWeek}
                  className="px-2.5 py-1 text-xs font-bold text-rose-600 bg-white hover:bg-rose-50 border border-rose-200 rounded-lg shadow-2xs transition-colors flex items-center space-x-1 cursor-pointer"
                >
                  <Trash2 size={12} />
                  <span>Закрыть неделю</span>
                </button>
              </div>
            </div>

            {/* Instructions strip */}
            <div className="px-5 sm:px-6 py-2 bg-slate-50 border-b border-slate-200/70 text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center space-x-1.5">
                <Info size={13} className="text-slate-400 shrink-0" />
                <span>
                  Здесь можно точечно закрыть день из постоянного графика (например, врач/отпуск) или открыть разовое окно.
                </span>
              </div>
              <div className="flex items-center space-x-3">
                <span className="flex items-center space-x-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                  <span className="font-semibold text-emerald-800">♾️ Постоянно</span>
                </span>
                <span className="flex items-center space-x-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-teal-400"></span>
                  <span className="font-semibold text-teal-800">Разовое</span>
                </span>
                <span className="flex items-center space-x-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-indigo-500"></span>
                  <span className="font-semibold text-indigo-800">Урок</span>
                </span>
              </div>
            </div>

            {/* Week Grid */}
            <div className="flex-1 overflow-auto p-4 sm:p-6">
              <div className="min-w-[650px] border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                <div className="grid grid-cols-8 bg-slate-100/90 border-b border-slate-200 text-xs font-bold text-slate-700">
                  <div className="p-2.5 text-center border-r border-slate-200 bg-slate-200/60 flex items-center justify-center">
                    <Clock size={14} className="text-slate-500 mr-1" />
                    <span>Время</span>
                  </div>
                  {weekDays.map((day, idx) => {
                    const isToday = isSameDay(day, new Date());
                    const isWeekend = idx >= 5;
                    return (
                      <div
                        key={day.toISOString()}
                        className={`p-2 text-center border-r last:border-r-0 border-slate-200 ${
                          isToday
                            ? 'bg-indigo-50 text-indigo-900 font-black'
                            : isWeekend
                            ? 'bg-amber-50/40'
                            : ''
                        }`}
                      >
                        <div className="uppercase text-[10px] tracking-wider text-slate-500">
                          {format(day, 'EEEEEE', { locale: ru })}
                        </div>
                        <div className="text-xs">{format(day, 'd MMM', { locale: ru })}</div>
                      </div>
                    );
                  })}
                </div>

                <div className="divide-y divide-slate-100">
                  {SCHEDULE_HOURS.map((hour) => (
                    <div
                      key={hour}
                      className="grid grid-cols-8 text-xs hover:bg-slate-50/50 transition-colors"
                    >
                      <div className="p-2 text-center font-bold text-slate-500 border-r border-slate-200 bg-slate-50/50 flex items-center justify-center">
                        {hour}
                      </div>

                      {weekDays.map((day) => {
                        const dateStr = format(day, 'yyyy-MM-dd');
                        const booked = hasAppointment(dateStr, hour);
                        const student = getAppointmentName(dateStr, hour);
                        const draftTutor = { id: tutor.id, recurringSchedule: draftRecurring };
                        const slotState = getEffectiveSlotState(
                          draftTutor,
                          dateStr,
                          hour,
                          draftOpenSlots,
                          draftClosedSlots
                        );
                        const slotKey = makeSlotKey(tutor.id, dateStr, hour);
                        const isExceptionClosed = Boolean(draftClosedSlots[slotKey]);

                        if (booked) {
                          return (
                            <div
                              key={`${dateStr}-${hour}`}
                              className="p-1.5 border-r last:border-r-0 border-slate-200 bg-indigo-50/70 text-indigo-900 flex flex-col items-center justify-center text-[10px] font-semibold cursor-not-allowed select-none"
                              title={`Занято уроком: ${student}`}
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 mb-0.5"></span>
                              <span className="truncate max-w-[80px] font-bold">{student}</span>
                              <span className="text-[9px] text-indigo-600">Урок</span>
                            </div>
                          );
                        }

                        if (slotState !== 'closed') {
                          return (
                            <button
                              key={`${dateStr}-${hour}`}
                              type="button"
                              onClick={() => handleToggleWeekCell(dateStr, hour)}
                              className={`p-1.5 border-r last:border-r-0 border-slate-200 transition-colors flex flex-col items-center justify-center group cursor-pointer ${
                                slotState === 'open_recurring'
                                  ? 'bg-emerald-100/85 hover:bg-rose-100 text-emerald-900 hover:text-rose-800'
                                  : 'bg-teal-50 hover:bg-rose-100 text-teal-900 hover:text-rose-800'
                              }`}
                              title={
                                slotState === 'open_recurring'
                                  ? 'Открыто по постоянному графику. Клик = закрыть только на этот день'
                                  : 'Разовое окно. Клик = закрыть'
                              }
                            >
                              <span className="flex items-center space-x-1 font-bold text-[11px] group-hover:hidden">
                                {slotState === 'open_recurring' ? (
                                  <InfinityIcon size={12} className="text-emerald-700" />
                                ) : (
                                  <Check size={11} className="text-teal-700 stroke-[3]" />
                                )}
                                <span>{slotState === 'open_recurring' ? 'Постоянно' : 'Разовое'}</span>
                              </span>
                              <span className="hidden group-hover:flex items-center space-x-1 font-bold text-[11px] text-rose-700">
                                <X size={11} className="stroke-[3]" />
                                <span>Закрыть</span>
                              </span>
                            </button>
                          );
                        }

                        return (
                          <button
                            key={`${dateStr}-${hour}`}
                            type="button"
                            onClick={() => handleToggleWeekCell(dateStr, hour)}
                            className={`p-1.5 border-r last:border-r-0 border-slate-200 transition-colors flex items-center justify-center group cursor-pointer ${
                              isExceptionClosed
                                ? 'bg-rose-50/50 hover:bg-emerald-50 text-rose-400 hover:text-emerald-700'
                                : 'bg-white hover:bg-emerald-50 text-slate-300 hover:text-emerald-700'
                            }`}
                            title={
                              isExceptionClosed
                                ? 'Закрыто как исключение на эту дату. Клик = снова открыть'
                                : 'Кликните, чтобы открыть разовое окно'
                            }
                          >
                            {isExceptionClosed ? (
                              <span className="text-[10px] font-semibold text-rose-400 group-hover:text-emerald-700">
                                <span className="group-hover:hidden">Выходной</span>
                                <span className="hidden group-hover:inline">+ Вернуть</span>
                              </span>
                            ) : (
                              <span className="text-[11px] font-medium opacity-0 group-hover:opacity-100 transition-opacity text-emerald-700">
                                + Открыть
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}

        {/* Footer with Honest Cloud Save Confirmation */}
        <div className="px-5 sm:px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center space-x-2 text-xs">
            {saveStatus === 'saving' ? (
              <span className="flex items-center space-x-1.5 text-indigo-700 font-bold">
                <Loader2 size={14} className="animate-spin" />
                <span>Сохраняем в облако...</span>
              </span>
            ) : saveStatus === 'saved' && !hasUnsavedChanges ? (
              <span className="flex items-center space-x-1.5 text-emerald-700 font-bold bg-emerald-100 px-2.5 py-1 rounded-lg border border-emerald-200">
                <CheckCircle2 size={14} />
                <span>Сохранено в облаке! При перезагрузке всё останется</span>
              </span>
            ) : saveStatus === 'error' ? (
              <span className="flex items-center space-x-1.5 text-rose-700 font-bold bg-rose-100 px-2.5 py-1 rounded-lg border border-rose-200">
                <AlertTriangle size={14} />
                <span>Не удалось отправить в облако (сохранено локально). Повторите</span>
              </span>
            ) : hasUnsavedChanges ? (
              <span className="flex items-center space-x-1.5 text-amber-800 font-bold bg-amber-100 px-2.5 py-1 rounded-lg border border-amber-200">
                <AlertTriangle size={14} />
                <span>Есть несохранённые изменения — нажмите «Сохранить»</span>
              </span>
            ) : (
              <span className="text-slate-600">
                На неделю: <strong className="text-emerald-700">{activeWeekOpenSlotsCount}</strong> окон • Навсегда:{' '}
                <strong className="text-indigo-700">{recurringCount}</strong> ч/нед
              </span>
            )}
          </div>

          <div className="flex items-center space-x-2 ml-auto">
            <button
              type="button"
              onClick={handleSaveAndClose}
              disabled={saveStatus === 'saving'}
              className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold text-xs rounded-xl transition-colors cursor-pointer disabled:opacity-50"
            >
              Закрыть
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={saveStatus === 'saving'}
              className={`px-5 py-2 font-extrabold text-xs rounded-xl shadow-xs transition-all flex items-center space-x-1.5 cursor-pointer disabled:opacity-60 ${
                saveStatus === 'saved' && !hasUnsavedChanges
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-indigo-600 hover:bg-indigo-700 text-white ring-2 ring-indigo-300'
              }`}
            >
              {saveStatus === 'saving' ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>Сохранение...</span>
                </>
              ) : saveStatus === 'saved' && !hasUnsavedChanges ? (
                <>
                  <CheckCircle2 size={14} />
                  <span>Сохранено в облаке ✓</span>
                </>
              ) : (
                <>
                  <Save size={14} />
                  <span>
                    {activeTab === 'recurring'
                      ? 'Сохранить расписание навсегда'
                      : 'Сохранить расписание'}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
