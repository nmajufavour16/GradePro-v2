export interface GenerateAIParams {
  contents: any;
  systemInstruction?: string;
  thinkingLevel?: 'LOW' | 'MEDIUM' | 'HIGH' | 'XHIGH';
  responseMimeType?: string;
  responseSchema?: Record<string, any>;
}

export async function generateAIContent(params: GenerateAIParams): Promise<{ text: string; model: string }> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 45000);

  let response: Response;
  try {
    response = await fetch('/api/ai/generate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(params),
      signal: controller.signal,
    });
  } catch (err: any) {
    clearTimeout(timeoutId);
    if (err?.name === 'AbortError') {
      throw new Error('AI request timed out. Please try again.');
    }
    throw new Error('Could not reach the AI service. Check your internet connection and try again.');
  } finally {
    clearTimeout(timeoutId);
  }

  const rawText = await response.text().catch(() => '');
  let data: Record<string, any> = {};
  if (rawText) {
    try {
      data = JSON.parse(rawText);
    } catch {
      data = {};
    }
  }

  if (!response.ok) {
    if (data?.error) {
      throw new Error(data.error);
    }
    if (response.status === 504 || response.status === 502 || response.status === 503) {
      throw new Error('The AI service timed out or is temporarily busy. Please try again.');
    }
    throw new Error(`AI request failed with status ${response.status}`);
  }

  return {
    text: data.text || '',
    model: data.model || 'gemini-4-hydrogen',
  };
}
