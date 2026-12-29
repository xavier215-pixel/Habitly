import React, { useEffect, useRef, useState } from 'react';
import {
  Brain,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  HelpCircle,
  Layers,
  Loader2,
  MessageSquare,
  RotateCw,
  Send,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { DAY_LABELS, GradeGoal, ReadingGoal, StudyBlock } from '../types';
import { makeId } from '../lib/dataService';

type TutorMode = 'chat' | 'flashcards' | 'quiz' | 'study_plan';

interface TutorMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface FlashcardDeck {
  deckTitle: string;
  cards: { front: string; back: string; hint: string }[];
}

interface PracticeQuiz {
  quizTitle: string;
  questions: {
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }[];
}

interface ExamStudyPlan {
  summary: string;
  keyFocusAreas: string[];
  blocks: {
    title: string;
    subject: string;
    startTime: string;
    durationMinutes: number;
    daysOfWeek: number[];
    notes: string;
  }[];
}

interface StudyTutorPanelProps {
  userId: string;
  readingGoals: ReadingGoal[];
  gradeGoals: GradeGoal[];
  studyBlocks: StudyBlock[];
  onSaveStudyBlock: (block: StudyBlock) => Promise<void>;
  onNotify: (title: string, body: string) => void;
}

const TUTOR_CHAT_KEY = 'habitly_ai_tutor_chat_v1';
const TUTOR_DECK_KEY = 'habitly_ai_tutor_deck_v1';

const GLASS_CARD =
  'rounded-2xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)]';

const INPUT_CLS =
  'w-full min-h-[42px] px-3 rounded-xl bg-[#F4F6FB] dark:bg-[#090B14]/80 border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF] focus:outline-none focus:ring-2 focus:ring-[#9B6CFF]';

const QUICK_TUTOR_PROMPTS = [
  'Explain this concept step by step with an example',
  'Quiz me on my weakest grade goal right now',
  'Give me a memory trick to remember key formulas',
  'Check if I understand this correctly',
];

export const StudyTutorPanel: React.FC<StudyTutorPanelProps> = ({
  userId,
  readingGoals,
  gradeGoals,
  studyBlocks,
  onSaveStudyBlock,
  onNotify,
}) => {
  const [mode, setMode] = useState<TutorMode>('chat');
  const [subject, setSubject] = useState(() => gradeGoals[0]?.subject || '');
  const [level, setLevel] = useState('High school');
  const [teachingStyle, setTeachingStyle] = useState('step-by-step');
  const [error, setError] = useState<string | null>(null);

  // Tutor Chat state
  const [messages, setMessages] = useState<TutorMessage[]>(() => {
    try {
      const saved = localStorage.getItem(TUTOR_CHAT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [
      {
        id: 'tutor-welcome',
        role: 'assistant',
        text: 'Welcome to AI Tutor! Pick a subject and teaching style, paste a tough question or notes, or switch tabs to generate flip flashcards, practice quizzes, or a custom exam study plan.',
      },
    ];
  });
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Flashcards state
  const [deckTopic, setDeckTopic] = useState('');
  const [deckCount, setDeckCount] = useState(6);
  const [deckLoading, setDeckLoading] = useState(false);
  const [deck, setDeck] = useState<FlashcardDeck | null>(() => {
    try {
      const saved = localStorage.getItem(TUTOR_DECK_KEY);
      if (saved) return JSON.parse(saved) as FlashcardDeck;
    } catch {
      // ignore
    }
    return null;
  });
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);

  // Quiz state
  const [quizTopic, setQuizTopic] = useState('');
  const [quizCount, setQuizCount] = useState(5);
  const [quizDifficulty, setQuizDifficulty] = useState('medium');
  const [quizLoading, setQuizLoading] = useState(false);
  const [quiz, setQuiz] = useState<PracticeQuiz | null>(null);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});

  // Exam Plan AI state
  const [planTopic, setPlanTopic] = useState('');
  const [examDate, setExamDate] = useState('');
  const [weakAreas, setWeakAreas] = useState('');
  const [planLoading, setPlanLoading] = useState(false);
  const [studyPlan, setStudyPlan] = useState<ExamStudyPlan | null>(null);
  const [planImported, setPlanImported] = useState(false);

  const studyContext = [
    gradeGoals.length > 0
      ? `Grade goals: ${gradeGoals.map((g) => `${g.subject} (${g.currentGrade}% -> ${g.targetGrade}%${g.examDate ? `, exam ${g.examDate}` : ''})`).join('; ')}`
      : '',
    readingGoals.length > 0
      ? `Reading goals: ${readingGoals.map((r) => `${r.title} (${r.currentPage}/${r.targetPages} pgs)`).join('; ')}`
      : '',
    studyBlocks.length > 0
      ? `Study blocks: ${studyBlocks.map((b) => `${b.title} (${b.subject}, ${b.startTime}, ${b.durationMinutes}m)`).join('; ')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  useEffect(() => {
    try {
      localStorage.setItem(TUTOR_CHAT_KEY, JSON.stringify(messages.slice(-30)));
    } catch {
      // ignore
    }
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    try {
      if (deck) localStorage.setItem(TUTOR_DECK_KEY, JSON.stringify(deck));
    } catch {
      // ignore
    }
  }, [deck]);

  const sendTutorMessage = async (override?: string) => {
    const text = (override ?? chatInput).trim();
    if (!text || chatLoading) return;
    setError(null);
    const nextHistory = [...messages, { id: makeId('tmsg'), role: 'user' as const, text }];
    setMessages(nextHistory);
    setChatInput('');
    setChatLoading(true);
    try {
      const res = await fetch('/api/assistant/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'chat',
          subject,
          level,
          teachingStyle,
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
          context: studyContext,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Could not reach AI Tutor.');
      setMessages((prev) => [
        ...prev,
        { id: makeId('tmsg'), role: 'assistant', text: String(json.reply || '') },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setChatLoading(false);
    }
  };

  const handleGenerateFlashcards = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deckTopic.trim()) return;
    setError(null);
    setDeckLoading(true);
    try {
      const res = await fetch('/api/assistant/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'flashcards',
          subject,
          level,
          topic: deckTopic,
          count: deckCount,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Could not create flashcards.');
      setDeck(json.data as FlashcardDeck);
      setCardIndex(0);
      setFlipped(false);
      setShowHint(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setDeckLoading(false);
    }
  };

  const handleGenerateQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quizTopic.trim()) return;
    setError(null);
    setQuizLoading(true);
    setSelectedAnswers({});
    try {
      const res = await fetch('/api/assistant/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'quiz',
          subject,
          level,
          topic: quizTopic,
          count: quizCount,
          difficulty: quizDifficulty,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Could not create quiz.');
      setQuiz(json.data as PracticeQuiz);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setQuizLoading(false);
    }
  };

  const handleGenerateStudyPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planTopic.trim() && !subject.trim()) return;
    setError(null);
    setPlanImported(false);
    setPlanLoading(true);
    try {
      const res = await fetch('/api/assistant/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'study_plan',
          subject,
          level,
          topic: planTopic || subject,
          examDate,
          weakAreas,
          context: studyContext,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Could not build study plan.');
      setStudyPlan(json.data as ExamStudyPlan);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setPlanLoading(false);
    }
  };

  const handleAddBlocksToRoutine = async () => {
    if (!studyPlan) return;
    for (const b of studyPlan.blocks) {
      const validDays =
        Array.isArray(b.daysOfWeek) && b.daysOfWeek.length > 0
          ? [...new Set(b.daysOfWeek.map((d) => Math.max(0, Math.min(6, Math.round(d)))))]
          : [1, 2, 3, 4, 5];
      await onSaveStudyBlock({
        id: makeId('study'),
        ownerId: userId,
        title: b.title,
        subject: b.subject || subject || 'Study',
        startTime: /^\d{2}:\d{2}$/.test(b.startTime || '') ? b.startTime : '16:00',
        durationMinutes: Math.max(15, Math.min(180, Math.round(b.durationMinutes || 45))),
        daysOfWeek: validDays,
        completedDates: [],
        pointsReward: 20,
        notes: b.notes || '',
      });
    }
    setPlanImported(true);
    onNotify(
      'Study blocks added',
      `Saved ${studyPlan.blocks.length} AI study blocks to your Daily routine.`
    );
  };

  const activeCard = deck?.cards[cardIndex];
  const answeredCount = Object.keys(selectedAnswers).length;
  const quizCorrectCount = quiz
    ? quiz.questions.reduce(
        (acc, q, idx) => acc + (selectedAnswers[idx] === q.correctIndex ? 1 : 0),
        0
      )
    : 0;

  return (
    <div className="space-y-5">
      {/* Shared Subject & Mode Bar */}
      <div className={`${GLASS_CARD} p-4 sm:p-5 space-y-4`}>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
            <div>
              <label className="block text-[11px] font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                Subject
              </label>
              <input
                list="tutor-subject-list"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g., Algebra, Biology, History"
                className={INPUT_CLS}
              />
              <datalist id="tutor-subject-list">
                {gradeGoals.map((g) => (
                  <option key={g.id} value={g.subject} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                Level
              </label>
              <select value={level} onChange={(e) => setLevel(e.target.value)} className={INPUT_CLS}>
                <option>Middle school</option>
                <option>High school</option>
                <option>AP / Honors</option>
                <option>University</option>
                <option>Self-learner</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                Teaching style
              </label>
              <select
                value={teachingStyle}
                onChange={(e) => setTeachingStyle(e.target.value)}
                className={INPUT_CLS}
              >
                <option value="step-by-step">Step-by-step</option>
                <option value="simple analogies">Simple analogies</option>
                <option value="quiz me">Quiz me (Socratic)</option>
                <option value="exam coach">Exam coach</option>
              </select>
            </div>
          </div>
        </div>

        <div className="inline-flex flex-wrap gap-1.5 p-1 rounded-xl bg-black/[0.05] dark:bg-[#1B2236]/80">
          {[
            { id: 'chat' as const, label: 'Tutor chat', icon: MessageSquare },
            { id: 'flashcards' as const, label: 'Flashcards', icon: Layers },
            { id: 'quiz' as const, label: 'Practice quiz', icon: Brain },
            { id: 'study_plan' as const, label: 'Exam plan AI', icon: GraduationCap },
          ].map((t) => {
            const Icon = t.icon;
            const active = mode === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setMode(t.id);
                  setError(null);
                }}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                  active
                    ? 'bg-[#9B6CFF] text-[#090B14] font-semibold shadow-[0_4px_14px_rgba(155,108,255,0.35)]'
                    : 'text-[#5A625D] dark:text-[#9EA7C7] hover:text-[#141916] dark:hover:text-[#F4F5FF]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-[#FEF2F2] dark:bg-[#2A1515]/85 border border-[#FCA5A5] dark:border-[#F87171]/50 px-4 py-3 text-sm text-[#991B1B] dark:text-[#FCA5A5]"
        >
          {error}
        </div>
      )}

      {/* TUTOR CHAT */}
      {mode === 'chat' && (
        <div className={`${GLASS_CARD} p-5 flex flex-col gap-4`}>
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7]">
              Paste homework questions, essays, formulas, or reading passages to learn interactively.
            </p>
            <button
              type="button"
              onClick={() =>
                setMessages([
                  {
                    id: 'tutor-welcome',
                    role: 'assistant',
                    text: 'Ready for a fresh topic! What would you like to understand today?',
                  },
                ])
              }
              className="text-xs text-[#5A625D] dark:text-[#9EA7C7] hover:text-[#F87171] inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {QUICK_TUTOR_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={chatLoading}
                onClick={() => void sendTutorMessage(q)}
                className="text-xs px-3 py-1.5 rounded-xl bg-[#42D9FF]/12 dark:bg-[#42D9FF]/15 border border-[#42D9FF]/30 text-[#0E7490] dark:text-[#8CE7FF] hover:bg-[#42D9FF]/25 transition-colors"
              >
                {q}
              </button>
            ))}
          </div>

          <div className="min-h-[260px] max-h-[440px] overflow-y-auto space-y-3 pr-1">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-[#9B6CFF] text-[#090B14] font-medium'
                      : 'bg-white/60 dark:bg-[#1B2236]/80 border border-black/[0.06] dark:border-white/[0.09] text-[#141916] dark:text-[#F4F5FF]'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
            {chatLoading && (
              <div className="flex justify-start">
                <div className="rounded-2xl px-4 py-3 bg-white/60 dark:bg-[#1B2236]/80 border border-white/[0.09] text-sm text-[#9EA7C7] inline-flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#42D9FF]" />
                  Preparing explanation...
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendTutorMessage();
            }}
            className="flex gap-2 pt-2 border-t border-black/[0.06] dark:border-white/[0.08]"
          >
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Ask a question, paste notes, or type your answer..."
              className={INPUT_CLS}
            />
            <button
              type="submit"
              disabled={chatLoading || !chatInput.trim()}
              className="min-h-[42px] px-4 rounded-xl bg-[#9B6CFF] text-[#090B14] text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 shrink-0"
            >
              <Send className="w-4 h-4" />
              Ask
            </button>
          </form>
        </div>
      )}

      {/* FLASHCARDS */}
      {mode === 'flashcards' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleGenerateFlashcards} className={`lg:col-span-5 ${GLASS_CARD} p-5 space-y-4 h-fit`}>
            <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
              Generate flashcard deck
            </h3>
            <div>
              <label className="block text-xs text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                Topic or paste your class notes
              </label>
              <textarea
                rows={5}
                required
                value={deckTopic}
                onChange={(e) => setDeckTopic(e.target.value)}
                placeholder="e.g., Photosynthesis light-dependent reactions, Calvin cycle, ATP, NADPH..."
                className={`${INPUT_CLS} py-2.5 resize-y`}
              />
            </div>
            <div>
              <label className="block text-xs text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                Number of cards ({deckCount})
              </label>
              <input
                type="range"
                min={3}
                max={12}
                value={deckCount}
                onChange={(e) => setDeckCount(Number(e.target.value))}
                className="w-full accent-[#42D9FF]"
              />
            </div>
            <button
              type="submit"
              disabled={deckLoading}
              className="w-full min-h-[44px] rounded-xl bg-[#42D9FF] text-[#090B14] text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {deckLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {deckLoading ? 'Creating deck...' : 'Create flashcards'}
            </button>
          </form>

          <div className="lg:col-span-7">
            {!deck || !activeCard ? (
              <div className={`${GLASS_CARD} p-8 text-center text-sm text-[#5A625D] dark:text-[#9EA7C7]`}>
                Generate a deck to practice with interactive flip cards and hints. Your latest deck
                stays saved locally!
              </div>
            ) : (
              <div className={`${GLASS_CARD} p-6 space-y-5`}>
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF] truncate">
                    {deck.deckTitle}
                  </h3>
                  <span className="font-mono text-xs tabular-nums text-[#42D9FF] shrink-0">
                    Card {cardIndex + 1} / {deck.cards.length}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setFlipped((f) => !f)}
                  className={`w-full min-h-[210px] rounded-2xl p-6 text-center flex flex-col items-center justify-center gap-3 transition-all border ${
                    flipped
                      ? 'bg-[#46D6A0]/15 border-[#46D6A0]/40 text-[#141916] dark:text-[#F4F5FF]'
                      : 'bg-[#9B6CFF]/12 border-[#9B6CFF]/35 text-[#141916] dark:text-[#F4F5FF]'
                  }`}
                >
                  <span className="text-[11px] uppercase tracking-widest font-semibold text-[#5A625D] dark:text-[#9EA7C7]">
                    {flipped ? 'Answer' : 'Prompt'}
                  </span>
                  <p className="font-display text-lg sm:text-xl font-semibold leading-snug max-w-md">
                    {flipped ? activeCard.back : activeCard.front}
                  </p>
                  <span className="text-xs text-[#5A625D] dark:text-[#9EA7C7] inline-flex items-center gap-1 mt-1">
                    <RotateCw className="w-3.5 h-3.5" />
                    Tap to flip
                  </span>
                </button>

                {showHint && !flipped && (
                  <p className="rounded-xl bg-[#FFBD69]/15 border border-[#FFBD69]/30 px-3.5 py-2 text-xs text-[#92400E] dark:text-[#FFD599]">
                    Hint: {activeCard.hint}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowHint((h) => !h)}
                    disabled={flipped}
                    className="min-h-[38px] px-3 rounded-xl border border-[#D7DDD8] dark:border-[#2F3B5C] text-xs font-medium text-[#141916] dark:text-[#F4F5FF] inline-flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <HelpCircle className="w-3.5 h-3.5 text-[#FFBD69]" />
                    {showHint ? 'Hide hint' : 'Show hint'}
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCardIndex((i) => (i - 1 + deck.cards.length) % deck.cards.length);
                        setFlipped(false);
                        setShowHint(false);
                      }}
                      className="min-h-[38px] min-w-[38px] rounded-xl border border-[#D7DDD8] dark:border-[#2F3B5C] flex items-center justify-center text-[#141916] dark:text-[#F4F5FF]"
                      aria-label="Previous card"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCardIndex((i) => (i + 1) % deck.cards.length);
                        setFlipped(false);
                        setShowHint(false);
                      }}
                      className="min-h-[38px] min-w-[38px] rounded-xl bg-[#9B6CFF] text-[#090B14] flex items-center justify-center"
                      aria-label="Next card"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* PRACTICE QUIZ */}
      {mode === 'quiz' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleGenerateQuiz} className={`lg:col-span-5 ${GLASS_CARD} p-5 space-y-4 h-fit`}>
            <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
              Build practice quiz
            </h3>
            <div>
              <label className="block text-xs text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                Topic or notes
              </label>
              <textarea
                rows={4}
                required
                value={quizTopic}
                onChange={(e) => setQuizTopic(e.target.value)}
                placeholder="e.g., Causes of World War I, Quadratic equations, Cell mitosis..."
                className={`${INPUT_CLS} py-2.5 resize-y`}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                  Questions
                </label>
                <select
                  value={quizCount}
                  onChange={(e) => setQuizCount(Number(e.target.value))}
                  className={INPUT_CLS}
                >
                  <option value={3}>3 questions</option>
                  <option value={5}>5 questions</option>
                  <option value={8}>8 questions</option>
                  <option value={10}>10 questions</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                  Difficulty
                </label>
                <select
                  value={quizDifficulty}
                  onChange={(e) => setQuizDifficulty(e.target.value)}
                  className={INPUT_CLS}
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>
            </div>
            <button
              type="submit"
              disabled={quizLoading}
              className="w-full min-h-[44px] rounded-xl bg-[#9B6CFF] text-[#090B14] text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {quizLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Brain className="w-4 h-4" />}
              {quizLoading ? 'Building quiz...' : 'Generate practice quiz'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-4">
            {!quiz ? (
              <div className={`${GLASS_CARD} p-8 text-center text-sm text-[#5A625D] dark:text-[#9EA7C7]`}>
                Create a practice quiz to test yourself with instant feedback and explanations.
              </div>
            ) : (
              <div className={`${GLASS_CARD} p-6 space-y-5`}>
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
                    {quiz.quizTitle}
                  </h3>
                  <span className="font-mono text-xs font-semibold tabular-nums text-[#46D6A0]">
                    Score: {quizCorrectCount}/{answeredCount} ({quiz.questions.length} total)
                  </span>
                </div>

                <div className="space-y-4">
                  {quiz.questions.map((q, qIdx) => {
                    const picked = selectedAnswers[qIdx];
                    const answered = picked !== undefined;
                    return (
                      <div
                        key={qIdx}
                        className="rounded-xl bg-black/[0.03] dark:bg-[#1B2236]/65 border border-black/[0.05] dark:border-white/[0.08] p-4 space-y-3"
                      >
                        <p className="text-sm font-semibold text-[#141916] dark:text-[#F4F5FF]">
                          {qIdx + 1}. {q.question}
                        </p>
                        <div className="grid grid-cols-1 gap-2">
                          {q.options.map((opt, optIdx) => {
                            const isPicked = picked === optIdx;
                            const isCorrect = optIdx === q.correctIndex;
                            let cls =
                              'border-black/[0.08] dark:border-white/[0.10] bg-white/50 dark:bg-[#121727]/70 text-[#141916] dark:text-[#F4F5FF] hover:border-[#9B6CFF]/60';
                            if (answered && isCorrect) {
                              cls =
                                'border-[#46D6A0] bg-[#46D6A0]/18 text-[#065F46] dark:text-[#84E8C1] font-medium';
                            } else if (answered && isPicked && !isCorrect) {
                              cls =
                                'border-[#F87171] bg-[#F87171]/18 text-[#991B1B] dark:text-[#FCA5A5]';
                            }
                            return (
                              <button
                                key={optIdx}
                                type="button"
                                disabled={answered}
                                onClick={() =>
                                  setSelectedAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))
                                }
                                className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-left text-xs sm:text-sm flex items-center justify-between gap-2 transition-colors ${cls}`}
                              >
                                <span>{opt}</span>
                                {answered && isCorrect && (
                                  <CheckCircle2 className="w-4 h-4 shrink-0 text-[#46D6A0]" />
                                )}
                                {answered && isPicked && !isCorrect && (
                                  <XCircle className="w-4 h-4 shrink-0 text-[#F87171]" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                        {answered && (
                          <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7] leading-relaxed">
                            {q.explanation}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* EXAM PLAN AI */}
      {mode === 'study_plan' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleGenerateStudyPlan} className={`lg:col-span-5 ${GLASS_CARD} p-5 space-y-4 h-fit`}>
            <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
              Build exam study plan
            </h3>
            <div>
              <label className="block text-xs text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                Exam or syllabus topics
              </label>
              <textarea
                rows={4}
                value={planTopic}
                onChange={(e) => setPlanTopic(e.target.value)}
                placeholder="e.g., Chapters 4-7 Calculus: derivatives, chain rule, optimization..."
                className={`${INPUT_CLS} py-2.5 resize-y`}
              />
            </div>
            <div>
              <label className="block text-xs text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                Exam date (optional)
              </label>
              <input
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className={`${INPUT_CLS} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                Weak areas to prioritize (optional)
              </label>
              <input
                value={weakAreas}
                onChange={(e) => setWeakAreas(e.target.value)}
                placeholder="e.g., word problems, essay thesis, proofs"
                className={INPUT_CLS}
              />
            </div>
            <button
              type="submit"
              disabled={planLoading}
              className="w-full min-h-[44px] rounded-xl bg-[#FFBD69] text-[#090B14] text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {planLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <GraduationCap className="w-4 h-4" />}
              {planLoading ? 'Planning...' : 'Generate exam study plan'}
            </button>
          </form>

          <div className="lg:col-span-7">
            {!studyPlan ? (
              <div className={`${GLASS_CARD} p-8 text-center text-sm text-[#5A625D] dark:text-[#9EA7C7]`}>
                Generate a tailored study schedule and add the blocks directly to your Daily study
                routine (also syncs to Apple Calendar &amp; Reminders exports).
              </div>
            ) : (
              <div className={`${GLASS_CARD} p-6 space-y-4`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
                      Recommended study plan
                    </h3>
                    <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7] mt-0.5">
                      {studyPlan.summary}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={planImported}
                    onClick={handleAddBlocksToRoutine}
                    className="min-h-[40px] px-4 rounded-xl bg-[#46D6A0] text-[#090B14] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-70"
                  >
                    <CalendarPlus className="w-4 h-4" />
                    {planImported ? 'Added to routine' : 'Add to Study Routine'}
                  </button>
                </div>

                {studyPlan.keyFocusAreas?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {studyPlan.keyFocusAreas.map((area, i) => (
                      <span
                        key={i}
                        className="text-xs px-2.5 py-1 rounded-lg bg-[#FFBD69]/15 border border-[#FFBD69]/30 text-[#92400E] dark:text-[#FFD599]"
                      >
                        {area}
                      </span>
                    ))}
                  </div>
                )}

                <div className="space-y-2.5">
                  {studyPlan.blocks.map((b, i) => (
                    <div
                      key={`${b.title}-${i}`}
                      className="rounded-xl bg-black/[0.03] dark:bg-[#1B2236]/65 border border-black/[0.05] dark:border-white/[0.08] p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-[#141916] dark:text-[#F4F5FF]">
                          {b.title}
                        </p>
                        <span className="font-mono text-xs tabular-nums text-[#9B6CFF]">
                          {b.startTime} · {b.durationMinutes}m ·{' '}
                          {b.daysOfWeek.map((d) => DAY_LABELS[d]).join(', ')}
                        </span>
                      </div>
                      <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7] mt-1">{b.notes}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
