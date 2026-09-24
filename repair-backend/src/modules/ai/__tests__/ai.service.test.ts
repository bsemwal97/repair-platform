const mockComplete = jest.fn();
const mockAnalyzeImage = jest.fn();
const mockTranscribe = jest.fn();

jest.mock('../../../utils/aiProvider', () => ({
  getAiProvider: () => ({ complete: mockComplete, analyzeImage: mockAnalyzeImage }),
}));

jest.mock('../../../utils/speechProvider', () => ({
  getSpeechProvider: () => ({ transcribe: mockTranscribe }),
}));

jest.mock('../../../config/database', () => ({
  prisma: {
    workerProfile: { findMany: jest.fn() },
    booking: { findUnique: jest.fn(), count: jest.fn() },
    payment: { count: jest.fn() },
    user: { findUnique: jest.fn() },
  },
}));

import { prisma } from '../../../config/database';
import { aiService } from '../ai.service';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockPrisma = prisma as any;

beforeEach(() => {
  jest.clearAllMocks();
});

describe('AiService — JSON-safe parsing fallback (applies to every JSON-mode method)', () => {
  it('estimateCost falls back to a safe default when the provider returns malformed JSON', async () => {
    mockComplete.mockResolvedValue('not valid json {{{');

    const result = await aiService.estimateCost('Electrician', 'Fix wiring', 'HOURLY');

    expect(result.minCost).toBe(0);
    expect(result.currency).toBe('INR');
    expect(result.reasoning).toMatch(/unable to generate/i);
  });

  it('estimateCost returns the parsed provider response when it IS valid JSON', async () => {
    mockComplete.mockResolvedValue(JSON.stringify({ minCost: 400, maxCost: 800, currency: 'INR', reasoning: 'x', suggestedPricingType: 'HOURLY' }));

    const result = await aiService.estimateCost('Plumber', 'Leaking pipe', 'HOURLY');

    expect(result.minCost).toBe(400);
    expect(result.maxCost).toBe(800);
  });

  it('suggestMaterials falls back to an empty list on malformed JSON', async () => {
    mockComplete.mockResolvedValue('garbage');

    const result = await aiService.suggestMaterials('Painter', 'Paint two rooms');

    expect(result).toEqual({ materials: [], totalEstimatedCostINR: 0 });
  });

  it('analyzeComplaint falls back to NEUTRAL/MEDIUM defaults on malformed JSON', async () => {
    mockComplete.mockResolvedValue('{{{broken');

    const result = await aiService.analyzeComplaint('Worker never showed up');

    expect(result.sentiment).toBe('NEUTRAL');
    expect(result.urgency).toBe('MEDIUM');
    expect(result.summary).toContain('Worker never showed up');
  });

  it('detectImageDamage falls back to MODERATE severity on malformed JSON', async () => {
    mockAnalyzeImage.mockResolvedValue('not json');

    const result = await aiService.detectImageDamage('https://example.com/photo.jpg', 'Plumber');

    expect(result.severity).toBe('MODERATE');
    expect(result.likelyCategory).toBe('Plumber');
    expect(result.confidence).toBe(0);
  });

  it('detectImageDamage defaults likelyCategory to UNKNOWN when no category was passed', async () => {
    mockAnalyzeImage.mockResolvedValue('not json');

    const result = await aiService.detectImageDamage('https://example.com/photo.jpg');

    expect(result.likelyCategory).toBe('UNKNOWN');
  });
});

describe('AiService.smartPricing — grounded in real market data', () => {
  it('computes an average hourly rate from comparable verified workers and passes it to the AI prompt', async () => {
    mockPrisma.workerProfile.findMany.mockResolvedValue([
      { hourlyRate: 300, dailyRate: 2400, experienceYrs: 5, ratingAvg: 4.5 },
      { hourlyRate: 400, dailyRate: 3200, experienceYrs: 8, ratingAvg: 4.8 },
    ]);
    mockComplete.mockResolvedValue(JSON.stringify({ suggestedHourlyRate: 350, suggestedDailyRate: 2800, reasoning: 'x' }));

    await aiService.smartPricing('Electrician', 'Pune', 5, 'HIGH');

    const promptSent = mockComplete.mock.calls[0][0][1].content;
    expect(promptSent).toContain('2 comparable verified workers found');
    expect(promptSent).toContain('average hourly rate ₹350');
  });

  it('falls back to a market-data-derived default (not zero) when the AI response is malformed but workers exist', async () => {
    mockPrisma.workerProfile.findMany.mockResolvedValue([
      { hourlyRate: 300, dailyRate: 2400, experienceYrs: 5, ratingAvg: 4.5 },
      { hourlyRate: 500, dailyRate: 4000, experienceYrs: 10, ratingAvg: 4.9 },
    ]);
    mockComplete.mockResolvedValue('garbled response');

    const result = await aiService.smartPricing('Electrician', 'Pune');

    expect(result.suggestedHourlyRate).toBe(400); // average of 300 and 500
    expect(result.suggestedDailyRate).toBe(3200); // 400 * 8
  });

  it('falls back to zero (not a crash) when there is no comparable market data AND the AI response is malformed', async () => {
    mockPrisma.workerProfile.findMany.mockResolvedValue([]);
    mockComplete.mockResolvedValue('garbled response');

    const result = await aiService.smartPricing('Rare Category', 'Nowhere');

    expect(result.suggestedHourlyRate).toBe(0);
    expect(result.suggestedDailyRate).toBe(0);
  });

  it('ignores workers with a zero/unset hourlyRate when computing the average', async () => {
    mockPrisma.workerProfile.findMany.mockResolvedValue([
      { hourlyRate: 0, dailyRate: 0, experienceYrs: 1, ratingAvg: 3 },
      { hourlyRate: 300, dailyRate: 2400, experienceYrs: 5, ratingAvg: 4.5 },
    ]);
    mockComplete.mockResolvedValue('garbled');

    const result = await aiService.smartPricing('Electrician', 'Pune');

    expect(result.suggestedHourlyRate).toBe(300); // only the non-zero rate counts
  });
});

describe('AiService.chat', () => {
  it('includes prior conversation history in the messages sent to the provider', async () => {
    mockComplete.mockResolvedValue('Sure, here is the answer.');

    await aiService.chat('And after that?', [
      { role: 'user', content: 'How does escrow work?' },
      { role: 'assistant', content: 'Funds are held until job completion.' },
    ]);

    const sentMessages = mockComplete.mock.calls[0][0];
    expect(sentMessages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ role: 'user', content: 'How does escrow work?' }),
        expect.objectContaining({ role: 'assistant', content: 'Funds are held until job completion.' }),
        expect.objectContaining({ role: 'user', content: 'And after that?' }),
      ])
    );
  });

  it('calls complete in plain-text mode (not JSON mode) for conversational replies', async () => {
    mockComplete.mockResolvedValue('A plain text reply.');

    const result = await aiService.chat('Hello');

    expect(mockComplete).toHaveBeenCalledWith(expect.any(Array), false);
    expect(result).toEqual({ reply: 'A plain text reply.' });
  });
});

describe('AiService.generateJobSummary — access control', () => {
  const baseBooking = (overrides: Partial<Record<string, unknown>> = {}) => ({
    id: 'booking-1',
    customerId: 'customer-1',
    primaryWorkerId: 'worker-1',
    workers: [],
    category: 'Electrician',
    type: 'INSTANT',
    status: 'COMPLETED',
    estimatedCost: 500,
    finalCost: 550,
    materialIncluded: false,
    ...overrides,
  });

  it('throws 404 when the booking does not exist', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(null);

    await expect(aiService.generateJobSummary('missing', 'user-1', 'CUSTOMER')).rejects.toThrow(/not found/i);
  });

  it('rejects a stranger with no relation to the booking (info-leak / IDOR fix)', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());

    await expect(aiService.generateJobSummary('booking-1', 'random-stranger', 'CUSTOMER')).rejects.toThrow(
      /do not have access/i
    );
  });

  it('allows the participating customer to generate a summary', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockComplete.mockResolvedValue(JSON.stringify({ summary: 'Job done well.' }));

    const result = await aiService.generateJobSummary('booking-1', 'customer-1', 'CUSTOMER');

    expect(result.summary).toBe('Job done well.');
  });

  it('allows ADMIN to generate a summary for any booking regardless of participation', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockComplete.mockResolvedValue(JSON.stringify({ summary: 'Admin view.' }));

    await expect(aiService.generateJobSummary('booking-1', 'random-admin', 'ADMIN')).resolves.toBeDefined();
  });

  it('falls back to a generated (not AI) summary when the provider response is malformed', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockComplete.mockResolvedValue('not json');

    const result = await aiService.generateJobSummary('booking-1', 'customer-1', 'CUSTOMER');

    expect(result.summary).toBe('Electrician job — COMPLETED.');
  });
});

describe('AiService.detectFraud — rule-based scoring', () => {
  it('flags LOW risk for a normal account with no red flags', async () => {
    mockPrisma.booking.count.mockResolvedValueOnce(0).mockResolvedValueOnce(5).mockResolvedValueOnce(0); // cancelled, total, disputed
    mockPrisma.payment.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0); // failed, refunded
    mockPrisma.user.findUnique.mockResolvedValue({ createdAt: new Date('2020-01-01') });

    const result = await aiService.detectFraud('user-1');

    expect(result.riskLevel).toBe('LOW');
    expect(result.riskScore).toBe(0);
    expect(result.flags).toEqual([]);
  });

  it('flags a high cancellation rate once there are at least 3 bookings and over half are cancelled', async () => {
    mockPrisma.booking.count.mockResolvedValueOnce(3).mockResolvedValueOnce(4).mockResolvedValueOnce(0); // 3 of 4 cancelled = 75%
    mockPrisma.payment.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);
    mockPrisma.user.findUnique.mockResolvedValue({ createdAt: new Date('2020-01-01') });

    const result = await aiService.detectFraud('user-1');

    expect(result.flags[0]).toMatch(/high cancellation rate \(75%\)/i);
    expect(result.riskScore).toBeGreaterThanOrEqual(30);
  });

  it('does NOT flag cancellation rate when there are fewer than 3 total bookings, even if all are cancelled', async () => {
    mockPrisma.booking.count.mockResolvedValueOnce(2).mockResolvedValueOnce(2).mockResolvedValueOnce(0); // 100% but only 2 bookings
    mockPrisma.payment.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);
    mockPrisma.user.findUnique.mockResolvedValue({ createdAt: new Date('2020-01-01') });

    const result = await aiService.detectFraud('user-1');

    expect(result.flags.some((f) => /cancellation rate/i.test(f))).toBe(false);
  });

  it('flags 3+ failed payment attempts', async () => {
    mockPrisma.booking.count.mockResolvedValueOnce(0).mockResolvedValueOnce(5).mockResolvedValueOnce(0);
    mockPrisma.payment.count.mockResolvedValueOnce(3).mockResolvedValueOnce(0); // failed=3, refunded=0
    mockPrisma.user.findUnique.mockResolvedValue({ createdAt: new Date('2020-01-01') });

    const result = await aiService.detectFraud('user-1');

    expect(result.flags).toContain('3 failed payment attempts');
  });

  it('flags a brand-new account with unusually high booking volume', async () => {
    mockPrisma.booking.count.mockResolvedValueOnce(0).mockResolvedValueOnce(5).mockResolvedValueOnce(0);
    mockPrisma.payment.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);
    mockPrisma.user.findUnique.mockResolvedValue({ createdAt: new Date() }); // created just now

    const result = await aiService.detectFraud('user-1');

    expect(result.flags).toContain('New account with unusually high booking volume');
  });

  it('flags a single disputed booking at a lower severity than repeated disputes', async () => {
    mockPrisma.booking.count.mockResolvedValueOnce(0).mockResolvedValueOnce(5).mockResolvedValueOnce(1); // 1 dispute
    mockPrisma.payment.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);
    mockPrisma.user.findUnique.mockResolvedValue({ createdAt: new Date('2020-01-01') });

    const result = await aiService.detectFraud('user-1');

    expect(result.flags).toContain('1 disputed booking');
    expect(result.riskScore).toBe(15);
  });

  it('flags repeated disputes (2+) at higher severity than a single dispute', async () => {
    mockPrisma.booking.count.mockResolvedValueOnce(0).mockResolvedValueOnce(5).mockResolvedValueOnce(2); // 2 disputes
    mockPrisma.payment.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);
    mockPrisma.user.findUnique.mockResolvedValue({ createdAt: new Date('2020-01-01') });

    const result = await aiService.detectFraud('user-1');

    expect(result.flags).toContain('2 disputed bookings');
    expect(result.riskScore).toBe(35);
  });

  it('flags 3+ refunded payments as a distinct signal from failed payments', async () => {
    mockPrisma.booking.count.mockResolvedValueOnce(0).mockResolvedValueOnce(5).mockResolvedValueOnce(0);
    mockPrisma.payment.count.mockResolvedValueOnce(0).mockResolvedValueOnce(3); // failed=0, refunded=3
    mockPrisma.user.findUnique.mockResolvedValue({ createdAt: new Date('2020-01-01') });

    const result = await aiService.detectFraud('user-1');

    expect(result.flags).toContain('3 refunded payments');
    expect(result.flags.some((f) => /failed payment/i.test(f))).toBe(false);
  });

  it('reaches HIGH risk level when multiple signals stack past 60', async () => {
    mockPrisma.booking.count.mockResolvedValueOnce(3).mockResolvedValueOnce(4).mockResolvedValueOnce(0); // cancel rate flag (+30)
    mockPrisma.payment.count.mockResolvedValueOnce(3).mockResolvedValueOnce(0); // failed payments flag (+30)
    mockPrisma.user.findUnique.mockResolvedValue({ createdAt: new Date('2020-01-01') });

    const result = await aiService.detectFraud('user-1');

    expect(result.riskScore).toBe(60);
    expect(result.riskLevel).toBe('HIGH');
  });

  it('handles a user with zero total bookings without dividing by zero', async () => {
    mockPrisma.booking.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0).mockResolvedValueOnce(0);
    mockPrisma.payment.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);
    mockPrisma.user.findUnique.mockResolvedValue({ createdAt: new Date('2020-01-01') });

    const result = await aiService.detectFraud('brand-new-user');

    expect(result.riskScore).toBe(0);
    expect(Number.isNaN(result.riskScore)).toBe(false);
  });
});

describe('AiService.voiceBooking', () => {
  it('transcribes the audio then extracts a structured booking draft from it', async () => {
    mockTranscribe.mockResolvedValue('I need a plumber to fix a leaking tap urgently');
    mockComplete.mockResolvedValue(
      JSON.stringify({
        category: 'Plumber',
        description: 'Fix a leaking tap',
        type: 'EMERGENCY',
        pricingType: 'HOURLY',
        confidence: 0.9,
      })
    );

    const result = await aiService.voiceBooking('https://example.com/audio.mp3');

    expect(mockTranscribe).toHaveBeenCalledWith('https://example.com/audio.mp3');
    expect(result.transcript).toBe('I need a plumber to fix a leaking tap urgently');
    expect(result.draft.category).toBe('Plumber');
    expect(result.draft.type).toBe('EMERGENCY');
    expect(result.draft.confidence).toBe(0.9);
  });

  it('falls back to a safe draft (using the raw transcript as description) on malformed JSON', async () => {
    mockTranscribe.mockResolvedValue('some transcript text');
    mockComplete.mockResolvedValue('not valid json {{{');

    const result = await aiService.voiceBooking('https://example.com/audio.mp3');

    expect(result.transcript).toBe('some transcript text');
    expect(result.draft.description).toBe('some transcript text');
    expect(result.draft.category).toBe('General');
    expect(result.draft.type).toBe('INSTANT');
    expect(result.draft.confidence).toBe(0);
  });

  it('propagates a transcription failure rather than silently swallowing it', async () => {
    mockTranscribe.mockRejectedValue(new Error('Speech-to-text request failed'));

    await expect(aiService.voiceBooking('https://example.com/audio.mp3')).rejects.toThrow(
      'Speech-to-text request failed'
    );
    expect(mockComplete).not.toHaveBeenCalled();
  });
});
