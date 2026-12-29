import { GoogleGenAI } from '@google/genai';

export const MODEL_ID = 'gemini-helium';

export interface VercelLikeReq {
  method?: string;
  body?: unknown;
}

export interface VercelLikeRes {
  status: (code: number) => VercelLikeRes;
  json: (data: unknown) => void;
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured yet. Add GEMINI_API_KEY in Vercel > Settings > Environment Variables and redeploy.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return { status: 503, message: raw };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message:
        'Your Gemini API key could not access the service. Please check GEMINI_API_KEY in your host environment variables.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message:
        'Rate limit or quota reached. Wait a moment and try again, or check your Gemini API quota.',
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

export function parseJsonSafe(rawText: string | undefined): unknown {
  if (!rawText) throw new Error('The AI assistant returned an empty response.');
  const trimmed = rawText.trim();
  const unfenced = trimmed
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/, '');
  return JSON.parse(unfenced);
}

export function parseBody(req: VercelLikeReq): Record<string, unknown> {
  if (!req.body) return {};
  if (typeof req.body === 'string') {
    try {
      const parsed = JSON.parse(req.body);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  return typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
}
