import {
  MODEL_ID,
  formatGeminiError,
  getGeminiClient,
  parseBody,
  parseJsonSafe,
  type VercelLikeReq,
  type VercelLikeRes,
} from '../_shared.ts';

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

export default async function handler(req: VercelLikeReq, res: VercelLikeRes) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  try {
    const body = parseBody(req);
    const mode = body.mode;
    const inputs = body.inputs && typeof body.inputs === 'object' ? body.inputs : {};
    const context = typeof body.context === 'string' ? body.context.slice(0, 2500) : '';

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
    res.status(200).json({ mode, data });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
}
