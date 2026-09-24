import { env } from '../../config/env';
import { logger } from '../logger';

jest.mock('../logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { getAiProvider } = require('../aiProvider');

type EnvMutable = {
  AI_PROVIDER: 'openai' | 'gemini';
  OPENAI_API_KEY: string;
  OPENAI_MODEL: string;
  GEMINI_API_KEY: string;
  GEMINI_MODEL: string;
};

function setEnv(overrides: Partial<EnvMutable>) {
  Object.assign(env as unknown as EnvMutable, overrides);
}

describe('aiProvider', () => {
  const original: EnvMutable = {
    AI_PROVIDER: env.AI_PROVIDER,
    OPENAI_API_KEY: env.OPENAI_API_KEY,
    OPENAI_MODEL: env.OPENAI_MODEL,
    GEMINI_API_KEY: env.GEMINI_API_KEY,
    GEMINI_MODEL: env.GEMINI_MODEL,
  };
  const originalFetch = global.fetch;

  afterEach(() => {
    setEnv(original);
    global.fetch = originalFetch;
    jest.clearAllMocks();
  });

  describe('getAiProvider routing', () => {
    it('returns the OpenAI provider by default', () => {
      setEnv({ AI_PROVIDER: 'openai' });
      expect(getAiProvider()).toBeDefined();
    });

    it('returns the Gemini provider when AI_PROVIDER=gemini', () => {
      setEnv({ AI_PROVIDER: 'gemini' });
      expect(getAiProvider()).toBeDefined();
    });
  });

  describe('dev-stub fallback (no API key configured)', () => {
    it('OpenAI: complete() returns a stub response echoing the last user message', async () => {
      setEnv({ AI_PROVIDER: 'openai', OPENAI_API_KEY: '' });
      const provider = getAiProvider();
      const reply = await provider.complete([{ role: 'user', content: 'Estimate cost for a leaky tap' }]);
      expect(reply).toContain('DEV STUB');
      expect(reply).toContain('Estimate cost for a leaky tap');
    });

    it('OpenAI: complete() with jsonMode returns valid parseable JSON', async () => {
      setEnv({ AI_PROVIDER: 'openai', OPENAI_API_KEY: '' });
      const provider = getAiProvider();
      const reply = await provider.complete([{ role: 'user', content: 'test' }], true);
      const parsed = JSON.parse(reply);
      expect(parsed.note).toContain('DEV STUB');
    });

    it('OpenAI: analyzeImage() returns a stub without making a network call', async () => {
      setEnv({ AI_PROVIDER: 'openai', OPENAI_API_KEY: '' });
      const fetchSpy = jest.fn();
      global.fetch = fetchSpy as unknown as typeof fetch;

      const provider = getAiProvider();
      const reply = await provider.analyzeImage('https://example.com/photo.jpg', 'Describe the damage');
      expect(reply).toContain('DEV STUB');
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('Gemini: complete() returns a stub response when no Gemini key is set', async () => {
      setEnv({ AI_PROVIDER: 'gemini', GEMINI_API_KEY: '' });
      const provider = getAiProvider();
      const reply = await provider.complete([{ role: 'user', content: 'Suggest materials for a paint job' }]);
      expect(reply).toContain('DEV STUB');
      expect(reply).toContain('Suggest materials for a paint job');
    });

    it('Gemini: analyzeImage() returns a stub without making a network call', async () => {
      setEnv({ AI_PROVIDER: 'gemini', GEMINI_API_KEY: '' });
      const fetchSpy = jest.fn();
      global.fetch = fetchSpy as unknown as typeof fetch;

      const provider = getAiProvider();
      const reply = await provider.analyzeImage('https://example.com/photo.jpg', 'Describe the damage');
      expect(reply).toContain('DEV STUB');
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('falls back to the last message when there is no user-role message', async () => {
      setEnv({ AI_PROVIDER: 'openai', OPENAI_API_KEY: '' });
      const provider = getAiProvider();
      const reply = await provider.complete([{ role: 'system', content: 'system only' }]);
      expect(reply).toContain('DEV STUB');
    });
  });

  describe('OpenAI real-fetch path (mocked)', () => {
    beforeEach(() => setEnv({ AI_PROVIDER: 'openai', OPENAI_API_KEY: 'sk-test-key', OPENAI_MODEL: 'gpt-4o-mini' }));

    it('complete() calls the chat completions endpoint and returns the message content', async () => {
      const mockFetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ choices: [{ message: { content: 'Estimated cost: ₹500-800' } }] }),
      });
      global.fetch = mockFetch as unknown as typeof fetch;

      const provider = getAiProvider();
      const reply = await provider.complete([{ role: 'user', content: 'Estimate cost' }]);

      expect(reply).toBe('Estimated cost: ₹500-800');
      expect(mockFetch).toHaveBeenCalledWith(
        'https://api.openai.com/v1/chat/completions',
        expect.objectContaining({ method: 'POST' })
      );
    });

    it('complete() throws and logs when the API responds with a non-ok status', async () => {
      const mockFetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 401,
        text: async () => 'Invalid API key',
      });
      global.fetch = mockFetch as unknown as typeof fetch;

      const provider = getAiProvider();
      await expect(provider.complete([{ role: 'user', content: 'test' }])).rejects.toThrow(
        'AI provider request failed'
      );
      expect(logger.error).toHaveBeenCalledWith('OpenAI API error', expect.objectContaining({ status: 401 }));
    });

    it('analyzeImage() sends an image_url content block and returns the response', async () => {
      const mockFetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ choices: [{ message: { content: '{"issueDetected":"leak"}' } }] }),
      });
      global.fetch = mockFetch as unknown as typeof fetch;

      const provider = getAiProvider();
      const reply = await provider.analyzeImage('https://example.com/leak.jpg', 'Describe the damage');

      expect(reply).toContain('leak');
      const [, options] = mockFetch.mock.calls[0];
      const body = JSON.parse(options.body);
      expect(body.messages[0].content[1]).toEqual({
        type: 'image_url',
        image_url: { url: 'https://example.com/leak.jpg' },
      });
    });

    it('analyzeImage() throws on a non-ok response', async () => {
      const mockFetch = jest.fn().mockResolvedValue({ ok: false, status: 500, text: async () => 'server error' });
      global.fetch = mockFetch as unknown as typeof fetch;

      const provider = getAiProvider();
      await expect(provider.analyzeImage('https://example.com/x.jpg', 'test')).rejects.toThrow(
        'AI image analysis request failed'
      );
    });
  });

  describe('Gemini real-fetch path (mocked)', () => {
    beforeEach(() =>
      setEnv({ AI_PROVIDER: 'gemini', GEMINI_API_KEY: 'gm-test-key', GEMINI_MODEL: 'gemini-1.5-flash' })
    );

    it('complete() separates the system message into systemInstruction and maps roles', async () => {
      const mockFetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ candidates: [{ content: { parts: [{ text: 'Hello from Gemini' }] } }] }),
      });
      global.fetch = mockFetch as unknown as typeof fetch;

      const provider = getAiProvider();
      const reply = await provider.complete([
        { role: 'system', content: 'You are a helpful assistant' },
        { role: 'user', content: 'Hi' },
        { role: 'assistant', content: 'Hello' },
      ]);

      expect(reply).toBe('Hello from Gemini');
      const [url, options] = mockFetch.mock.calls[0];
      expect(url).toContain('generativelanguage.googleapis.com');
      expect(url).toContain('gemini-1.5-flash');
      const body = JSON.parse(options.body);
      expect(body.systemInstruction.parts[0].text).toBe('You are a helpful assistant');
      expect(body.contents).toEqual([
        { role: 'user', parts: [{ text: 'Hi' }] },
        { role: 'model', parts: [{ text: 'Hello' }] },
      ]);
    });

    it('complete() throws and logs on a non-ok response', async () => {
      const mockFetch = jest.fn().mockResolvedValue({ ok: false, status: 429, text: async () => 'rate limited' });
      global.fetch = mockFetch as unknown as typeof fetch;

      const provider = getAiProvider();
      await expect(provider.complete([{ role: 'user', content: 'test' }])).rejects.toThrow(
        'AI provider request failed'
      );
      expect(logger.error).toHaveBeenCalledWith('Gemini API error', expect.objectContaining({ status: 429 }));
    });

    it('analyzeImage() fetches the image, base64-encodes it, and posts inline_data', async () => {
      const mockFetch = jest
        .fn()
        // First call: fetching the image bytes
        .mockResolvedValueOnce({
          arrayBuffer: async () => Buffer.from('fake-image-bytes'),
          headers: { get: () => 'image/png' },
        })
        // Second call: the generateContent request
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ candidates: [{ content: { parts: [{ text: '{"issueDetected":"crack"}' }] } }] }),
        });
      global.fetch = mockFetch as unknown as typeof fetch;

      const provider = getAiProvider();
      const reply = await provider.analyzeImage('https://example.com/crack.png', 'Describe the damage');

      expect(reply).toContain('crack');
      expect(mockFetch).toHaveBeenCalledTimes(2);
      const [, options] = mockFetch.mock.calls[1];
      const body = JSON.parse(options.body);
      expect(body.contents[0].parts[1].inline_data.mime_type).toBe('image/png');
    });

    it('analyzeImage() throws on a non-ok generateContent response', async () => {
      const mockFetch = jest
        .fn()
        .mockResolvedValueOnce({
          arrayBuffer: async () => Buffer.from('bytes'),
          headers: { get: () => 'image/jpeg' },
        })
        .mockResolvedValueOnce({ ok: false, status: 500, text: async () => 'error' });
      global.fetch = mockFetch as unknown as typeof fetch;

      const provider = getAiProvider();
      await expect(provider.analyzeImage('https://example.com/x.jpg', 'test')).rejects.toThrow(
        'AI image analysis request failed'
      );
    });
  });
});
