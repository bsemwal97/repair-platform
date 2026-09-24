import { env } from '../config/env';
import { logger } from './logger';

/**
 * Pluggable speech-to-text abstraction for Voice Booking. Currently backs
 * onto OpenAI's Whisper transcription endpoint when OPENAI_API_KEY is set
 * (works regardless of AI_PROVIDER — Whisper has no Gemini equivalent in
 * this codebase yet). Falls back to a dev stub otherwise, consistent with
 * every other pluggable provider in this project (aiProvider, paymentGateway,
 * storageProvider, notificationProviders): the feature is fully testable
 * end-to-end with zero paid credentials.
 */

interface SpeechProvider {
  transcribe(audioUrl: string): Promise<string>;
}

class WhisperSpeechProvider implements SpeechProvider {
  async transcribe(audioUrl: string): Promise<string> {
    if (!env.OPENAI_API_KEY) {
      return devStubTranscript(audioUrl);
    }

    const audioRes = await fetch(audioUrl);
    if (!audioRes.ok) {
      throw new Error(`Could not fetch audio file for transcription (status ${audioRes.status})`);
    }
    const audioBlob = await audioRes.blob();

    const form = new FormData();
    form.append('file', audioBlob, 'voice-booking-audio');
    form.append('model', 'whisper-1');

    const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}` },
      body: form,
    });

    if (!res.ok) {
      logger.error('Whisper transcription API error', { status: res.status, body: await res.text() });
      throw new Error('Speech-to-text request failed');
    }

    const data = (await res.json()) as { text: string };
    return data.text;
  }
}

/** Dev fallback so Voice Booking works end-to-end with zero API keys configured. */
function devStubTranscript(audioUrl: string): string {
  logger.info(`[DEV SPEECH STUB] No OPENAI_API_KEY configured — returning a placeholder transcript for: ${audioUrl}`);
  return 'DEV STUB TRANSCRIPT: I need an electrician to fix a tripping MCB and replace two ceiling fans, sometime this week.';
}

export function getSpeechProvider(): SpeechProvider {
  return new WhisperSpeechProvider();
}
