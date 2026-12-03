import type { IncomingMessage, ServerResponse } from 'http';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

type VercelRequest = IncomingMessage & {
  method?: string;
  body?: any;
};

type VercelResponse = ServerResponse & {
  status?: (code: number) => VercelResponse;
  json?: (data: any) => void;
};

const PRIMARY_GEMINI_MODEL = 'gemini-4-hydrogen';
const FALLBACK_GEMINI_MODEL = 'gemini-3.1-flash-lite';

function sendJson(res: VercelResponse, statusCode: number, payload: Record<string, any>) {
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    return res.status(statusCode).json(payload);
  }
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err: any = new Error(
      'Gemini API key is not configured on the server. Add GEMINI_API_KEY to your deployment environment variables.'
    );
    err.status = 403;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractGeminiErrorDetails(err: any): {
  status: number;
  message: string;
  isTransient: boolean;
} {
  let status =
    typeof err?.status === 'number'
      ? err.status
      : typeof err?.code === 'number'
      ? err.code
      : 500;
  let rawMessage =
    typeof err?.message === 'string' ? err.message : 'Failed to generate AI response.';
  let apiStatus = typeof err?.error?.status === 'string' ? err.error.status : '';

  try {
    const parsed = JSON.parse(rawMessage);
    if (parsed?.error) {
      if (typeof parsed.error.code === 'number') status = parsed.error.code;
      if (typeof parsed.error.message === 'string') rawMessage = parsed.error.message;
      if (typeof parsed.error.status === 'string') apiStatus = parsed.error.status;
    }
  } catch {
    // rawMessage is not JSON
  }

  const lower = rawMessage.toLowerCase();
  if (
    status === 403 ||
    (status === 400 &&
      (lower.includes('api key') ||
        lower.includes('api_key_invalid') ||
        apiStatus === 'PERMISSION_DENIED'))
  ) {
    return {
      status: status === 400 ? 400 : 403,
      message:
        'Your Gemini API key appears invalid or missing. Please verify GEMINI_API_KEY in your environment variables.',
      isTransient: false,
    };
  }

  if (status === 429 || apiStatus === 'RESOURCE_EXHAUSTED') {
    return {
      status: 429,
      message: 'AI rate limit reached. Please wait a moment and try again.',
      isTransient: true,
    };
  }

  if (
    status === 503 ||
    status === 502 ||
    status === 504 ||
    status === 500 ||
    apiStatus === 'UNAVAILABLE' ||
    lower.includes('high demand')
  ) {
    return {
      status: status >= 500 ? status : 503,
      message: 'The AI service is experiencing temporary high demand. Please try again in a moment.',
      isTransient: true,
    };
  }

  return {
    status,
    message: rawMessage,
    isTransient: false,
  };
}

async function readJsonBody(req: VercelRequest): Promise<Record<string, any>> {
  if (req.body && typeof req.body === 'object') {
    return req.body;
  }
  if (typeof req.body === 'string') {
    return JSON.parse(req.body || '{}');
  }

  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.end();
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return sendJson(res, 405, { error: 'Method not allowed. Use POST.' });
  }

  try {
    const body = await readJsonBody(req);
    const { contents, systemInstruction, thinkingLevel, responseMimeType, responseSchema } =
      body || {};

    if (!contents) {
      return sendJson(res, 400, { error: 'Missing required contents parameter.' });
    }

    const ai = getGeminiClient();
    const baseConfig: Record<string, any> = {};

    if (systemInstruction) {
      baseConfig.systemInstruction = systemInstruction;
    }
    if (responseMimeType) {
      baseConfig.responseMimeType = responseMimeType;
    }
    if (responseSchema) {
      baseConfig.responseSchema = responseSchema;
    }

    const validThinkingLevels: Record<string, ThinkingLevel> = {
      LOW: ThinkingLevel.LOW,
      MEDIUM: ThinkingLevel.MEDIUM,
      HIGH: ThinkingLevel.HIGH,
      XHIGH: ThinkingLevel.XHIGH,
    };

    const attempts: Array<{ model: string; delayMs: number; includeThinking: boolean }> = [
      { model: PRIMARY_GEMINI_MODEL, delayMs: 600, includeThinking: true },
      { model: PRIMARY_GEMINI_MODEL, delayMs: 1400, includeThinking: true },
      { model: FALLBACK_GEMINI_MODEL, delayMs: 0, includeThinking: false },
    ];

    let lastDetails = {
      status: 500,
      message: 'Failed to generate AI response.',
      isTransient: false,
    };

    for (const step of attempts) {
      try {
        const stepConfig = { ...baseConfig };
        if (step.includeThinking && thinkingLevel && validThinkingLevels[thinkingLevel]) {
          stepConfig.thinkingConfig = {
            thinkingLevel: validThinkingLevels[thinkingLevel],
          };
        }

        const response = await ai.models.generateContent({
          model: step.model,
          contents,
          ...(Object.keys(stepConfig).length > 0 ? { config: stepConfig } : {}),
        });

        return sendJson(res, 200, {
          text: response.text || '',
          model: step.model,
        });
      } catch (err: any) {
        lastDetails = extractGeminiErrorDetails(err);
        console.warn(
          `Gemini attempt failed (${step.model}, status ${lastDetails.status}): ${err?.message || err}`
        );
        if (!lastDetails.isTransient) {
          break;
        }
        if (step.delayMs > 0) {
          await new Promise((r) => setTimeout(r, step.delayMs));
        }
      }
    }

    return sendJson(res, lastDetails.status, { error: lastDetails.message });
  } catch (error: any) {
    const details = extractGeminiErrorDetails(error);
    console.error('Vercel AI route error:', details.message);
    return sendJson(res, details.status, { error: details.message });
  }
}
