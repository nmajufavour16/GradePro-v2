import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import cookieSession from 'cookie-session';
import axios from 'axios';
import dotenv from 'dotenv';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };

dotenv.config();

const PRIMARY_GEMINI_MODEL = 'gemini-3.1-flash-lite';
const FALLBACK_GEMINI_MODEL = 'gemini-4-hydrogen';

const PRIMARY_TIMEOUT_MS = 14000;
const PRIMARY_HIGH_THINKING_TIMEOUT_MS = 20000;
const FALLBACK_TIMEOUT_MS = 9000;

const modelCooldownUntil: Record<string, number> = {};

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err: any = new Error('Gemini API key is not configured. Please add your key in Settings > Secrets.');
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

function parseRetryDelayMs(err: any, rawMessage: string): number {
  const details = Array.isArray(err?.error?.details) ? err.error.details : [];
  for (const d of details) {
    if (typeof d?.retryDelay === 'string') {
      const secs = parseFloat(d.retryDelay.replace(/s$/i, ''));
      if (Number.isFinite(secs) && secs > 0) {
        return Math.min(secs * 1000, 30 * 60 * 1000);
      }
    }
  }
  try {
    const parsed = JSON.parse(rawMessage);
    const parsedDetails = Array.isArray(parsed?.error?.details) ? parsed.error.details : [];
    for (const d of parsedDetails) {
      if (typeof d?.retryDelay === 'string') {
        const secs = parseFloat(d.retryDelay.replace(/s$/i, ''));
        if (Number.isFinite(secs) && secs > 0) {
          return Math.min(secs * 1000, 30 * 60 * 1000);
        }
      }
    }
  } catch {
    // ignore
  }
  return 60 * 1000;
}

function extractGeminiErrorDetails(err: any): {
  status: number;
  message: string;
  isTransient: boolean;
  shouldFallback: boolean;
  retryAfterMs?: number;
} {
  let status = typeof err?.status === 'number' ? err.status : typeof err?.code === 'number' ? err.code : 500;
  let rawMessage = typeof err?.message === 'string' ? err.message : 'Failed to generate AI response.';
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
    (status === 400 && (lower.includes('api key') || lower.includes('api_key_invalid') || apiStatus === 'PERMISSION_DENIED'))
  ) {
    return {
      status: status === 400 ? 400 : 403,
      message: 'Your Gemini API key appears invalid or missing. Please check your key in Settings > Secrets.',
      isTransient: false,
      shouldFallback: false,
    };
  }

  if (err?.isTimeout || err?.name === 'AbortError' || lower.includes('timed out') || lower.includes('aborted')) {
    return {
      status: 504,
      message: 'The AI service took too long to respond. Please try again.',
      isTransient: true,
      shouldFallback: true,
    };
  }

  if (status === 429 || apiStatus === 'RESOURCE_EXHAUSTED') {
    return {
      status: 429,
      message: 'AI free-tier quota limit reached. Please wait a moment or upgrade your Gemini API plan in Settings > Secrets.',
      isTransient: true,
      shouldFallback: true,
      retryAfterMs: parseRetryDelayMs(err, typeof err?.message === 'string' ? err.message : rawMessage),
    };
  }

  if (status === 404 || apiStatus === 'NOT_FOUND' || (status === 400 && (lower.includes('model') || lower.includes('thinking')))) {
    return {
      status,
      message: rawMessage,
      isTransient: false,
      shouldFallback: true,
    };
  }

  if (status === 503 || status === 502 || status === 504 || status === 500 || apiStatus === 'UNAVAILABLE' || lower.includes('high demand')) {
    return {
      status: status >= 500 ? status : 503,
      message: 'The AI service is experiencing temporary high demand. Please try again in a moment.',
      isTransient: true,
      shouldFallback: true,
    };
  }

  return {
    status,
    message: rawMessage,
    isTransient: false,
    shouldFallback: true,
  };
}

async function generateWithTimeout(
  ai: GoogleGenAI,
  params: { model: string; contents: any; config?: Record<string, any> },
  timeoutMs: number
) {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      const timeoutErr: any = new Error(`AI model ${params.model} timed out after ${timeoutMs}ms`);
      timeoutErr.isTimeout = true;
      timeoutErr.status = 504;
      reject(timeoutErr);
    }, timeoutMs);
  });

  const requestConfig = {
    ...(params.config || {}),
    abortSignal: controller.signal,
  };

  try {
    return await Promise.race([
      ai.models.generateContent({
        model: params.model,
        contents: params.contents,
        config: requestConfig,
      }),
      timeoutPromise,
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.set('trust proxy', 1);

  app.use(express.json({ limit: '15mb' }));
  app.use(cookieSession({
    name: 'session',
    keys: [process.env.SESSION_SECRET || 'default-secret-key'],
    maxAge: 24 * 60 * 60 * 1000, // 24 hours
    secure: true,
    sameSite: 'none',
    httpOnly: true,
  }));

  // OAuth Routes
  app.get('/api/session/url', (req, res) => {
    const rootUrl = 'https://accounts.google.com/o/oauth2/v2/auth';
    const appUrl = process.env.APP_URL;
    
    if (!appUrl) {
      console.error('APP_URL is not configured in environment variables');
      return res.status(500).json({ error: 'APP_URL is not configured' });
    }

    const redirectUri = `${appUrl}/auth/callback`;
    
    if (!process.env.GOOGLE_CLIENT_ID) {
      return res.status(500).json({ error: 'GOOGLE_CLIENT_ID is not configured' });
    }

    const options = {
      redirect_uri: redirectUri,
      client_id: process.env.GOOGLE_CLIENT_ID,
      access_type: 'offline',
      response_type: 'code',
      prompt: 'consent',
      scope: [
        'https://www.googleapis.com/auth/userinfo.profile',
        'https://www.googleapis.com/auth/userinfo.email',
      ].join(' '),
    };

    const qs = new URLSearchParams(options);
    res.json({ url: `${rootUrl}?${qs.toString()}` });
  });

  app.get('/auth/callback', async (req, res) => {
    const code = req.query.code as string;
    const rootUrl = 'https://oauth2.googleapis.com/token';
    const appUrl = process.env.APP_URL;

    if (!appUrl) {
      console.error('APP_URL is not configured during callback');
      return res.status(500).send('APP_URL is not configured');
    }

    const redirectUri = `${appUrl}/auth/callback`;

    const options = {
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    };

    try {
      const { data } = await axios.post(rootUrl, new URLSearchParams(options).toString(), {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      });

      const { id_token, access_token } = data;
      const googleUser = await axios.get(
        `https://www.googleapis.com/oauth2/v1/userinfo?alt=json&access_token=${access_token}`,
        {
          headers: {
            Authorization: `Bearer ${id_token}`,
          },
        }
      ).then(res => {
        const data = res.data;
        return {
          ...data,
          uid: data.id,
        };
      });

      // Use Google's ID token directly instead of minting a custom token
      // which requires IAM Service Account Credentials API
      req.session!.user = googleUser;
      req.session!.firebaseToken = id_token;

      res.send(`
        <html>
          <body>
            <script>
              if (window.opener) {
                window.opener.postMessage({ type: 'OAUTH_AUTH_SUCCESS' }, '*');
                window.close();
              } else {
                window.location.href = '/';
              }
            </script>
            <p>Authentication successful. This window should close automatically.</p>
          </body>
        </html>
      `);
    } catch (error: any) {
      const errorData = error.response?.data || error.message;
      console.error('OAuth callback error details:', JSON.stringify(errorData, null, 2));
      res.status(500).send(`Authentication failed: ${typeof errorData === 'object' ? JSON.stringify(errorData) : errorData}`);
    }
  });

  app.get('/api/session/current', (req, res) => {
    if (req.session?.user) {
      res.json({
        user: req.session.user,
        firebaseToken: req.session.firebaseToken,
      });
    } else {
      res.status(401).json({ error: 'Not authenticated' });
    }
  });

  app.post('/api/session/logout', (req, res) => {
    req.session = null;
    res.json({ success: true });
  });

  // Server-side Gemini AI Route (Free Tier with retry & fallback)
  app.post('/api/ai/generate', async (req, res) => {
    try {
      const { contents, systemInstruction, thinkingLevel, responseMimeType, responseSchema } = req.body || {};
      if (!contents) {
        return res.status(400).json({ error: 'Missing required contents parameter.' });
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

      const isHighThinking = thinkingLevel === 'HIGH' || thinkingLevel === 'XHIGH';
      const primaryTimeout = isHighThinking ? PRIMARY_HIGH_THINKING_TIMEOUT_MS : PRIMARY_TIMEOUT_MS;

      const attempts: Array<{
        model: string;
        delayMs: number;
        thinkingMode: 'gemini3' | 'gemini4' | 'none';
        timeoutMs: number;
      }> = [
        { model: PRIMARY_GEMINI_MODEL, delayMs: 400, thinkingMode: 'gemini3', timeoutMs: primaryTimeout },
        { model: PRIMARY_GEMINI_MODEL, delayMs: 0, thinkingMode: 'none', timeoutMs: primaryTimeout },
        { model: FALLBACK_GEMINI_MODEL, delayMs: 0, thinkingMode: 'gemini4', timeoutMs: FALLBACK_TIMEOUT_MS },
      ];

      let lastDetails: {
        status: number;
        message: string;
        isTransient: boolean;
        shouldFallback: boolean;
        retryAfterMs?: number;
      } = {
        status: 429,
        message: 'AI free-tier quota limit reached. Please wait a moment and try again.',
        isTransient: true,
        shouldFallback: true,
      };

      const now = Date.now();
      let ranAnyAttempt = false;

      for (const step of attempts) {
        const cooldownUntil = modelCooldownUntil[step.model] || 0;
        if (cooldownUntil > now) {
          continue;
        }
        ranAnyAttempt = true;

        try {
          const stepConfig = { ...baseConfig };
          if (step.thinkingMode === 'gemini3' && thinkingLevel && validThinkingLevels[thinkingLevel]) {
            stepConfig.thinkingConfig = {
              thinkingLevel:
                thinkingLevel === 'XHIGH' ? ThinkingLevel.HIGH : validThinkingLevels[thinkingLevel],
            };
          } else if (step.thinkingMode === 'gemini4' && thinkingLevel && validThinkingLevels[thinkingLevel]) {
            stepConfig.thinkingConfig = {
              thinkingLevel: validThinkingLevels[thinkingLevel],
            };
          }

          const response = await generateWithTimeout(
            ai,
            {
              model: step.model,
              contents,
              config: stepConfig,
            },
            step.timeoutMs
          );

          return res.json({
            text: response.text || '',
            model: step.model,
          });
        } catch (err: any) {
          lastDetails = extractGeminiErrorDetails(err);
          if (lastDetails.status === 429 && lastDetails.retryAfterMs) {
            modelCooldownUntil[step.model] = Date.now() + lastDetails.retryAfterMs;
          }
          if (!lastDetails.shouldFallback) {
            break;
          }
          if (step.delayMs > 0) {
            await new Promise((r) => setTimeout(r, step.delayMs));
          }
        }
      }

      if (!ranAnyAttempt) {
        return res.status(429).json({
          error: 'AI rate limit reached across available models. Please wait a few minutes and try again.',
        });
      }

      console.error(`All Gemini attempts failed (last status ${lastDetails.status}): ${lastDetails.message}`);
      return res.status(lastDetails.status).json({ error: lastDetails.message });
    } catch (error: any) {
      const details = extractGeminiErrorDetails(error);
      console.error('Server AI route error:', details.message);
      return res.status(details.status).json({ error: details.message });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
