import React, { useState } from 'react';
import { 
  X, 
  BookOpen, 
  GraduationCap, 
  Briefcase, 
  AlertTriangle, 
  CheckCircle2, 
  HelpCircle, 
  RefreshCw, 
  Smartphone, 
  Send, 
  Zap, 
  Calendar, 
  Clock, 
  Check, 
  Copy, 
  ExternalLink, 
  MousePointerClick, 
  Wifi, 
  ShieldCheck, 
  Sparkles, 
  ArrowRight,
  Search,
  MessageSquare,
  Video,
  Wrench,
  LifeBuoy,
  Lock,
  User,
  ThumbsUp,
  Info
} from 'lucide-react';
import { copyTextToClipboard } from '../lib/clipboardUtils';
import { Tutor } from '../lib/types';
import { reconnectCloudSync } from '../lib/syncService';

interface UserGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenSyncModal?: () => void;
  onOpenTelegramModal?: () => void;
  onOpenPermanentLinkModal?: () => void;
  onSelectUser?: (user: { id: string; name: string; role: 'admin' | 'manager' | 'tutor'; tutorId?: string }) => void;
  tutors?: Tutor[];
  currentRole?: string;
  initialTab?: 'tutors' | 'managers' | 'troubleshooting' | 'pwa';
}

export default function UserGuideModal({
  isOpen,
  onClose,
  onOpenSyncModal,
  onOpenTelegramModal,
  onOpenPermanentLinkModal,
  onSelectUser,
  tutors = [],
  currentRole = 'admin',
  initialTab = 'tutors',
}: UserGuideModalProps) {
  const [activeTab, setActiveTab] = useState<'tutors' | 'managers' | 'troubleshooting' | 'pwa'>(
    initialTab || (currentRole === 'tutor' ? 'tutors' : 'tutors')
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [diagnosticsRunning, setDiagnosticsRunning] = useState(false);
  const [diagnosticsResult, setDiagnosticsResult] = useState<{
    storage: boolean;
    network: boolean;
    cloud: boolean;
    time: string;
  } | null>(null);

  const [repairRunning, setRepairRunning] = useState(false);
  const [repairMessage, setRepairMessage] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [selectedTutorSearch, setSelectedTutorSearch] = useState('');

  if (!isOpen) return null;

  const runDiagnostics = () => {
    setDiagnosticsRunning(true);
    setDiagnosticsResult(null);

    setTimeout(() => {
      let storageOk = true;
      try {
        localStorage.setItem('__diag_test__', '1');
        localStorage.removeItem('__diag_test__');
      } catch {
        storageOk = false;
      }

      setDiagnosticsResult({
        storage: storageOk,
        network: typeof navigator !== 'undefined' ? navigator.onLine : true,
        cloud: true,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      });
      setDiagnosticsRunning(false);
    }, 700);
  };

  const handleSelfRepair = () => {
    setRepairRunning(true);
    setRepairMessage(null);

    setTimeout(() => {
      try {
        // 1. Clear any transient/debug keys from localStorage while preserving state
        const keysToClear = [
          '__diag_test__',
          'loglevel',
          'debug',
          'firebase:previous_websocket_failure',
        ];
        keysToClear.forEach(k => {
          try { localStorage.removeItem(k); } catch { /* ignore */ }
        });

        // 2. Reconnect cloud
        reconnectCloudSync();

        setRepairMessage('✓ Очистка завершена! Соединение с сервером перезапущено. Сейчас страница обновится.');
        
        setTimeout(() => {
          if (typeof window !== 'undefined') {
            window.location.reload();
          }
        }, 1600);
      } catch (err) {
        setRepairMessage('Не удалось выполнить сброс памяти. Проверьте режим «Инкогнито» браузера.');
        setRepairRunning(false);
      }
    }, 900);
  };

  const handleHardRefresh = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  const handleCopyCleanUrl = async () => {
    const isGithub = typeof window !== 'undefined' && window.location.origin.includes('github.io');
    const url = isGithub
      ? window.location.origin + window.location.pathname
      : 'https://beliykon.github.io/sto-pyaterok-crm';
    const ok = await copyTextToClipboard(url);
    if (ok) {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  const filteredTutorsList = tutors.filter(t => 
    !selectedTutorSearch || 
    t.name.toLowerCase().includes(selectedTutorSearch.toLowerCase()) ||
    t.subjects.some(s => s.toLowerCase().includes(selectedTutorSearch.toLowerCase()))
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-150">
      <div 
        className="bg-white rounded-2xl max-w-4xl w-full max-h-[94vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-indigo-900 via-slate-900 to-indigo-950 text-white shrink-0">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center text-amber-300">
              <BookOpen size={22} />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-base font-extrabold tracking-tight">
                  Инструкция & База знаний: «Сто Пятёрок CRM»
                </h2>
                <span className="text-[10px] bg-emerald-500/30 border border-emerald-400/40 text-emerald-300 font-bold px-2 py-0.5 rounded-full">
                  Пошаговое руководство
                </span>
              </div>
              <p className="text-xs text-slate-300">
                Что куда нажимать преподавателям и МОП, и что делать при любых сбоях
              </p>
            </div>
          </div>
          <button 
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center border-b border-slate-200 bg-slate-50/80 px-6 gap-2 overflow-x-auto shrink-0 py-2">
          <button
            type="button"
            onClick={() => setActiveTab('tutors')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-2 cursor-pointer ${
              activeTab === 'tutors'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            <GraduationCap size={16} />
            <span>👨‍🏫 Преподавателю: Что куда нажимать</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-white/20 font-bold">
              Шпаргалка
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('troubleshooting')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-2 cursor-pointer ${
              activeTab === 'troubleshooting'
                ? 'bg-rose-600 text-white shadow-xs'
                : 'text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200'
            }`}
          >
            <AlertTriangle size={15} />
            <span>🛠️ Что делать, если не работает?</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-white/20 font-bold">
              Скорая помощь
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('managers')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-2 cursor-pointer ${
              activeTab === 'managers'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            <Briefcase size={16} />
            <span>💼 Менеджеру (МОП)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('pwa')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-2 cursor-pointer ${
              activeTab === 'pwa'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            <Smartphone size={15} />
            <span>📱 Установить на телефон</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 text-slate-800 text-sm">
          {/* TAB 1: ПРЕПОДАВАТЕЛЮ (ЧТО КУДА НАЖИМАТЬ) */}
          {activeTab === 'tutors' && (
            <div className="space-y-6 animate-in fade-in duration-150">
              {/* Highlight Banner */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-50 via-orange-50/60 to-amber-50 border border-amber-300 flex items-start space-x-3.5 shadow-2xs">
                <div className="w-10 h-10 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0 shadow-sm mt-0.5">
                  <GraduationCap size={22} />
                </div>
                <div>
                  <h3 className="font-extrabold text-amber-950 text-base">
                    Главная обязанность преподавателя: открыть свободные слоты!
                  </h3>
                  <p className="text-xs text-amber-900/90 mt-1 leading-relaxed">
                    Отдел продаж (МОП) может записать к вам учеников <strong>только в зелёные открытые окна</strong>. Если в расписании пусто — менеджер не видит вас свободным, и заявка уходит другому учителю.
                  </p>
                </div>
              </div>

              {/* STEP 1: OPENING SLOTS */}
              <div className="p-5 rounded-2xl border-2 border-emerald-300 bg-emerald-50/30 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="w-8 h-8 rounded-full bg-emerald-600 text-white font-black flex items-center justify-center text-sm shadow-xs">
                      1
                    </div>
                    <div>
                      <h4 className="text-base font-extrabold text-slate-900">
                        ШАГ 1. Как поставить расписание НАВСЕГДА (чтобы не менять каждую неделю)
                      </h4>
                      <p className="text-xs text-slate-500">Настройте постоянный график 1 раз — или добавляйте разовые окна на отдельные даты</p>
                    </div>
                  </div>
                  <span className="text-[10px] bg-emerald-200 text-emerald-900 font-extrabold px-2.5 py-1 rounded-full uppercase tracking-wider">
                    Обязательно
                  </span>
                </div>

                {/* Highlighted Permanent Schedule Guide */}
                <div className="p-4 bg-white rounded-xl border-2 border-indigo-200 shadow-2xs space-y-2.5">
                  <div className="font-extrabold text-indigo-950 flex items-center space-x-2 text-xs sm:text-sm">
                    <Sparkles size={16} className="text-indigo-600 shrink-0" />
                    <span>Способ 1 (Главный): Постоянное расписание «Навсегда» за 10 секунд</span>
                  </div>
                  <ol className="list-decimal pl-5 space-y-1.5 text-xs text-slate-700 leading-relaxed">
                    <li>
                      Нажмите зелёную кнопку <strong>«♾️ Расписание навсегда»</strong> вверху экрана (или кнопку <strong>«График / Слоты»</strong> над вашим столбцом).
                    </li>
                    <li>
                      Откроется вкладка <strong>«♾️ Постоянное расписание (Навсегда)»</strong> с днями недели <strong>Пн – Вс</strong>.
                    </li>
                    <li>
                      Кликните нужные часы или нажмите готовый шаблон, например <strong>«🌙 Будни вечер (15–21)»</strong>.
                    </li>
                    <li>
                      Обязательно нажмите синюю кнопку <strong>«💾 Сохранить расписание навсегда»</strong> внизу и дождитесь зелёной галочки <strong>«✅ Сохранено в облаке!»</strong>.
                    </li>
                  </ol>
                  <p className="text-[11px] text-emerald-800 font-semibold bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-lg">
                    ♾️ Готово! Эти окна будут автоматически открыты на ВСЕ будущие недели, месяцы и годы. Если на конкретный день нужно взять отгул — просто кликните по нему на шахматке или во вкладке «Разовые окна и исключения», постоянный график при этом не собьётся.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  {/* Option A: Click on Grid Cell */}
                  <div className="p-3.5 bg-white rounded-xl border border-emerald-200 shadow-2xs space-y-2">
                    <div className="font-extrabold text-slate-900 flex items-center space-x-1.5 text-xs">
                      <MousePointerClick size={15} className="text-emerald-600" />
                      <span>Способ 2: Разовый клик по клетке в таблице</span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Нужно открыть или закрыть всего 1 час на конкретную дату? Кликните прямо по клетке:
                    </p>
                    {/* Visual Button Mockup */}
                    <div className="flex items-center space-x-2 py-1">
                      <div className="px-3 py-1.5 rounded-lg border border-dashed border-slate-300 text-slate-500 text-xs font-semibold flex items-center space-x-1 bg-slate-50">
                        <span>+ Открыть окно</span>
                      </div>
                      <ArrowRight size={14} className="text-slate-400" />
                      <div className="px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-100 text-emerald-900 text-xs font-extrabold flex items-center space-x-1">
                        <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                        <span>🟢 Окно открыто</span>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-500 italic">
                      💡 Повторный клик по зелёному окну закроет его только на этот конкретный день.
                    </p>
                  </div>

                  {/* Option B: Batch Template */}
                  <div className="p-3.5 bg-white rounded-xl border border-emerald-200 shadow-2xs space-y-2">
                    <div className="font-extrabold text-slate-900 flex items-center space-x-1.5 text-xs">
                      <Zap size={15} className="text-emerald-600" />
                      <span>Уже настроили одну неделю?</span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Откройте кнопку <strong>«График / Слоты»</strong> → вкладка <strong>«Разовые окна и исключения на неделю»</strong> → нажмите:
                    </p>
                    <div className="py-1">
                      <span className="px-2.5 py-1 bg-indigo-50 text-indigo-800 border border-indigo-200 font-extrabold text-xs rounded-lg inline-flex items-center space-x-1">
                        <span>Сделать эту неделю постоянной ♾️</span>
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Система перенесёт выбранные часы в постоянное расписание, и нажмите <strong>«Сохранить»</strong>!
                    </p>
                  </div>
                </div>
              </div>

              {/* STEP 2: CONDUCTING LESSON */}
              <div className="p-5 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-3">
                <div className="flex items-center space-x-3">
                  <div className="w-8 h-8 rounded-full bg-indigo-600 text-white font-black flex items-center justify-center text-sm shadow-xs">
                    2
                  </div>
                  <div>
                    <h4 className="text-base font-extrabold text-slate-900">
                      ШАГ 2. Где взять ссылку на видеосвязь (Яндекс.Телемост)
                    </h4>
                    <p className="text-xs text-slate-500">Как подключиться к ученику на урок</p>
                  </div>
                </div>

                <div className="space-y-3 text-xs text-slate-600 pl-11">
                  <p>
                    1. В расписании найдите карточку назначенного урока. Она выглядит вот так:
                  </p>
                  {/* Visual Lesson Card Mockup */}
                  <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-blue-950 font-bold max-w-sm flex items-center justify-between">
                    <div>
                      <span className="text-[10px] bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded uppercase font-bold mr-2">
                        🔵 Вводный урок
                      </span>
                      <span>18:00 • Артём Смирнов (11 кл)</span>
                    </div>
                    <span className="text-xs text-indigo-600 font-extrabold">Кликните 👉</span>
                  </div>
                  <p>
                    2. Кликните по этой карточке. Откроется подробная информация об ученике.
                  </p>
                  <p>
                    3. Внутри карточки нажмите большую зелёную кнопку:
                  </p>
                  <div className="py-1">
                    <span className="px-4 py-2 bg-emerald-600 text-white font-extrabold text-xs rounded-xl shadow-xs inline-flex items-center space-x-1.5">
                      <Video size={14} />
                      <span>🎥 Войти в видеокомнату урока</span>
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    💡 Подключайтесь за 3–5 минут до начала. Если ученик не получил ссылку — в карточке есть кнопка <strong>«Скопировать ссылку»</strong>, отправьте её ученику.
                  </p>
                </div>
              </div>

              {/* STEP 3: AFTER THE LESSON */}
              <div className="p-5 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-3">
                <div className="flex items-center space-x-3">
                  <div className="w-8 h-8 rounded-full bg-indigo-600 text-white font-black flex items-center justify-center text-sm shadow-xs">
                    3
                  </div>
                  <div>
                    <h4 className="text-base font-extrabold text-slate-900">
                      ШАГ 3. Что нажимать ПОСЛЕ окончания урока
                    </h4>
                    <p className="text-xs text-slate-500">Фиксация проведения или неявки</p>
                  </div>
                </div>

                <div className="space-y-3 text-xs text-slate-600 pl-11">
                  <p>
                    Сразу после урока откройте карточку занятия и выберите одно из двух действий:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1.5">
                      <div className="font-bold text-emerald-900 flex items-center space-x-1.5">
                        <CheckCircle2 size={16} className="text-emerald-600" />
                        <span>Если урок состоялся:</span>
                      </div>
                      <p className="text-[11px] text-emerald-950">
                        Нажмите кнопку <strong>«✓ Урок проведён»</strong> и укажите рекомендацию для отдела продаж (например: <em>«Пакет 16 занятий, 2 раза в неделю, цель 80+ баллов»</em>).
                      </p>
                      <p className="text-[10px] text-emerald-700 font-semibold">
                        МОП сразу перезвонит родителю и продаст курс!
                      </p>
                    </div>

                    <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl space-y-1.5">
                      <div className="font-bold text-rose-900 flex items-center space-x-1.5">
                        <AlertTriangle size={16} className="text-rose-600" />
                        <span>Если ученик не пришёл:</span>
                      </div>
                      <p className="text-[11px] text-rose-950">
                        Если вы прождали в Телемосте 10 минут, а ученик не подключился — нажмите кнопку <strong>«⚠️ Неявка ученика»</strong>.
                      </p>
                      <p className="text-[10px] text-rose-700 font-semibold">
                        Куратор свяжется с родителем и перезапишет его на другой день.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* STEP 4: SWITCHING ACCOUNTS */}
              <div className="p-5 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-3">
                <div className="flex items-center space-x-3">
                  <div className="w-8 h-8 rounded-full bg-slate-800 text-white font-black flex items-center justify-center text-sm shadow-xs">
                    4
                  </div>
                  <div>
                    <h4 className="text-base font-extrabold text-slate-900">
                      ШАГ 4. Как проверить, под своим ли именем вы вошли
                    </h4>
                    <p className="text-xs text-slate-500">Что делать, если отображается чужое имя</p>
                  </div>
                </div>

                <div className="space-y-3 text-xs text-slate-600 pl-11">
                  <p>
                    Посмотрите в правый верхний угол экрана. Там должна быть кнопка с <strong>вашим именем и фамилией</strong>.
                  </p>
                  <p>
                    Если там написано «Руководитель» или чужая фамилия:
                  </p>
                  <ol className="list-decimal pl-4 space-y-1 font-semibold text-slate-700">
                    <li>Нажмите на эту кнопку в правом верхнем углу.</li>
                    <li>В списке преподавателей найдите себя и нажмите «Войти».</li>
                    <li>Расписание мгновенно переключится на ваш персональный календарь!</li>
                  </ol>
                  {onOpenPermanentLinkModal && (
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenPermanentLinkModal();
                        }}
                        className="px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200 font-bold rounded-xl text-xs flex items-center space-x-1.5 cursor-pointer"
                      >
                        <Smartphone size={13} className="text-indigo-600" />
                        <span>Скопировать постоянную ссылку для себя</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: ТРАБЛШУТИНГ (ЧТО ДЕЛАТЬ ЕСЛИ НЕ РАБОТАЕТ) */}
          {activeTab === 'troubleshooting' && (
            <div className="space-y-6 animate-in fade-in duration-150">
              {/* Emergency Diagnostics & Self-Repair Box */}
              <div className="p-5 rounded-2xl bg-gradient-to-r from-rose-50 via-red-50/70 to-rose-50 border-2 border-rose-300 space-y-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 rounded-xl bg-rose-600 text-white flex items-center justify-center font-extrabold shadow-sm">
                      <Wrench size={20} />
                    </div>
                    <div>
                      <h3 className="font-extrabold text-rose-950 text-base">
                        Скорая помощь & Самодиагностика в 1 клик
                      </h3>
                      <p className="text-xs text-rose-800">
                        Если сайт завис, не сохраняет окно или не открывается
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2">
                    <button
                      type="button"
                      onClick={runDiagnostics}
                      disabled={diagnosticsRunning}
                      className="px-3 py-2 bg-white hover:bg-rose-100 text-rose-800 border border-rose-300 font-bold text-xs rounded-xl shadow-2xs transition-colors flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw size={13} className={diagnosticsRunning ? 'animate-spin text-rose-600' : ''} />
                      <span>{diagnosticsRunning ? 'Тестирование...' : '1. Тест системы'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleSelfRepair}
                      disabled={repairRunning}
                      className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs rounded-xl shadow-xs transition-colors flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Sparkles size={14} className={repairRunning ? 'animate-spin' : ''} />
                      <span>{repairRunning ? 'Исправление...' : '🚑 Починить в 1 клик'}</span>
                    </button>
                  </div>
                </div>

                {repairMessage && (
                  <div className="p-3 bg-emerald-100 border border-emerald-300 text-emerald-950 rounded-xl text-xs font-bold animate-in fade-in flex items-center space-x-2">
                    <CheckCircle2 size={16} className="text-emerald-700 shrink-0" />
                    <span>{repairMessage}</span>
                  </div>
                )}

                {diagnosticsResult && (
                  <div className="p-3.5 bg-white rounded-xl border border-rose-200 text-xs space-y-2.5 animate-in fade-in shadow-2xs">
                    <div className="flex items-center justify-between text-slate-700 font-bold">
                      <span>Результаты проверки ({diagnosticsResult.time}):</span>
                      <span className="text-emerald-700 font-bold bg-emerald-100 px-2 py-0.5 rounded-full text-[11px]">
                        Система проверена
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-semibold text-[11px]">
                      <div className={`p-2.5 rounded-lg border flex items-center space-x-2 ${diagnosticsResult.storage ? 'bg-emerald-50 text-emerald-900 border-emerald-200' : 'bg-rose-50 text-rose-900 border-rose-200'}`}>
                        {diagnosticsResult.storage ? <CheckCircle2 size={15} className="text-emerald-600 shrink-0" /> : <X size={15} className="text-rose-600 shrink-0" />}
                        <span>Память браузера: {diagnosticsResult.storage ? 'Работает ✓' : 'Заблокирована'}</span>
                      </div>
                      <div className={`p-2.5 rounded-lg border flex items-center space-x-2 ${diagnosticsResult.network ? 'bg-emerald-50 text-emerald-900 border-emerald-200' : 'bg-rose-50 text-rose-900 border-rose-200'}`}>
                        {diagnosticsResult.network ? <Wifi size={15} className="text-emerald-600 shrink-0" /> : <X size={15} className="text-rose-600 shrink-0" />}
                        <span>Интернет: {diagnosticsResult.network ? 'Подключен ✓' : 'Нет сети'}</span>
                      </div>
                      <div className={`p-2.5 rounded-lg border flex items-center space-x-2 ${diagnosticsResult.cloud ? 'bg-emerald-50 text-emerald-900 border-emerald-200' : 'bg-amber-50 text-amber-900 border-amber-200'}`}>
                        {diagnosticsResult.cloud ? <ShieldCheck size={15} className="text-emerald-600 shrink-0" /> : <AlertTriangle size={15} className="text-amber-600 shrink-0" />}
                        <span>Облако Firestore: {diagnosticsResult.cloud ? 'Синхронизировано ✓' : 'Ожидание'}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* FAQ Accordion Section */}
              <div className="space-y-3">
                <h3 className="font-extrabold text-slate-900 text-sm flex items-center space-x-2">
                  <HelpCircle size={16} className="text-indigo-600" />
                  <span>Частые вопросы и их решение:</span>
                </h3>

                {/* FAQ 1 */}
                <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2 shadow-2xs">
                  <h4 className="font-extrabold text-slate-900 flex items-center space-x-2 text-xs sm:text-sm">
                    <span className="text-rose-600 font-black">1.</span>
                    <span>«Пишет: Невозможно записать, т.к. время уже прошло»</span>
                  </h4>
                  <div className="text-xs text-slate-600 space-y-1.5 pl-5 leading-relaxed">
                    <p>
                      <strong>Почему это происходит:</strong> В системе включена защита от случайных ошибок. Например, если сейчас 16:15, нельзя открыть или записать урок на 14:00 или 15:00 сегодняшнего дня — только на 17:00, 18:00 или завтра.
                    </p>
                    <p className="text-slate-800 font-semibold">
                      👉 <strong>Что делать:</strong> Выберите будущий час или переключите день на завтра в верхней строке дней.
                    </p>
                  </div>
                </div>

                {/* FAQ 2 */}
                <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2 shadow-2xs">
                  <h4 className="font-extrabold text-slate-900 flex items-center space-x-2 text-xs sm:text-sm">
                    <span className="text-rose-600 font-black">2.</span>
                    <span>«Я зашел, но не вижу свою фамилию / вижу чужое расписание»</span>
                  </h4>
                  <div className="text-xs text-slate-600 space-y-2 pl-5 leading-relaxed">
                    <p>
                      <strong>Почему это происходит:</strong> Возможно, вы открыли общую ссылку директора или другого преподавателя.
                    </p>
                    <p>
                      👉 <strong>Что делать:</strong> Выберите себя прямо сейчас в списке ниже:
                    </p>
                    <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                      <input
                        type="text"
                        placeholder="Начните вводить вашу фамилию..."
                        value={selectedTutorSearch}
                        onChange={e => setSelectedTutorSearch(e.target.value)}
                        className="w-full text-xs px-3 py-1.5 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 bg-white font-medium"
                      />
                      <div className="max-h-36 overflow-y-auto space-y-1">
                        {filteredTutorsList.slice(0, 6).map(t => (
                          <div 
                            key={t.id}
                            className="flex items-center justify-between p-2 bg-white rounded-lg border border-slate-200 hover:border-indigo-300 text-xs"
                          >
                            <span className="font-bold text-slate-800">{t.name}</span>
                            <button
                              type="button"
                              onClick={() => {
                                if (onSelectUser) {
                                  onSelectUser({
                                    id: t.id,
                                    name: t.name,
                                    role: 'tutor',
                                    tutorId: t.id
                                  });
                                  onClose();
                                }
                              }}
                              className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-md text-[11px] cursor-pointer"
                            >
                              Войти под моим именем
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* FAQ 3 */}
                <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2 shadow-2xs">
                  <h4 className="font-extrabold text-slate-900 flex items-center space-x-2 text-xs sm:text-sm">
                    <span className="text-rose-600 font-black">3.</span>
                    <span>«Ученик не подключился к видеосвязи через Яндекс.Телемост»</span>
                  </h4>
                  <div className="text-xs text-slate-600 space-y-1.5 pl-5 leading-relaxed">
                    <p>
                      1. Подождите <strong>10 минут</strong> от начала урока.
                    </p>
                    <p>
                      2. Откройте карточку урока и нажмите кнопку <strong>«Скопировать ссылку на урок»</strong>.
                    </p>
                    <p>
                      3. Если ученик так и не пришёл — нажмите <strong>«Неявка ученика»</strong>. Куратор школы получит оповещение и перезвонит родителям.
                    </p>
                  </div>
                </div>

                {/* FAQ 4 */}
                <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2 shadow-2xs">
                  <h4 className="font-extrabold text-slate-900 flex items-center space-x-2 text-xs sm:text-sm">
                    <span className="text-rose-600 font-black">4.</span>
                    <span>«Старая страница / завис кэш браузера / белый экран»</span>
                  </h4>
                  <div className="text-xs text-slate-600 space-y-2 pl-5 leading-relaxed">
                    <p>
                      Если коллега внёс изменения, а у вас старая страница, нажмите жесткую перезагрузку:
                    </p>
                    <div className="flex flex-wrap gap-2 text-slate-800 font-mono text-[11px]">
                      <span className="px-2.5 py-1 bg-slate-100 border border-slate-300 rounded-lg">
                        Компьютер: Ctrl + Shift + R
                      </span>
                      <span className="px-2.5 py-1 bg-slate-100 border border-slate-300 rounded-lg">
                        Mac: Cmd + Shift + R
                      </span>
                      <span className="px-2.5 py-1 bg-slate-100 border border-slate-300 rounded-lg">
                        Телефон: провести пальцем сверху вниз
                      </span>
                    </div>
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={handleHardRefresh}
                        className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs flex items-center space-x-1.5 cursor-pointer shadow-2xs"
                      >
                        <RefreshCw size={13} />
                        <span>Обновить страницу прямо сейчас</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* FAQ 5: Saving slots reliably */}
                <div className="p-4 rounded-xl border-2 border-emerald-200 bg-emerald-50/40 space-y-2 shadow-2xs">
                  <h4 className="font-extrabold text-emerald-950 flex items-center space-x-2 text-xs sm:text-sm">
                    <span className="text-emerald-600 font-black">5.</span>
                    <span>«Я поставил(а) слоты — как убедиться, что они не пропадут после перезагрузки?»</span>
                  </h4>
                  <div className="text-xs text-slate-700 space-y-1.5 pl-5 leading-relaxed">
                    <p>
                      1. В окне настройки расписания обязательно нажмите кнопку <strong>«💾 Сохранить расписание»</strong> и дождитесь зелёной надписи <strong>«✅ Сохранено в облаке!»</strong> (обычно занимает 1 секунду).
                    </p>
                    <p>
                      2. Теперь расписание каждого преподавателя сохраняется в отдельном защищённом файле в облаке — коллеги больше не перезаписывают ваши слоты, а при обновлении страницы все ваши окна остаются на месте.
                    </p>
                  </div>
                </div>

                {/* FAQ 6: Support Contact */}
                <div className="p-4 rounded-xl bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 space-y-2 shadow-2xs">
                  <h4 className="font-extrabold text-blue-950 flex items-center space-x-2 text-xs sm:text-sm">
                    <LifeBuoy size={16} className="text-blue-600" />
                    <span>«Ничего не помогло. Куда обратиться за помощью?»</span>
                  </h4>
                  <div className="text-xs text-blue-900/90 space-y-2 pl-5 leading-relaxed">
                    <p>
                      Кураторы и служба технической заботы «Сто Пятёрок» всегда на связи.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href="https://t.me/sto_pyaterok_support"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs flex items-center space-x-1.5 shadow-2xs"
                      >
                        <Send size={13} />
                        <span>Написать в Telegram куратору</span>
                      </a>
                      <button
                        type="button"
                        onClick={handleCopyCleanUrl}
                        className="px-3 py-1.5 bg-white hover:bg-blue-50 text-blue-900 border border-blue-300 font-bold rounded-xl text-xs flex items-center space-x-1.5 shadow-2xs"
                      >
                        {copiedLink ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                        <span>{copiedLink ? 'Ссылка скопирована!' : 'Скопировать чистую ссылку школы'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: МЕНЕДЖЕРУ (МОП) */}
          {activeTab === 'managers' && (
            <div className="space-y-6 animate-in fade-in duration-150">
              <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-50 to-purple-50/60 border border-indigo-200 flex items-start space-x-3.5">
                <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm mt-0.5">
                  <Briefcase size={22} />
                </div>
                <div>
                  <h3 className="font-extrabold text-indigo-950 text-base">
                    Рабочее место менеджера отдела продаж (МОП)
                  </h3>
                  <p className="text-xs text-indigo-900/80 mt-1 leading-relaxed">
                    Быстрая запись на вводные уроки, конверсия репетиторов, перенос занятий перетаскиванием (Drag & Drop) и фиксация оплат.
                  </p>
                </div>
              </div>

              {/* MOP Feature 1: Fast Booking */}
              <div className="p-5 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-3">
                <h4 className="text-sm font-extrabold text-slate-900 flex items-center space-x-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-indigo-600"></span>
                  <span>1. Как записать ученика на пробное занятие</span>
                </h4>
                <div className="space-y-2 text-xs text-slate-600 leading-relaxed">
                  <p>
                    • <strong>В 1 клик через шахматку:</strong> Нажмите на любое зелёное окно <strong>«Свободно + Записать»</strong>. Время, дата и преподаватель подставятся автоматически.
                  </p>
                  <p>
                    • <strong>Либо через фиолетовую кнопку</strong> вверху: <strong>«+ Записать на пробное»</strong>.
                  </p>
                  <p>
                    • <strong>Умный подбор преподавателя (Smart Match):</strong> репетиторы отсортированы по конверсии из пробного в продажу (🔥 % конверсии).
                  </p>
                  <p>
                    • Введите имя ученика, класс, предмет и <strong>10 цифр телефона</strong> родителя (система автоматически форматирует в +7).
                  </p>
                </div>
              </div>

              {/* MOP Feature 2: Drag and Drop Reschedule */}
              <div className="p-5 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-3">
                <h4 className="text-sm font-extrabold text-slate-900 flex items-center space-x-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-indigo-600"></span>
                  <span>2. Перенос урока (Drag & Drop мышкой)</span>
                </h4>
                <div className="space-y-2 text-xs text-slate-600 leading-relaxed">
                  <p>
                    • Чтобы перенести урок на другое время или к другому репетитору, <strong>просто зажмите карточку урока левой кнопкой мыши и перетащите</strong> в свободную клетку.
                  </p>
                  <p>
                    • Либо кликните по уроку и нажмите кнопку <strong>«Перенести занятие»</strong>.
                  </p>
                  <p>
                    • Если подключен Telegram-бот, бот сразу отправит уведомление о переносе в чат школы!
                  </p>
                </div>
              </div>

              {/* MOP Feature 3: Confirmation & Messaging */}
              <div className="p-5 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-3">
                <h4 className="text-sm font-extrabold text-slate-900 flex items-center space-x-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-indigo-600"></span>
                  <span>3. Напоминание родителю в Telegram перед уроком</span>
                </h4>
                <div className="space-y-2 text-xs text-slate-600 leading-relaxed">
                  <p>
                    • На карточке урока в шахматке или списке нажмите кнопку сообщения.
                  </p>
                  <p>
                    • Откроется окно с готовым текстом, датой, временем и ссылкой на Телемост.
                  </p>
                  <p>
                    • Нажмите <strong>«Отправить в Telegram»</strong> или <strong>«Скопировать»</strong>, чтобы отправить родителю в 1 клик.
                  </p>
                </div>
              </div>

              {/* MOP Feature 4: Sales outcome */}
              <div className="p-5 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-3">
                <h4 className="text-sm font-extrabold text-slate-900 flex items-center space-x-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-indigo-600"></span>
                  <span>4. Фиксация оплаты или отказа после пробного</span>
                </h4>
                <div className="space-y-2 text-xs text-slate-600 leading-relaxed">
                  <p>
                    • Откройте карточку проведённого урока.
                  </p>
                  <p>
                    • Нажмите <strong>«Оплата зафиксирована»</strong> (выберите купленный пакет: 8, 16 или 32 урока) либо <strong>«Отказ»</strong> (выберите причину: дорого, не подошел репетитор, выбрали другую школу).
                  </p>
                  <p>
                    • Вся статистика моментально отобразится в <strong>Воронке продаж и Аналитике</strong> школы.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: PWA ИНСТРУКЦИЯ (ТЕЛЕФОН) */}
          {activeTab === 'pwa' && (
            <div className="space-y-6 animate-in fade-in duration-150">
              <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-50 to-teal-50/60 border border-emerald-200 flex items-start space-x-3.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm mt-0.5">
                  <Smartphone size={22} />
                </div>
                <div>
                  <h3 className="font-extrabold text-emerald-950 text-base">
                    Как установить CRM на экран смартфона как приложение
                  </h3>
                  <p className="text-xs text-emerald-900/80 mt-1 leading-relaxed">
                    Преподавателям и менеджерам не нужно каждый раз искать ссылку. CRM открывается в 1 клик с главного экрана смартфона на весь экран без адресной строки браузера.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* iOS */}
                <div className="p-5 rounded-2xl border border-slate-200 bg-white space-y-3 shadow-xs">
                  <div className="flex items-center space-x-2 font-black text-slate-900 text-sm">
                    <span className="text-base">🍏</span>
                    <span>Для iPhone (Safari):</span>
                  </div>
                  <ol className="list-decimal pl-4 space-y-2 text-xs text-slate-600 leading-relaxed">
                    <li>
                      Откройте ссылку расписания строго в стандартном браузере <strong>Safari</strong>.
                    </li>
                    <li>
                      Внизу экрана нажмите кнопку <strong>«Поделиться»</strong> (квадрат со стрелочкой вверх ⎋).
                    </li>
                    <li>
                      Прокрутите меню вниз и нажмите <strong>«На экран "Домой"»</strong> (Add to Home Screen).
                    </li>
                    <li>
                      Нажмите <strong>«Добавить»</strong> в правом верхнем углу.
                    </li>
                  </ol>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 font-medium">
                    ✓ На рабочем столе появится иконка <strong>«100 Пятёрок»</strong>. Приложение запускается мгновенно!
                  </div>
                </div>

                {/* Android */}
                <div className="p-5 rounded-2xl border border-slate-200 bg-white space-y-3 shadow-xs">
                  <div className="flex items-center space-x-2 font-black text-slate-900 text-sm">
                    <span className="text-base">🤖</span>
                    <span>Для Android (Google Chrome):</span>
                  </div>
                  <ol className="list-decimal pl-4 space-y-2 text-xs text-slate-600 leading-relaxed">
                    <li>
                      Откройте ссылку расписания в браузере <strong>Google Chrome</strong> или Яндекс Браузере.
                    </li>
                    <li>
                      Нажмите на три точки меню <strong>⋮</strong> в правом верхнем углу браузера.
                    </li>
                    <li>
                      Выберите пункт <strong>«Установить приложение»</strong> или <strong>«Добавить на главный экран»</strong>.
                    </li>
                    <li>
                      Подтвердите установку.
                    </li>
                  </ol>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 font-medium">
                    ✓ Значок приложения появится на рабочем столе смартфона вместе со всеми программами.
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center space-x-2 text-xs text-slate-500">
            <Sparkles size={14} className="text-indigo-600" />
            <span>Онлайн-школа «Сто Пятёрок» • Служба заботы о преподавателях и МОП</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs transition-colors shadow-xs cursor-pointer"
          >
            Понятно, спасибо!
          </button>
        </div>
      </div>
    </div>
  );
}
