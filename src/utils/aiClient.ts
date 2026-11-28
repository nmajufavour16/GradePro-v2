export interface GenerateAIParams {
  contents: any;
  systemInstruction?: string;
  thinkingLevel?: 'LOW' | 'MEDIUM' | 'HIGH' | 'XHIGH';
  responseMimeType?: string;
  responseSchema?: Record<string, any>;
}

export async function generateAIContent(params: GenerateAIParams): Promise<{ text: string; model: string }> {
  const response = await fetch('/api/ai/generate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(params),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error || `AI request failed with status ${response.status}`);
  }

  return {
    text: data.text || '',
    model: data.model || 'gemini-4-hydrogen',
  };
}
