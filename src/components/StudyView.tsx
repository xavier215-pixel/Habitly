import React, { useEffect, useMemo, useRef, useState } from 'react';
import { format } from 'date-fns';
import {
  BookOpen,
  Check,
  Edit3,
  GraduationCap,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import {
  DAY_LABELS,
  GradeGoal,
  LIMITS,
  ReadingGoal,
  StudyBlock,
  StudySessionLog,
} from '../types';
import { makeId } from '../lib/dataService';
import { todayKey } from '../lib/streaks';
import { ConfirmDialog } from './ConfirmDialog';
import { StudyTutorPanel } from './StudyTutorPanel';

type StudySubTab = 'timer' | 'tutor' | 'routine' | 'reading' | 'grades';

interface StudyViewProps {
  userId: string;
  studyBlocks: StudyBlock[];
  studySessions: StudySessionLog[];
  readingGoals: ReadingGoal[];
  gradeGoals: GradeGoal[];
  onSaveStudyBlock: (block: StudyBlock) => Promise<void>;
  onDeleteStudyBlock: (blockId: string) => Promise<void>;
  onToggleStudyBlock: (block: StudyBlock, dateStr: string, completed: boolean) => Promise<void>;
  onLogStudySession: (session: StudySessionLog) => Promise<void>;
  onSaveReadingGoal: (goal: ReadingGoal) => Promise<void>;
  onDeleteReadingGoal: (goalId: string) => Promise<void>;
  onSaveGradeGoal: (goal: GradeGoal) => Promise<void>;
  onDeleteGradeGoal: (goalId: string) => Promise<void>;
  onLoadStarterStudy: () => Promise<void>;
  onNotify: (title: string, body: string) => void;
}

const STUDY_COVER = '/src/assets/images/study_desk_cover_1798529142229.jpg';

const PRESETS = [
  { id: 'pomodoro', label: 'Pomodoro', focus: 25, breakMin: 5 },
  { id: 'deep', label: 'Deep work', focus: 50, breakMin: 10 },
  { id: 'sprint', label: 'Sprint', focus: 15, breakMin: 3 },
] as const;

export const StudyView: React.FC<StudyViewProps> = ({
  userId,
  studyBlocks,
  studySessions,
  readingGoals,
  gradeGoals,
  onSaveStudyBlock,
  onDeleteStudyBlock,
  onToggleStudyBlock,
  onLogStudySession,
  onSaveReadingGoal,
  onDeleteReadingGoal,
  onSaveGradeGoal,
  onDeleteGradeGoal,
  onLoadStarterStudy,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<StudySubTab>('timer');
  const [coverFailed, setCoverFailed] = useState(false);

  // Study timer state
  const [timerMode, setTimerMode] = useState<'focus' | 'break'>('focus');
  const [focusMinutes, setFocusMinutes] = useState(25);
  const [breakMinutes, setBreakMinutes] = useState(5);
  const [subject, setSubject] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const intervalRef = useRef<number | null>(null);

  // Modals
  const [editingBlock, setEditingBlock] = useState<StudyBlock | null>(null);
  const [isNewBlock, setIsNewBlock] = useState(false);
  const [editingBook, setEditingBook] = useState<ReadingGoal | null>(null);
  const [isNewBook, setIsNewBook] = useState(false);
  const [editingGrade, setEditingGrade] = useState<GradeGoal | null>(null);
  const [isNewGrade, setIsNewGrade] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'block' | 'reading' | 'grade';
    id: string;
    title: string;
  } | null>(null);

  const today = todayKey();
  const dow = new Date().getDay();

  const totalDurationSeconds = (timerMode === 'focus' ? focusMinutes : breakMinutes) * 60;

  useEffect(() => {
    if (!running) {
      if (intervalRef.current) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      return;
    }

    intervalRef.current = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          if (timerMode === 'focus') {
            const pts = Math.max(5, Math.min(100, Math.round(focusMinutes)));
            void onLogStudySession({
              id: makeId('study'),
              ownerId: userId,
              date: todayKey(),
              subject: subject.trim() || 'General study',
              durationMinutes: focusMinutes,
              pointsAwarded: pts,
              completedAt: new Date().toISOString(),
            });
            onNotify('Focus session complete', `+${pts} pts earned for ${focusMinutes} min of study.`);
            setTimerMode('break');
            return breakMinutes * 60;
          } else {
            onNotify('Break finished', 'Ready to start your next focus session!');
            setTimerMode('focus');
            return focusMinutes * 60;
          }
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (intervalRef.current) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [running, timerMode, focusMinutes, breakMinutes, subject, userId, onLogStudySession, onNotify]);

  const applyPreset = (focus: number, brk: number) => {
    setRunning(false);
    setFocusMinutes(focus);
    setBreakMinutes(brk);
    setTimerMode('focus');
    setSecondsLeft(focus * 60);
  };

  const handleLogEarly = async () => {
    const elapsedMinutes = Math.max(1, Math.round((totalDurationSeconds - secondsLeft) / 60));
    setRunning(false);
    const pts = Math.max(5, Math.min(100, elapsedMinutes));
    await onLogStudySession({
      id: makeId('study'),
      ownerId: userId,
      date: today,
      subject: subject.trim() || 'General study',
      durationMinutes: elapsedMinutes,
      pointsAwarded: pts,
      completedAt: new Date().toISOString(),
    });
    setSecondsLeft(focusMinutes * 60);
  };

  const focusedMinutesToday = useMemo(
    () =>
      studySessions
        .filter((s) => s.date === today)
        .reduce((acc, s) => acc + s.durationMinutes, 0),
    [studySessions, today]
  );

  const todaysBlocks = useMemo(
    () =>
      studyBlocks
        .filter((b) => b.daysOfWeek.length === 0 || b.daysOfWeek.includes(dow))
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [studyBlocks, dow]
  );

  const blocksDoneToday = todaysBlocks.filter((b) => b.completedDates.includes(today)).length;
  const avgGradeGap = useMemo(() => {
    if (gradeGoals.length === 0) return null;
    const avgCurrent =
      gradeGoals.reduce((acc, g) => acc + g.currentGrade, 0) / gradeGoals.length;
    return Math.round(avgCurrent);
  }, [gradeGoals]);

  const minsDisplay = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secsDisplay = String(secondsLeft % 60).padStart(2, '0');
  const pctElapsed =
    totalDurationSeconds > 0
      ? Math.max(0, Math.min(1, (totalDurationSeconds - secondsLeft) / totalDurationSeconds))
      : 0;
  const ringR = 88;
  const ringC = 2 * Math.PI * ringR;
  const ringOffset = ringC * (1 - pctElapsed);

  const formatDateShort = (dateStr: string) => {
    const [y, m, d] = dateStr.split('-').map(Number);
    if (!y || !m || !d) return dateStr;
    return format(new Date(y, m - 1, d), 'MMM d');
  };

  return (
    <div className="space-y-7">
      {/* Study Banner */}
      <div className="relative rounded-2xl overflow-hidden border border-[#E4E7E4] dark:border-[#242D47] h-48 sm:h-52 bg-[#090B14]">
        {!coverFailed ? (
          <img
            src={STUDY_COVER}
            alt="Minimalist dark study desk with glowing lamp, open notebook, and headphones"
            referrerPolicy="no-referrer"
            onError={() => setCoverFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#121727] via-[#090B14] to-[#1E1736]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#090B14]/90 via-[#090B14]/45 to-transparent flex flex-col justify-end p-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">Study hub</h2>
              <p className="mt-1 text-sm text-white/80 max-w-lg">
                Stay locked in with your focus timer, daily study routine, reading progress, and
                subject grade targets.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {studyBlocks.length === 0 && readingGoals.length === 0 && gradeGoals.length === 0 && (
                <button
                  type="button"
                  onClick={onLoadStarterStudy}
                  className="min-h-[40px] px-3.5 py-2 text-xs font-medium rounded-lg bg-white/15 backdrop-blur-md text-white border border-white/25 hover:bg-white/25 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Load starter setup
                </button>
              )}
              <button
                type="button"
                onClick={() => setSubTab('timer')}
                className="min-h-[40px] px-4 py-2 text-xs font-medium rounded-lg bg-white text-[#141916] hover:bg-white/90 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Timer className="w-3.5 h-3.5" />
                Focus timer
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-4">
          <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7]">Focused today</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#4F46E5] dark:text-[#9B6CFF]">
            {focusedMinutesToday}
            <span className="ml-1 text-xs font-sans font-normal text-[#5A625D] dark:text-[#9EA7C7]">
              min
            </span>
          </p>
        </div>

        <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-4">
          <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7]">Study routine</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#059669] dark:text-[#9B6CFF]">
            {blocksDoneToday}/{todaysBlocks.length}
          </p>
        </div>

        <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-4">
          <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7]">Reading goals</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#0891B2] dark:text-[#42D9FF]">
            {readingGoals.length}
          </p>
        </div>

        <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-4">
          <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7]">Avg grade</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#D97706] dark:text-[#FFBD69]">
            {avgGradeGap !== null ? `${avgGradeGap}%` : '—'}
          </p>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-lg bg-black/[0.05] dark:bg-[#1B2236]/75 backdrop-blur-md w-fit max-w-full overflow-x-auto">
        {(
          [
            { id: 'timer', label: 'Focus timer' },
            { id: 'tutor', label: 'AI Tutor' },
            { id: 'routine', label: 'Daily routine' },
            { id: 'reading', label: 'Reading goals' },
            { id: 'grades', label: 'Grade goals' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`min-h-[38px] px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subTab === tab.id
                ? 'bg-white dark:bg-[#252E47] text-[#141916] dark:text-[#F4F5FF] shadow-xs'
                : 'text-[#5A625D] dark:text-[#9EA7C7] hover:text-[#141916] dark:hover:text-[#F4F5FF]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* FOCUS TIMER TAB */}
      {subTab === 'timer' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-2xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-6 sm:p-8 flex flex-col items-center gap-6">
            <div className="flex flex-wrap items-center justify-center gap-2">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.focus, p.breakMin)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                    focusMinutes === p.focus && breakMinutes === p.breakMin
                      ? 'bg-[#EEF2FF] dark:bg-[#241B46] border-[#9B6CFF] dark:border-[#9B6CFF] text-[#4338CA] dark:text-[#DAC8FF]'
                      : 'border-[#D7DDD8] dark:border-[#2F3B5C] text-[#5A625D] dark:text-[#9EA7C7]'
                  }`}
                >
                  {p.label} ({p.focus}/{p.breakMin})
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-black/[0.05] dark:bg-[#1B2236]/75 backdrop-blur-md">
              <button
                type="button"
                onClick={() => {
                  setRunning(false);
                  setTimerMode('focus');
                  setSecondsLeft(focusMinutes * 60);
                }}
                className={`px-4 py-1.5 text-xs font-medium rounded-md ${
                  timerMode === 'focus'
                    ? 'bg-white dark:bg-[#252E47] text-[#4F46E5] dark:text-[#9B6CFF]'
                    : 'text-[#5A625D] dark:text-[#9EA7C7]'
                }`}
              >
                Focus
              </button>
              <button
                type="button"
                onClick={() => {
                  setRunning(false);
                  setTimerMode('break');
                  setSecondsLeft(breakMinutes * 60);
                }}
                className={`px-4 py-1.5 text-xs font-medium rounded-md ${
                  timerMode === 'break'
                    ? 'bg-white dark:bg-[#252E47] text-[#059669] dark:text-[#9B6CFF]'
                    : 'text-[#5A625D] dark:text-[#9EA7C7]'
                }`}
              >
                Break
              </button>
            </div>

            <div className="relative w-52 h-52 flex items-center justify-center">
              <svg width="208" height="208" viewBox="0 0 208 208" className="w-full h-full">
                <circle
                  cx="104"
                  cy="104"
                  r={ringR}
                  fill="none"
                  className="stroke-[#ECEFEC] dark:stroke-[#1B2236]"
                  strokeWidth="10"
                />
                <circle
                  cx="104"
                  cy="104"
                  r={ringR}
                  fill="none"
                  stroke={timerMode === 'focus' ? '#9B6CFF' : '#46D6A0'}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={ringC}
                  strokeDashoffset={ringOffset}
                  transform="rotate(-90 104 104)"
                  className="transition-all duration-500"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-mono text-4xl font-bold tabular-nums tracking-tight text-[#141916] dark:text-[#F4F5FF]">
                  {minsDisplay}:{secsDisplay}
                </span>
                <span className="mt-1 text-xs uppercase tracking-widest text-[#5A625D] dark:text-[#9EA7C7]">
                  {timerMode === 'focus' ? 'Deep focus' : 'Recharge'}
                </span>
              </div>
            </div>

            <input
              type="text"
              maxLength={60}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="What are you studying? (e.g., Math, History)"
              className="w-full max-w-sm min-h-[42px] px-3.5 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-center text-[#141916] dark:text-[#F4F5FF]"
            />

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setRunning((r) => !r)}
                className="min-h-[46px] px-7 rounded-xl bg-[#4F46E5] dark:bg-[#9B6CFF] text-white text-sm font-semibold hover:opacity-90 inline-flex items-center gap-2 whitespace-nowrap"
              >
                {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                {running ? 'Pause' : 'Start timer'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setRunning(false);
                  setSecondsLeft(totalDurationSeconds);
                }}
                aria-label="Reset timer"
                className="min-h-[46px] min-w-[46px] flex items-center justify-center rounded-xl border border-[#D7DDD8] dark:border-[#2F3B5C] text-[#5A625D] dark:text-[#9EA7C7] hover:bg-[#F2F4F2] dark:hover:bg-[#1B2236]"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              {timerMode === 'focus' && secondsLeft < totalDurationSeconds && (
                <button
                  type="button"
                  onClick={handleLogEarly}
                  className="min-h-[46px] px-4 rounded-xl border border-[#A7F3D0] dark:border-[#1F634D] bg-[#ECFDF5] dark:bg-[#0E2924] text-xs font-semibold text-[#047857] dark:text-[#46D6A0] whitespace-nowrap"
                >
                  Log session
                </button>
              )}
            </div>
          </div>

          {/* Custom Timer & Recent Sessions */}
          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-5 space-y-3">
              <h3 className="font-display text-sm font-semibold text-[#141916] dark:text-[#F4F5FF]">
                Custom timer length
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                    Focus (min)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={focusMinutes}
                    onChange={(e) => {
                      const val = Math.max(1, Math.min(180, Number(e.target.value) || 25));
                      setFocusMinutes(val);
                      if (!running && timerMode === 'focus') setSecondsLeft(val * 60);
                    }}
                    className="w-full min-h-[40px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                    Break (min)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={breakMinutes}
                    onChange={(e) => {
                      const val = Math.max(1, Math.min(60, Number(e.target.value) || 5));
                      setBreakMinutes(val);
                      if (!running && timerMode === 'break') setSecondsLeft(val * 60);
                    }}
                    className="w-full min-h-[40px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-5 space-y-3">
              <h3 className="font-display text-sm font-semibold text-[#141916] dark:text-[#F4F5FF]">
                Recent focus sessions
              </h3>
              {studySessions.length === 0 ? (
                <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7] py-3">
                  Complete a timer session to record your study history and earn points.
                </p>
              ) : (
                <div className="divide-y divide-black/[0.06] dark:divide-white/[0.07] max-h-64 overflow-y-auto">
                  {studySessions.slice(0, 10).map((s) => (
                    <div key={s.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-medium text-[#141916] dark:text-[#F4F5FF] truncate">
                          {s.subject}
                        </p>
                        <p className="font-mono tabular-nums text-[#5A625D] dark:text-[#9EA7C7]">
                          {formatDateShort(s.date)} · {s.durationMinutes} min
                        </p>
                      </div>
                      <span className="font-mono tabular-nums text-[#059669] dark:text-[#9B6CFF] shrink-0">
                        +{s.pointsAwarded} pts
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* DAILY STUDY ROUTINE TAB */}
      {subTab === 'tutor' && (
        <StudyTutorPanel
          userId={userId}
          readingGoals={readingGoals}
          gradeGoals={gradeGoals}
          studyBlocks={studyBlocks}
          onSaveStudyBlock={onSaveStudyBlock}
          onNotify={onNotify}
        />
      )}

      {subTab === 'routine' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
                Daily study routine
              </h3>
              <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7] mt-0.5">
                Build repeatable study blocks and launch the focus timer right from any block.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsNewBlock(true);
                setEditingBlock({
                  id: makeId('sblock'),
                  ownerId: userId,
                  title: '',
                  subject: '',
                  startTime: '16:00',
                  durationMinutes: 30,
                  daysOfWeek: [1, 2, 3, 4, 5],
                  completedDates: [],
                  pointsReward: 20,
                  notes: '',
                });
              }}
              className="min-h-[40px] px-4 rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add study block
            </button>
          </div>

          {studyBlocks.length === 0 ? (
            <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-10 text-center space-y-3">
              <p className="text-sm font-medium text-[#141916] dark:text-[#F4F5FF]">
                No study routine blocks yet
              </p>
              <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7] max-w-md mx-auto">
                Add recurring blocks like Homework Review or Flashcards, or load a ready-made study
                starter set.
              </p>
              <div className="pt-2 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={onLoadStarterStudy}
                  className="min-h-[40px] px-4 rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-xs font-medium text-[#141916] dark:text-[#F4F5FF]"
                >
                  Load starter setup
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] divide-y divide-black/[0.06] dark:divide-white/[0.07]">
              {studyBlocks.map((block) => {
                const done = block.completedDates.includes(today);
                return (
                  <div
                    key={block.id}
                    className="flex items-center gap-4 px-4 sm:px-5 py-4 hover:bg-[#FAFBF9] dark:hover:bg-[#1B2236] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onToggleStudyBlock(block, today, !done)}
                      aria-label={done ? `Mark ${block.title} incomplete` : `Complete ${block.title}`}
                      className={`min-h-[42px] min-w-[42px] rounded-full flex items-center justify-center shrink-0 border-2 transition-colors ${
                        done
                          ? 'bg-[#1F5E45] dark:bg-[#9B6CFF] border-[#1F5E45] dark:border-[#9B6CFF] text-white dark:text-[#090B14]'
                          : 'border-[#C5CCC7] dark:border-[#3B4970]'
                      }`}
                    >
                      {done && <Check className="w-4 h-4" strokeWidth={2.5} />}
                    </button>
                    <div className="flex-1 min-w-0">
                      <p
                        className={`text-sm font-medium truncate ${
                          done
                            ? 'line-through text-[#7B847E] dark:text-[#6D7799]'
                            : 'text-[#141916] dark:text-[#F4F5FF]'
                        }`}
                      >
                        {block.title}
                      </p>
                      <p className="mt-0.5 text-xs text-[#5A625D] dark:text-[#9EA7C7]">
                        <span className="text-[#4F46E5] dark:text-[#9B6CFF] font-medium">
                          {block.subject}
                        </span>{' '}
                        · <span className="font-mono tabular-nums">{block.startTime}</span> ·{' '}
                        <span className="font-mono tabular-nums">{block.durationMinutes} min</span> ·{' '}
                        <span className="font-mono tabular-nums">+{block.pointsReward} pts</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          applyPreset(block.durationMinutes, breakMinutes);
                          setSubject(block.subject || block.title);
                          setSubTab('timer');
                        }}
                        title="Start timer for this block"
                        className="min-h-[36px] px-2.5 rounded-lg bg-[#EEF2FF] dark:bg-[#241B46] text-xs font-medium text-[#4338CA] dark:text-[#C4A7FF] inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        <Play className="w-3 h-3" /> Start
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsNewBlock(false);
                          setEditingBlock({ ...block, daysOfWeek: [...block.daysOfWeek] });
                        }}
                        aria-label={`Edit ${block.title}`}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#5A625D] dark:text-[#9EA7C7] hover:bg-[#ECEFEC] dark:hover:bg-[#1B2236]"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDelete({ kind: 'block', id: block.id, title: block.title })
                        }
                        aria-label={`Delete ${block.title}`}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#5A625D] dark:text-[#9EA7C7] hover:text-[#DC2626] dark:hover:text-[#F87171]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* READING GOALS TAB */}
      {subTab === 'reading' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
                Custom reading goals
              </h3>
              <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7] mt-0.5">
                Track books, textbooks, or chapters with quick page check-ins.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsNewBook(true);
                setEditingBook({
                  id: makeId('book'),
                  ownerId: userId,
                  title: '',
                  author: '',
                  currentPage: 0,
                  targetPages: 250,
                  dueDate: '',
                  notes: '',
                });
              }}
              className="min-h-[40px] px-4 rounded-lg bg-[#0891B2] dark:bg-[#42D9FF] text-white dark:text-[#090B14] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add reading goal
            </button>
          </div>

          {readingGoals.length === 0 ? (
            <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-10 text-center">
              <p className="text-sm text-[#5A625D] dark:text-[#9EA7C7]">
                No reading goals yet. Add a book or chapter target to start tracking progress.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {readingGoals.map((book) => {
                const pct = Math.min(100, Math.round((book.currentPage / Math.max(1, book.targetPages)) * 100));
                return (
                  <div
                    key={book.id}
                    className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-5 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <BookOpen className="w-5 h-5 mt-0.5 text-[#0891B2] dark:text-[#42D9FF] shrink-0" />
                        <div className="min-w-0">
                          <h4 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF] truncate">
                            {book.title}
                          </h4>
                          <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7]">
                            {book.author || 'Reading goal'}
                            {book.dueDate ? ` · Due ${formatDateShort(book.dueDate)}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setIsNewBook(false);
                            setEditingBook({ ...book });
                          }}
                          aria-label={`Edit ${book.title}`}
                          className="p-1.5 rounded text-[#5A625D] dark:text-[#9EA7C7] hover:bg-[#ECEFEC] dark:hover:bg-[#1B2236]"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({ kind: 'reading', id: book.id, title: book.title })
                          }
                          aria-label={`Delete ${book.title}`}
                          className="p-1.5 rounded text-[#5A625D] dark:text-[#9EA7C7] hover:text-[#DC2626] dark:hover:text-[#F87171]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                        <span className="text-[#5A625D] dark:text-[#9EA7C7]">
                          Page {book.currentPage} / {book.targetPages}
                        </span>
                        <span className="font-semibold text-[#0891B2] dark:text-[#42D9FF]">{pct}%</span>
                      </div>
                      <div className="h-2.5 rounded-full bg-[#ECFEFF] dark:bg-[#0D2230] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#42D9FF] dark:bg-[#42D9FF] transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {[10, 25].map((inc) => (
                        <button
                          key={inc}
                          type="button"
                          onClick={() =>
                            onSaveReadingGoal({
                              ...book,
                              currentPage: Math.min(book.targetPages, book.currentPage + inc),
                            })
                          }
                          className="min-h-[36px] px-3 rounded-lg bg-[#ECFEFF] dark:bg-[#0E2436] border border-[#A5F3FC] dark:border-[#1F5C78] text-xs font-mono font-semibold text-[#0E7490] dark:text-[#8CE7FF]"
                        >
                          +{inc} pages
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* GRADE GOALS TAB */}
      {subTab === 'grades' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
                Custom grade goals
              </h3>
              <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7] mt-0.5">
                Compare your current scores against your target grade for each subject.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsNewGrade(true);
                setEditingGrade({
                  id: makeId('grade'),
                  ownerId: userId,
                  subject: '',
                  currentGrade: 82,
                  targetGrade: 90,
                  examDate: '',
                  notes: '',
                });
              }}
              className="min-h-[40px] px-4 rounded-lg bg-[#D97706] dark:bg-[#FFBD69] text-white dark:text-[#090B14] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add grade goal
            </button>
          </div>

          {gradeGoals.length === 0 ? (
            <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-10 text-center">
              <p className="text-sm text-[#5A625D] dark:text-[#9EA7C7]">
                No grade goals yet. Add a school subject and target score to track your progress.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {gradeGoals.map((g) => {
                const gap = g.targetGrade - g.currentGrade;
                const onTarget = gap <= 0;
                return (
                  <div
                    key={g.id}
                    className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-5 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <GraduationCap className="w-5 h-5 mt-0.5 text-[#D97706] dark:text-[#FFBD69] shrink-0" />
                        <div className="min-w-0">
                          <h4 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF] truncate">
                            {g.subject}
                          </h4>
                          <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7]">
                            {onTarget ? 'Target reached' : `${gap}% to target`}
                            {g.examDate ? ` · Exam ${formatDateShort(g.examDate)}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setIsNewGrade(false);
                            setEditingGrade({ ...g });
                          }}
                          aria-label={`Edit ${g.subject}`}
                          className="p-1.5 rounded text-[#5A625D] dark:text-[#9EA7C7] hover:bg-[#ECEFEC] dark:hover:bg-[#1B2236]"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({ kind: 'grade', id: g.id, title: g.subject })
                          }
                          aria-label={`Delete ${g.subject}`}
                          className="p-1.5 rounded text-[#5A625D] dark:text-[#9EA7C7] hover:text-[#DC2626] dark:hover:text-[#F87171]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                        <span className="text-[#141916] dark:text-[#F4F5FF] font-semibold">
                          Current: {g.currentGrade}%
                        </span>
                        <span className="text-[#D97706] dark:text-[#FFBD69]">
                          Target: {g.targetGrade}%
                        </span>
                      </div>
                      <div className="relative h-2.5 rounded-full bg-black/[0.05] dark:bg-[#1B2236]/75 backdrop-blur-md overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            onTarget
                              ? 'bg-[#9B6CFF] dark:bg-[#9B6CFF]'
                              : gap <= 8
                                ? 'bg-[#FFBD69] dark:bg-[#FFBD69]'
                                : 'bg-[#9B6CFF] dark:bg-[#9B6CFF]'
                          }`}
                          style={{ width: `${Math.min(100, g.currentGrade)}%` }}
                        />
                        <div
                          className="absolute top-0 bottom-0 w-0.5 bg-[#141916] dark:bg-white"
                          style={{ left: `${Math.min(100, g.targetGrade)}%` }}
                          title={`Target: ${g.targetGrade}%`}
                        />
                      </div>
                    </div>

                    {g.notes && (
                      <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7]">{g.notes}</p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MODALS */}
      {editingBlock && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!editingBlock.title.trim()) return;
              setSaving(true);
              try {
                await onSaveStudyBlock(editingBlock);
                setEditingBlock(null);
              } finally {
                setSaving(false);
              }
            }}
            className="w-full max-w-md rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#141916] dark:text-[#F4F5FF]">
                {isNewBlock ? 'Add study block' : 'Edit study block'}
              </h3>
              <button type="button" onClick={() => setEditingBlock(null)} aria-label="Close" className="p-1.5 text-[#5A625D] dark:text-[#9EA7C7]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              required
              maxLength={LIMITS.titleMax}
              value={editingBlock.title}
              onChange={(e) => setEditingBlock({ ...editingBlock, title: e.target.value })}
              placeholder="Practice algebra problems"
              className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                maxLength={60}
                value={editingBlock.subject}
                onChange={(e) => setEditingBlock({ ...editingBlock, subject: e.target.value })}
                placeholder="Subject (e.g., Math)"
                className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
              />
              <input
                type="time"
                value={editingBlock.startTime}
                onChange={(e) => setEditingBlock({ ...editingBlock, startTime: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#5A625D] dark:text-[#9EA7C7] mb-1">Duration (min)</label>
                <input
                  type="number"
                  min={5}
                  max={360}
                  value={editingBlock.durationMinutes}
                  onChange={(e) => setEditingBlock({ ...editingBlock, durationMinutes: Number(e.target.value) || 25 })}
                  className="w-full min-h-[40px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#5A625D] dark:text-[#9EA7C7] mb-1">Reward pts</label>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={editingBlock.pointsReward}
                  onChange={(e) => setEditingBlock({ ...editingBlock, pointsReward: Number(e.target.value) || 0 })}
                  className="w-full min-h-[40px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>
            </div>
            <div className="grid grid-cols-7 gap-1">
              {DAY_LABELS.map((label, idx) => {
                const selected = editingBlock.daysOfWeek.includes(idx);
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => {
                      const next = selected
                        ? editingBlock.daysOfWeek.filter((d) => d !== idx)
                        : [...editingBlock.daysOfWeek, idx].sort();
                      setEditingBlock({ ...editingBlock, daysOfWeek: next });
                    }}
                    className={`min-h-[36px] rounded-lg text-[11px] font-medium border ${
                      selected
                        ? 'bg-[#4F46E5] dark:bg-[#9B6CFF] border-[#4F46E5] text-white'
                        : 'border-[#D7DDD8] dark:border-[#2F3B5C] text-[#5A625D] dark:text-[#9EA7C7]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#E4E7E4] dark:border-[#242D47]">
              <button type="button" onClick={() => setEditingBlock(null)} className="min-h-[40px] px-4 rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]">Cancel</button>
              <button type="submit" disabled={saving} className="min-h-[40px] px-4 rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14] text-sm font-semibold">{saving ? 'Saving...' : 'Save'}</button>
            </div>
          </form>
        </div>
      )}

      {editingBook && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!editingBook.title.trim()) return;
              setSaving(true);
              try {
                await onSaveReadingGoal(editingBook);
                setEditingBook(null);
              } finally {
                setSaving(false);
              }
            }}
            className="w-full max-w-md rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#141916] dark:text-[#F4F5FF]">
                {isNewBook ? 'Add reading goal' : 'Edit reading goal'}
              </h3>
              <button type="button" onClick={() => setEditingBook(null)} aria-label="Close" className="p-1.5 text-[#5A625D] dark:text-[#9EA7C7]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              required
              maxLength={LIMITS.titleMax}
              value={editingBook.title}
              onChange={(e) => setEditingBook({ ...editingBook, title: e.target.value })}
              placeholder="Book or chapter title"
              className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
            />
            <input
              type="text"
              maxLength={80}
              value={editingBook.author}
              onChange={(e) => setEditingBook({ ...editingBook, author: e.target.value })}
              placeholder="Author or course (optional)"
              className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
            />
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-[#5A625D] dark:text-[#9EA7C7] mb-1">Current pg</label>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  value={editingBook.currentPage}
                  onChange={(e) => setEditingBook({ ...editingBook, currentPage: Number(e.target.value) || 0 })}
                  className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#5A625D] dark:text-[#9EA7C7] mb-1">Total pgs</label>
                <input
                  type="number"
                  min={1}
                  max={10000}
                  value={editingBook.targetPages}
                  onChange={(e) => setEditingBook({ ...editingBook, targetPages: Number(e.target.value) || 1 })}
                  className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#5A625D] dark:text-[#9EA7C7] mb-1">Due date</label>
                <input
                  type="date"
                  value={editingBook.dueDate}
                  onChange={(e) => setEditingBook({ ...editingBook, dueDate: e.target.value })}
                  className="w-full min-h-[40px] px-2 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-xs font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#E4E7E4] dark:border-[#242D47]">
              <button type="button" onClick={() => setEditingBook(null)} className="min-h-[40px] px-4 rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]">Cancel</button>
              <button type="submit" disabled={saving} className="min-h-[40px] px-4 rounded-lg bg-[#0891B2] dark:bg-[#42D9FF] text-white dark:text-[#090B14] text-sm font-semibold">{saving ? 'Saving...' : 'Save'}</button>
            </div>
          </form>
        </div>
      )}

      {editingGrade && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!editingGrade.subject.trim()) return;
              setSaving(true);
              try {
                await onSaveGradeGoal(editingGrade);
                setEditingGrade(null);
              } finally {
                setSaving(false);
              }
            }}
            className="w-full max-w-md rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#141916] dark:text-[#F4F5FF]">
                {isNewGrade ? 'Add grade goal' : 'Edit grade goal'}
              </h3>
              <button type="button" onClick={() => setEditingGrade(null)} aria-label="Close" className="p-1.5 text-[#5A625D] dark:text-[#9EA7C7]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              required
              maxLength={80}
              value={editingGrade.subject}
              onChange={(e) => setEditingGrade({ ...editingGrade, subject: e.target.value })}
              placeholder="Subject (e.g., Biology, English)"
              className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
            />
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-[#5A625D] dark:text-[#9EA7C7] mb-1">Current %</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={editingGrade.currentGrade}
                  onChange={(e) => setEditingGrade({ ...editingGrade, currentGrade: Number(e.target.value) || 0 })}
                  className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#5A625D] dark:text-[#9EA7C7] mb-1">Target %</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={editingGrade.targetGrade}
                  onChange={(e) => setEditingGrade({ ...editingGrade, targetGrade: Number(e.target.value) || 0 })}
                  className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#5A625D] dark:text-[#9EA7C7] mb-1">Exam date</label>
                <input
                  type="date"
                  value={editingGrade.examDate}
                  onChange={(e) => setEditingGrade({ ...editingGrade, examDate: e.target.value })}
                  className="w-full min-h-[40px] px-2 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-xs font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>
            </div>
            <input
              type="text"
              maxLength={LIMITS.descMax}
              value={editingGrade.notes}
              onChange={(e) => setEditingGrade({ ...editingGrade, notes: e.target.value })}
              placeholder="Focus areas or notes (optional)"
              className="w-full min-h-[40px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
            />
            <div className="flex justify-end gap-2 pt-2 border-t border-[#E4E7E4] dark:border-[#242D47]">
              <button type="button" onClick={() => setEditingGrade(null)} className="min-h-[40px] px-4 rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]">Cancel</button>
              <button type="submit" disabled={saving} className="min-h-[40px] px-4 rounded-lg bg-[#D97706] dark:bg-[#FFBD69] text-white dark:text-[#090B14] text-sm font-semibold">{saving ? 'Saving...' : 'Save'}</button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title={
          confirmDelete?.kind === 'reading'
            ? 'Delete reading goal?'
            : confirmDelete?.kind === 'grade'
              ? 'Delete grade goal?'
              : 'Delete study block?'
        }
        description={confirmDelete ? `Remove "${confirmDelete.title}"?` : ''}
        confirmLabel="Remove"
        destructive
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (!confirmDelete) return;
          const target = confirmDelete;
          setConfirmDelete(null);
          if (target.kind === 'block') await onDeleteStudyBlock(target.id);
          else if (target.kind === 'reading') await onDeleteReadingGoal(target.id);
          else await onDeleteGradeGoal(target.id);
        }}
      />
    </div>
  );
};
