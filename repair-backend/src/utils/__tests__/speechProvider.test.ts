import { env } from '../../config/env';
import { logger } from '../logger';

jest.mock('../logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { getSpeechProvider } = require('../speechProvider');

describe('speechProvider', () => {
  const originalKey = env.OPENAI_API_KEY;
  const originalFetch = global.fetch;

  afterEach(() => {
    (env as unknown as { OPENAI_API_KEY: string }).OPENAI_API_KEY = originalKey;
    global.fetch = originalFetch;
    jest.clearAllMocks();
  });

  describe('dev-stub fallback (no API key configured)', () => {
    it('returns a deterministic placeholder transcript', async () => {
      (env as unknown as { OPENAI_API_KEY: string }).OPENAI_API_KEY = '';
      const provider = getSpeechProvider();

      const transcript = await provider.transcribe('https://example.com/audio.mp3');

      expect(transcript).toContain('DEV STUB TRANSCRIPT');
      expect(transcript.length).toBeGreaterThan(0);
      expect(logger.info).toHaveBeenCalledWith(expect.stringContaining('DEV SPEECH STUB'));
    });

    it('never calls fetch when no key is configured', async () => {
      (env as unknown as { OPENAI_API_KEY: string }).OPENAI_API_KEY = '';
      const fetchSpy = jest.fn();
      global.fetch = fetchSpy as unknown as typeof fetch;

      await getSpeechProvider().transcribe('https://example.com/audio.mp3');

      expect(fetchSpy).not.toHaveBeenCalled();
    });
  });

  describe('Whisper API path (key configured)', () => {
    beforeEach(() => {
      (env as unknown as { OPENAI_API_KEY: string }).OPENAI_API_KEY = 'test-key';
    });

    it('fetches the audio, posts to the transcription endpoint, and returns the text', async () => {
      const audioFetchRes = { ok: true, blob: jest.fn().mockResolvedValue(new Blob(['fake-audio'])) };
      const whisperRes = { ok: true, json: jest.fn().mockResolvedValue({ text: 'Fix my leaking tap please' }) };

      const fetchMock = jest
        .fn()
        .mockResolvedValueOnce(audioFetchRes) // fetching the audio file
        .mockResolvedValueOnce(whisperRes); // posting to Whisper
      global.fetch = fetchMock as unknown as typeof fetch;

      const transcript = await getSpeechProvider().transcribe('https://example.com/audio.mp3');

      expect(transcript).toBe('Fix my leaking tap please');
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(fetchMock.mock.calls[1][0]).toBe('https://api.openai.com/v1/audio/transcriptions');
    });

    it('throws if the audio file cannot be fetched', async () => {
      global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 404 }) as unknown as typeof fetch;

      await expect(getSpeechProvider().transcribe('https://example.com/missing.mp3')).rejects.toThrow(
        'Could not fetch audio file'
      );
    });

    it('throws and logs if the Whisper API call fails', async () => {
      const audioFetchRes = { ok: true, blob: jest.fn().mockResolvedValue(new Blob(['fake-audio'])) };
      const whisperFailRes = { ok: false, status: 500, text: jest.fn().mockResolvedValue('server error') };

      global.fetch = jest
        .fn()
        .mockResolvedValueOnce(audioFetchRes)
        .mockResolvedValueOnce(whisperFailRes) as unknown as typeof fetch;

      await expect(getSpeechProvider().transcribe('https://example.com/audio.mp3')).rejects.toThrow(
        'Speech-to-text request failed'
      );
      expect(logger.error).toHaveBeenCalled();
    });
  });
});
