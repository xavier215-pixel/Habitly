import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MODEL_ID = 'gemini-helium';
const PORT = Number(process.env.PORT) || 3000;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured yet. Please select or add your API key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return { status: 503, message: raw };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message:
        'Your Gemini API key could not access the service. Please check your key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message:
        'Rate limit or quota reached. Wait a moment and try again, or select a paid API key in Settings > Secrets.',
    };
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return {
      status: 502,
      message: 'The selected AI model is temporarily unavailable. Please try again shortly.',
    };
  }
  return { status: 500, message: raw || 'Failed to generate AI response.' };
}

function parseJsonSafe(rawText: string | undefined): unknown {
  if (!rawText) throw new Error('The AI assistant returned an empty response.');
  const trimmed = rawText.trim();
  const unfenced = trimmed
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/, '');
  return JSON.parse(unfenced);
}

const app = express();
app.use(express.json({ limit: '512kb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.post('/api/assistant/chat', async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      messages?: { role: string; text: string }[];
      context?: string;
    };
    const rawMessages = Array.isArray(body?.messages) ? body.messages.slice(-12) : [];
    const context = typeof body?.context === 'string' ? body.context.slice(0, 4000) : '';

    const validMessages = rawMessages
      .filter((m) => m && typeof m.text === 'string' && m.text.trim().length > 0)
      .map((m) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        text: m.text.trim().slice(0, 2000),
      }));

    if (validMessages.length === 0) {
      res.status(400).json({ error: 'Please enter a message.' });
      return;
    }

    const ai = getGeminiClient();
    const systemInstruction = [
      'You are Habitly Coach, a practical, warm, concise personal assistant for daily habits, custom meal plans, nutrition estimates, fitness routines, sleep, hydration, study schedules, and calendar planning.',
      'Give actionable, structured answers using short paragraphs or crisp bullet points (plain text or simple markdown bullets).',
      'When giving calorie, macro, nutrition, or health calculations, note briefly that values are general informational estimates, not medical advice.',
      'Never invent private data that is not provided in the workspace snapshot.',
      context ? `Current user workspace snapshot:\n${context}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const transcript = validMessages
      .map((m) => `${m.role === 'assistant' ? 'Assistant' : 'User'}: ${m.text}`)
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
      res.status(502).json({ error: 'The assistant returned an empty reply. Please try again.' });
      return;
    }

    res.json({ reply });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

const MEAL_PLAN_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    dailyTargets: {
      type: 'object',
      properties: {
        calories: { type: 'number' },
        proteinGrams: { type: 'number' },
        carbsGrams: { type: 'number' },
        fatGrams: { type: 'number' },
      },
      required: ['calories', 'proteinGrams', 'carbsGrams', 'fatGrams'],
    },
    recipes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          slot: { type: 'string', enum: ['breakfast', 'lunch', 'dinner', 'snack'] },
          dayOffset: { type: 'integer', description: '0 = Monday through 6 = Sunday' },
          calories: { type: 'number' },
          proteinGrams: { type: 'number' },
          carbsGrams: { type: 'number' },
          fatGrams: { type: 'number' },
          prepMinutes: { type: 'integer' },
          servings: { type: 'integer' },
          ingredients: { type: 'array', items: { type: 'string' } },
          notes: { type: 'string' },
        },
        required: [
          'title',
          'slot',
          'dayOffset',
          'calories',
          'proteinGrams',
          'carbsGrams',
          'fatGrams',
          'prepMinutes',
          'servings',
          'ingredients',
          'notes',
        ],
      },
    },
    prepTasks: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          scheduledDay: { type: 'integer', description: '0 = Sun through 6 = Sat' },
          scheduledTime: { type: 'string', description: 'HH:mm 24-hour format' },
          durationMinutes: { type: 'integer' },
          notes: { type: 'string' },
        },
        required: ['title', 'scheduledDay', 'scheduledTime', 'durationMinutes', 'notes'],
      },
    },
  },
  required: ['summary', 'dailyTargets', 'recipes', 'prepTasks'],
};

const ROUTINE_PLAN_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    routineTitle: { type: 'string' },
    routineDescription: { type: 'string' },
    timeOfDay: { type: 'string', enum: ['morning', 'afternoon', 'evening', 'anytime'] },
    startTime: { type: 'string', description: 'HH:mm 24-hour format' },
    daysOfWeek: { type: 'array', items: { type: 'integer' } },
    bonusPoints: { type: 'integer' },
    habits: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          description: { type: 'string' },
          category: {
            type: 'string',
            enum: ['health', 'focus', 'mindfulness', 'fitness', 'learning', 'personal'],
          },
          durationMinutes: { type: 'integer' },
          reminderTime: { type: 'string', description: 'HH:mm 24-hour format' },
          pointsReward: { type: 'integer' },
        },
        required: [
          'title',
          'description',
          'category',
          'durationMinutes',
          'reminderTime',
          'pointsReward',
        ],
      },
    },
  },
  required: [
    'summary',
    'routineTitle',
    'routineDescription',
    'timeOfDay',
    'startTime',
    'daysOfWeek',
    'bonusPoints',
    'habits',
  ],
};

const NUTRITION_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    bmrCalories: { type: 'number' },
    tdeeCalories: { type: 'number' },
    targetCalories: { type: 'number' },
    proteinGrams: { type: 'number' },
    carbsGrams: { type: 'number' },
    fatGrams: { type: 'number' },
    fiberGrams: { type: 'number' },
    waterMl: { type: 'integer' },
    sleepHoursTarget: { type: 'number' },
    dailyTips: { type: 'array', items: { type: 'string' } },
    sampleDayBreakdown: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          meal: { type: 'string' },
          calories: { type: 'number' },
          proteinGrams: { type: 'number' },
          idea: { type: 'string' },
        },
        required: ['meal', 'calories', 'proteinGrams', 'idea'],
      },
    },
    disclaimer: { type: 'string' },
  },
  required: [
    'summary',
    'bmrCalories',
    'tdeeCalories',
    'targetCalories',
    'proteinGrams',
    'carbsGrams',
    'fatGrams',
    'fiberGrams',
    'waterMl',
    'sleepHoursTarget',
    'dailyTips',
    'sampleDayBreakdown',
    'disclaimer',
  ],
};

app.post('/api/assistant/plan', async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      mode?: 'meal_plan' | 'routine' | 'nutrition';
      inputs?: Record<string, unknown>;
      context?: string;
    };

    const mode = body?.mode;
    const inputs = body?.inputs && typeof body.inputs === 'object' ? body.inputs : {};
    const context = typeof body?.context === 'string' ? body.context.slice(0, 2500) : '';

    if (mode !== 'meal_plan' && mode !== 'routine' && mode !== 'nutrition') {
      res.status(400).json({ error: 'Invalid planner mode.' });
      return;
    }

    const ai = getGeminiClient();
    let prompt = '';
    let systemInstruction = '';
    let schema: Record<string, unknown> = MEAL_PLAN_SCHEMA;

    if (mode === 'meal_plan') {
      systemInstruction =
        'You are a practical meal-planning and nutrition coach. Create realistic, affordable, easy-to-prep meals with accurate estimated calories and macros (protein, carbs, fat), concise ingredient lists (each item clean for a grocery list), and 2-3 smart batch prep tasks. Return strictly valid JSON matching the schema.';
      prompt = [
        'Build a custom meal plan tailored to these preferences:',
        JSON.stringify(inputs),
        context ? `Workspace context:\n${context}` : '',
        'Include 6 to 10 practical meal entries spread across breakfast, lunch, dinner, and snack with realistic dayOffset values (0=Mon..6=Sun) and prepMinutes.',
      ]
        .filter(Boolean)
        .join('\n\n');
      schema = MEAL_PLAN_SCHEMA;
    } else if (mode === 'routine') {
      systemInstruction =
        'You are a habit and daily routine architect. Build one cohesive, realistic routine with 4 to 7 specific, bite-sized habits scheduled cleanly in sequence with achievable durations and reward points (5-25 pts). Return strictly valid JSON matching the schema.';
      prompt = [
        'Design a custom daily routine for these details:',
        JSON.stringify(inputs),
        context ? `Workspace context:\n${context}` : '',
        'Use daysOfWeek integers 0=Sun..6=Sat.',
      ]
        .filter(Boolean)
        .join('\n\n');
      schema = ROUTINE_PLAN_SCHEMA;
    } else {
      systemInstruction =
        'You are an evidence-based wellness and nutrition calculator. Compute Mifflin-St Jeor BMR, realistic TDEE, target daily calories, protein/carbs/fat grams, fiber grams, daily water goal in mL, and sleep target hours. Include a concise non-medical-advice disclaimer. Return strictly valid JSON matching the schema.';
      prompt = [
        'Calculate personalized daily health & nutrition targets for:',
        JSON.stringify(inputs),
        context ? `Recent Habitly health context:\n${context}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');
      schema = NUTRITION_SCHEMA;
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
    res.json({ mode, data });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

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

app.post('/api/assistant/tutor', async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      action?: 'chat' | 'flashcards' | 'quiz' | 'study_plan';
      subject?: string;
      teachingStyle?: string;
      level?: string;
      topic?: string;
      count?: number;
      difficulty?: string;
      examDate?: string;
      weakAreas?: string;
      messages?: { role: string; text: string }[];
      context?: string;
    };

    const action = body?.action;
    const subject = typeof body?.subject === 'string' ? body.subject.trim().slice(0, 80) : '';
    const level = typeof body?.level === 'string' ? body.level.trim().slice(0, 60) : 'high school / university';
    const topic = typeof body?.topic === 'string' ? body.topic.trim().slice(0, 3000) : '';
    const context = typeof body?.context === 'string' ? body.context.slice(0, 2500) : '';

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
        typeof body?.teachingStyle === 'string'
          ? body.teachingStyle.trim().slice(0, 60)
          : 'step-by-step';
      const rawMessages = Array.isArray(body?.messages) ? body.messages.slice(-14) : [];
      const validMessages = rawMessages
        .filter((m) => m && typeof m.text === 'string' && m.text.trim().length > 0)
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
      res.json({ action, reply });
      return;
    }

    if (!topic) {
      res.status(400).json({ error: 'Please enter a topic or paste your study notes.' });
      return;
    }

    const safeCount = Math.max(3, Math.min(12, Math.round(Number(body?.count) || 6)));
    let systemInstruction = '';
    let prompt = '';
    let schema: Record<string, unknown> = FLASHCARDS_SCHEMA;

    if (action === 'flashcards') {
      systemInstruction =
        'You create accurate, concise, high-yield study flashcards with clear fronts (question/term), complete yet punchy backs (answer/definition), and helpful short hints. Return strictly valid JSON matching the schema.';
      prompt = `Create ${safeCount} flashcards for a ${level} student studying ${subject || 'this topic'}.\n\nTopic or notes:\n${topic}`;
      schema = FLASHCARDS_SCHEMA;
    } else if (action === 'quiz') {
      const difficulty =
        typeof body?.difficulty === 'string' ? body.difficulty.slice(0, 30) : 'medium';
      systemInstruction =
        'You create clear, fair multiple-choice practice quizzes with exactly 4 distinct options per question, a valid 0-3 correctIndex, and a concise explanation for the right answer. Return strictly valid JSON matching the schema.';
      prompt = `Create a ${safeCount}-question ${difficulty} practice quiz for a ${level} student studying ${subject || 'this topic'}.\n\nTopic or notes:\n${topic}`;
      schema = QUIZ_SCHEMA;
    } else {
      const examDate = typeof body?.examDate === 'string' ? body.examDate.slice(0, 20) : '';
      const weakAreas = typeof body?.weakAreas === 'string' ? body.weakAreas.slice(0, 400) : '';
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
    res.json({ action, data });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: !hmrDisabled,
        ws: hmrDisabled ? false : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Habitly server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Habitly server:', err);
  process.exit(1);
});
