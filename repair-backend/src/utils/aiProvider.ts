import { env } from '../config/env';
import { logger } from './logger';

/**
 * Pluggable AI provider abstraction. Switch between OpenAI and Gemini with
 * one env var (AI_PROVIDER). Both real SDK calls are implemented — if no API
 * key is configured, calls fall back to a deterministic dev stub so the rest
 * of the AI module can be developed/tested without a paid key.
 */

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface AiProvider {
  complete(messages: ChatMessage[], jsonMode?: boolean): Promise<string>;
  analyzeImage(imageUrl: string, prompt: string): Promise<string>;
}

class OpenAiProvider implements AiProvider {
  async complete(messages: ChatMessage[], jsonMode = false): Promise<string> {
    if (!env.OPENAI_API_KEY) {
      return devStubResponse(messages, jsonMode);
    }

    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: env.OPENAI_MODEL,
        messages,
        ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
      }),
    });

    if (!res.ok) {
      logger.error('OpenAI API error', { status: res.status, body: await res.text() });
      throw new Error('AI provider request failed');
    }

    const data = (await res.json()) as { choices: { message: { content: string } }[] };
    return data.choices[0].message.content;
  }

  async analyzeImage(imageUrl: string, prompt: string): Promise<string> {
    if (!env.OPENAI_API_KEY) {
      return devStubResponse([{ role: 'user', content: prompt }], true);
    }

    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: env.OPENAI_MODEL,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              { type: 'image_url', image_url: { url: imageUrl } },
            ],
          },
        ],
        response_format: { type: 'json_object' },
      }),
    });

    if (!res.ok) {
      logger.error('OpenAI Vision API error', { status: res.status, body: await res.text() });
      throw new Error('AI image analysis request failed');
    }

    const data = (await res.json()) as { choices: { message: { content: string } }[] };
    return data.choices[0].message.content;
  }
}

class GeminiProvider implements AiProvider {
  async complete(messages: ChatMessage[], jsonMode = false): Promise<string> {
    if (!env.GEMINI_API_KEY) {
      return devStubResponse(messages, jsonMode);
    }

    const contents = messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));

    const systemInstruction = messages.find((m) => m.role === 'system')?.content;

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL}:generateContent?key=${env.GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents,
          ...(systemInstruction ? { systemInstruction: { parts: [{ text: systemInstruction }] } } : {}),
          ...(jsonMode ? { generationConfig: { responseMimeType: 'application/json' } } : {}),
        }),
      }
    );

    if (!res.ok) {
      logger.error('Gemini API error', { status: res.status, body: await res.text() });
      throw new Error('AI provider request failed');
    }

    const data = (await res.json()) as { candidates: { content: { parts: { text: string }[] } }[] };
    return data.candidates[0].content.parts[0].text;
  }

  async analyzeImage(imageUrl: string, prompt: string): Promise<string> {
    // Gemini requires inline base64 image bytes; fetch and encode.
    if (!env.GEMINI_API_KEY) {
      return devStubResponse([{ role: 'user', content: prompt }], true);
    }

    const imgRes = await fetch(imageUrl);
    const buffer = Buffer.from(await imgRes.arrayBuffer());
    const mimeType = imgRes.headers.get('content-type') || 'image/jpeg';

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL}:generateContent?key=${env.GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [{ text: prompt }, { inline_data: { mime_type: mimeType, data: buffer.toString('base64') } }],
            },
          ],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      }
    );

    if (!res.ok) {
      logger.error('Gemini Vision API error', { status: res.status, body: await res.text() });
      throw new Error('AI image analysis request failed');
    }

    const data = (await res.json()) as { candidates: { content: { parts: { text: string }[] } }[] };
    return data.candidates[0].content.parts[0].text;
  }
}

/** Dev fallback so the AI module works with zero API keys configured. */
function devStubResponse(messages: ChatMessage[], jsonMode: boolean): string {
  const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user')?.content || '';
  logger.info(`[DEV AI STUB] No API key configured — echoing a placeholder response for: "${lastUserMsg.slice(0, 80)}..."`);

  if (jsonMode) {
    return JSON.stringify({
      note: 'DEV STUB — configure OPENAI_API_KEY or GEMINI_API_KEY for real AI responses',
      inputEcho: lastUserMsg.slice(0, 200),
    });
  }
  return `[DEV STUB — configure an AI provider key for a real response] You asked: "${lastUserMsg.slice(0, 200)}"`;
}

export function getAiProvider(): AiProvider {
  return env.AI_PROVIDER === 'gemini' ? new GeminiProvider() : new OpenAiProvider();
}
