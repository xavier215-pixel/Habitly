import {
  MODEL_ID,
  formatGeminiError,
  getGeminiClient,
  parseBody,
  parseJsonSafe,
  type VercelLikeReq,
  type VercelLikeRes,
} from '../_shared.ts';

const FLASHCARDS_SCHEMA = {
  type: 'object',
  properties: {
    deckTitle: { type: 'string' },
    cards: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          front: { type: 'string' },
          back: { type: 'string' },
          hint: { type: 'string' },
        },
        required: ['front', 'back', 'hint'],
      },
    },
  },
  required: ['deckTitle', 'cards'],
};

const QUIZ_SCHEMA = {
  type: 'object',
  properties: {
    quizTitle: { type: 'string' },
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          question: { type: 'string' },
          options: { type: 'array', items: { type: 'string' } },
          correctIndex: { type: 'integer', description: '0 to 3' },
          explanation: { type: 'string' },
        },
        required: ['question', 'options', 'correctIndex', 'explanation'],
      },
    },
  },
  required: ['quizTitle', 'questions'],
};

const STUDY_PLAN_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    keyFocusAreas: { type: 'array', items: { type: 'string' } },
    blocks: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          subject: { type: 'string' },
          startTime: { type: 'string', description: 'HH:mm 24-hour format' },
          durationMinutes: { type: 'integer' },
          daysOfWeek: { type: 'array', items: { type: 'integer' } },
          notes: { type: 'string' },
        },
        required: ['title', 'subject', 'startTime', 'durationMinutes', 'daysOfWeek', 'notes'],
      },
    },
  },
  required: ['summary', 'keyFocusAreas', 'blocks'],
};

export default async function handler(req: VercelLikeReq, res: VercelLikeRes) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  try {
    const body = parseBody(req);
    const action = body.action;
    const subject = typeof body.subject === 'string' ? body.subject.trim().slice(0, 80) : '';
    const level =
      typeof body.level === 'string' ? body.level.trim().slice(0, 60) : 'high school / university';
    const topic = typeof body.topic === 'string' ? body.topic.trim().slice(0, 3000) : '';
    const context = typeof body.context === 'string' ? body.context.slice(0, 2500) : '';

    if (
      action !== 'chat' &&
      action !== 'flashcards' &&
      action !== 'quiz' &&
      action !== 'study_plan'
    ) {
      res.status(400).json({ error: 'Invalid tutor action.' });
      return;
    }

    const ai = getGeminiClient();

    if (action === 'chat') {
      const style =
        typeof body.teachingStyle === 'string'
          ? body.teachingStyle.trim().slice(0, 60)
          : 'step-by-step';
      const rawMessages = Array.isArray(body.messages) ? body.messages.slice(-14) : [];
      const validMessages = rawMessages
        .filter(
          (m): m is { role?: string; text: string } =>
            Boolean(m) &&
            typeof m === 'object' &&
            typeof (m as { text?: unknown }).text === 'string' &&
            (m as { text: string }).text.trim().length > 0
        )
        .map((m) => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          text: m.text.trim().slice(0, 2000),
        }));

      if (validMessages.length === 0) {
        res.status(400).json({ error: 'Please ask a question or paste a problem.' });
        return;
      }

      const systemInstruction = [
        `You are Habitly AI Tutor, an encouraging, crystal-clear personal tutor helping a ${level} student.`,
        subject ? `Current subject focus: ${subject}.` : '',
        `Preferred teaching style: ${style}.`,
        style === 'quiz me'
          ? 'Ask ONE focused practice question at a time, wait for the student answer, then give kind feedback and the next question.'
          : style === 'simple analogies'
            ? 'Explain concepts using everyday, intuitive analogies first, then show the formal rule briefly.'
            : style === 'exam coach'
              ? 'Highlight high-yield exam concepts, common mistakes to avoid, and memory tricks.'
              : 'Walk through explanations clearly step by step and check understanding at the end with one short follow-up prompt.',
        context ? `Student study goals & routine:\n${context}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const transcript = validMessages
        .map((m) => `${m.role === 'assistant' ? 'Tutor' : 'Student'}: ${m.text}`)
        .join('\n\n');

      const interaction = await ai.interactions.create({
        model: MODEL_ID,
        input: transcript,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({ error: 'The tutor returned an empty reply. Please try again.' });
        return;
      }
      res.status(200).json({ action, reply });
      return;
    }

    if (!topic) {
      res.status(400).json({ error: 'Please enter a topic or paste your study notes.' });
      return;
    }

    const safeCount = Math.max(3, Math.min(12, Math.round(Number(body.count) || 6)));
    let systemInstruction = '';
    let prompt = '';
    let schema: Record<string, unknown> = FLASHCARDS_SCHEMA;

    if (action === 'flashcards') {
      systemInstruction =
        'You create accurate, concise, high-yield study flashcards with clear fronts (question/term), complete yet punchy backs (answer/definition), and helpful short hints. Return strictly valid JSON matching the schema.';
      prompt = `Create ${safeCount} flashcards for a ${level} student studying ${subject || 'this topic'}.\n\nTopic or notes:\n${topic}`;
      schema = FLASHCARDS_SCHEMA;
    } else if (action === 'quiz') {
      const difficulty = typeof body.difficulty === 'string' ? body.difficulty.slice(0, 30) : 'medium';
      systemInstruction =
        'You create clear, fair multiple-choice practice quizzes with exactly 4 distinct options per question, a valid 0-3 correctIndex, and a concise explanation for the right answer. Return strictly valid JSON matching the schema.';
      prompt = `Create a ${safeCount}-question ${difficulty} practice quiz for a ${level} student studying ${subject || 'this topic'}.\n\nTopic or notes:\n${topic}`;
      schema = QUIZ_SCHEMA;
    } else {
      const examDate = typeof body.examDate === 'string' ? body.examDate.slice(0, 20) : '';
      const weakAreas = typeof body.weakAreas === 'string' ? body.weakAreas.slice(0, 400) : '';
      systemInstruction =
        'You design realistic, sustainable exam study plans composed of 3 to 5 focused study blocks (25-60 minutes each) with smart startTimes (HH:mm), daysOfWeek integers (0=Sun..6=Sat), and actionable session notes. Return strictly valid JSON matching the schema.';
      prompt = [
        `Subject: ${subject || topic.slice(0, 80)}`,
        `Student level: ${level}`,
        examDate ? `Exam date: ${examDate}` : '',
        weakAreas ? `Weak areas to prioritize: ${weakAreas}` : '',
        `Topics/notes:\n${topic}`,
        context ? `Current Habitly study goals:\n${context}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');
      schema = STUDY_PLAN_SCHEMA;
    }

    const interaction = await ai.interactions.create({
      model: MODEL_ID,
      input: prompt,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema,
      },
    });

    const data = parseJsonSafe(interaction.output_text);
    res.status(200).json({ action, data });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
}
