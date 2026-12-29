import {
  MODEL_ID,
  formatGeminiError,
  getGeminiClient,
  parseBody,
  type VercelLikeReq,
  type VercelLikeRes,
} from '../_shared.ts';

export default async function handler(req: VercelLikeReq, res: VercelLikeRes) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  try {
    const body = parseBody(req);
    const rawMessages = Array.isArray(body.messages) ? body.messages.slice(-12) : [];
    const context = typeof body.context === 'string' ? body.context.slice(0, 4000) : '';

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
      res.status(400).json({ error: 'Please enter a message.' });
      return;
    }

    const ai = getGeminiClient();
    const systemInstruction = [
      'You are Habitly Coach, a practical, warm, concise personal assistant for daily habits, custom meal plans, nutrition estimates, fitness routines, sleep, hydration, study schedules, and calendar planning.',
      'Give actionable, structured answers using short paragraphs or crisp bullet points.',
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

    res.status(200).json({ reply });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
}
