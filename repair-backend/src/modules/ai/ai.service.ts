import { prisma } from '../../config/database';
import { ApiError } from '../../utils/ApiError';
import { getAiProvider, ChatMessage } from '../../utils/aiProvider';
import { getSpeechProvider } from '../../utils/speechProvider';

const ai = getAiProvider();
const speech = getSpeechProvider();

const SYSTEM_CONTEXT = `You are the AI assistant for "Repair", an Indian home-services marketplace
connecting customers with verified workers (electricians, plumbers, carpenters, AC technicians,
contractors, etc.). Always answer in the context of this platform. Give practical, India-appropriate
guidance (₹ pricing, common local material brands where relevant). Keep responses concise and structured.`;

function parseJsonSafe<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export class AiService {
  /** Estimate Cost — returns a price range + reasoning for a described job. */
  async estimateCost(category: string, description: string, pricingType: string, city?: string) {
    const messages: ChatMessage[] = [
      { role: 'system', content: SYSTEM_CONTEXT },
      {
        role: 'user',
        content: `Estimate a fair cost range in INR for this job.
Category: ${category}
Pricing type: ${pricingType}
${city ? `City: ${city}` : ''}
Job description: ${description}

Respond ONLY as JSON: {"minCost": number, "maxCost": number, "currency": "INR", "reasoning": string, "suggestedPricingType": string}`,
      },
    ];

    const raw = await ai.complete(messages, true);
    return parseJsonSafe(raw, {
      minCost: 0,
      maxCost: 0,
      currency: 'INR',
      reasoning: 'Unable to generate estimate — try again or check AI provider configuration.',
      suggestedPricingType: pricingType,
    });
  }

  /** Suggest Materials — lists materials likely needed with approx cost. */
  async suggestMaterials(category: string, description: string) {
    const messages: ChatMessage[] = [
      { role: 'system', content: SYSTEM_CONTEXT },
      {
        role: 'user',
        content: `List the materials typically needed for this job, with an approximate INR cost each.
Category: ${category}
Job description: ${description}

Respond ONLY as JSON: {"materials": [{"name": string, "estimatedCostINR": number, "notes": string}], "totalEstimatedCostINR": number}`,
      },
    ];

    const raw = await ai.complete(messages, true);
    return parseJsonSafe(raw, { materials: [], totalEstimatedCostINR: 0 });
  }

  /**
   * Smart Pricing — grounds the AI suggestion in real data (average rates
   * of verified workers in the same category/city) rather than pure LLM guesswork.
   */
  async smartPricing(category: string, city: string, experienceYrs?: number, demandLevel?: string) {
    const comparableWorkers = await prisma.workerProfile.findMany({
      where: { categories: { has: category }, kycStatus: 'VERIFIED' },
      select: { hourlyRate: true, dailyRate: true, experienceYrs: true, ratingAvg: true },
      take: 50,
    });

    const hourlyRates = comparableWorkers
      .map((w: { hourlyRate: unknown }) => Number(w.hourlyRate))
      .filter((n: number) => n > 0);
    const avgHourly = hourlyRates.length
      ? hourlyRates.reduce((a: number, b: number) => a + b, 0) / hourlyRates.length
      : null;

    const messages: ChatMessage[] = [
      { role: 'system', content: SYSTEM_CONTEXT },
      {
        role: 'user',
        content: `Suggest a competitive hourly and daily rate in INR for a worker with these attributes.
Category: ${category}
City: ${city}
Experience: ${experienceYrs ?? 'unspecified'} years
Current demand level: ${demandLevel ?? 'MEDIUM'}
Market data: ${comparableWorkers.length} comparable verified workers found${
          avgHourly ? `, average hourly rate ₹${avgHourly.toFixed(0)}` : ' (no market data available — use general India market knowledge)'
        }.

Respond ONLY as JSON: {"suggestedHourlyRate": number, "suggestedDailyRate": number, "reasoning": string}`,
      },
    ];

    const raw = await ai.complete(messages, true);
    return parseJsonSafe(raw, {
      suggestedHourlyRate: avgHourly ? Math.round(avgHourly) : 0,
      suggestedDailyRate: avgHourly ? Math.round(avgHourly * 8) : 0,
      reasoning: 'Based on limited market data; configure an AI provider for richer reasoning.',
    });
  }

  /** Chatbot — general conversational assistant for customer/worker queries. */
  async chat(message: string, history?: { role: 'user' | 'assistant'; content: string }[]) {
    const messages: ChatMessage[] = [
      { role: 'system', content: SYSTEM_CONTEXT },
      ...(history || []),
      { role: 'user', content: message },
    ];

    const reply = await ai.complete(messages, false);
    return { reply };
  }

  /** Complaint Analysis — sentiment, urgency, category, suggested action. */
  async analyzeComplaint(complaintText: string) {
    const messages: ChatMessage[] = [
      { role: 'system', content: SYSTEM_CONTEXT },
      {
        role: 'user',
        content: `Analyze this customer complaint about a Repair booking.
Complaint: "${complaintText}"

Respond ONLY as JSON: {"sentiment": "NEGATIVE"|"NEUTRAL"|"POSITIVE", "urgency": "LOW"|"MEDIUM"|"HIGH"|"CRITICAL", "category": string, "suggestedAction": string, "summary": string}`,
      },
    ];

    const raw = await ai.complete(messages, true);
    return parseJsonSafe(raw, {
      sentiment: 'NEUTRAL',
      urgency: 'MEDIUM',
      category: 'UNCLASSIFIED',
      suggestedAction: 'Manual review required — AI analysis unavailable.',
      summary: complaintText.slice(0, 200),
    });
  }

  /** Image-Based Damage Detection — vision analysis of an uploaded photo. */
  async detectImageDamage(imageUrl: string, category?: string) {
    const prompt = `You are analyzing a photo submitted on a home-services platform${
      category ? ` for a ${category} job` : ''
    }. Identify the visible damage/issue, its likely severity, and what repair work it implies.

Respond ONLY as JSON: {"issueDetected": string, "severity": "MINOR"|"MODERATE"|"SEVERE", "likelyCategory": string, "recommendedAction": string, "confidence": number}`;

    const raw = await ai.analyzeImage(imageUrl, prompt);
    return parseJsonSafe(raw, {
      issueDetected: 'Unable to analyze image',
      severity: 'MODERATE',
      likelyCategory: category || 'UNKNOWN',
      recommendedAction: 'Manual inspection required — AI image analysis unavailable.',
      confidence: 0,
    });
  }

  /** AI Job Summary — concise summary of a completed booking for records/reviews. */
  async generateJobSummary(bookingId: string, userId: string, userRole: string) {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: { trackingSession: true, payments: true, workers: true },
    });
    if (!booking) throw ApiError.notFound('Booking not found');

    const isParticipant =
      booking.customerId === userId ||
      booking.primaryWorkerId === userId ||
      booking.workers.some((w: { workerId: string }) => w.workerId === userId);
    if (!isParticipant && userRole !== 'ADMIN') {
      throw ApiError.forbidden('You do not have access to this booking');
    }

    const messages: ChatMessage[] = [
      { role: 'system', content: SYSTEM_CONTEXT },
      {
        role: 'user',
        content: `Write a concise 2-3 sentence summary of this completed job for the customer's records.
Category: ${booking.category}
Type: ${booking.type}
Status: ${booking.status}
Estimated cost: ₹${booking.estimatedCost}
Final cost: ₹${booking.finalCost ?? 'N/A'}
Started: ${booking.startedAt ?? 'N/A'}
Completed: ${booking.completedAt ?? 'N/A'}
Material included: ${booking.materialIncluded}

Respond ONLY as JSON: {"summary": string}`,
      },
    ];

    const raw = await ai.complete(messages, true);
    return parseJsonSafe(raw, { summary: `${booking.category} job — ${booking.status}.` });
  }

  /**
   * Fraud Detection — rule-based scoring grounded in real account/booking
   * data. Deliberately NOT pure-LLM: fraud/security signals should come from
   * verifiable patterns, not model guesswork.
   */
  async detectFraud(userId: string) {
    const [cancelledCount, totalCount, failedPayments, disputedCount, refundedPayments, recentAccount] =
      await Promise.all([
        prisma.booking.count({ where: { customerId: userId, status: 'CANCELLED' } }),
        prisma.booking.count({ where: { customerId: userId } }),
        prisma.payment.count({ where: { booking: { customerId: userId }, status: 'FAILED' } }),
        prisma.booking.count({ where: { customerId: userId, status: 'DISPUTED' } }),
        prisma.payment.count({ where: { booking: { customerId: userId }, status: 'REFUNDED' } }),
        prisma.user.findUnique({ where: { id: userId }, select: { createdAt: true } }),
      ]);

    let riskScore = 0;
    const flags: string[] = [];

    const cancelRate = totalCount > 0 ? cancelledCount / totalCount : 0;
    if (totalCount >= 3 && cancelRate > 0.5) {
      riskScore += 30;
      flags.push(`High cancellation rate (${Math.round(cancelRate * 100)}%)`);
    }

    if (failedPayments >= 3) {
      riskScore += 30;
      flags.push(`${failedPayments} failed payment attempts`);
    }

    // Disputes are rare and serious even in small numbers — unlike
    // cancellations, a single dispute already merits attention, and
    // repeated disputes escalate the score faster than most other signals.
    if (disputedCount >= 2) {
      riskScore += 35;
      flags.push(`${disputedCount} disputed bookings`);
    } else if (disputedCount === 1) {
      riskScore += 15;
      flags.push('1 disputed booking');
    }

    // A refund itself isn't suspicious (cancellations are refunded normally
    // via bookingService.cancel) — the signal is *volume*, mirroring the
    // failed-payment threshold, since a pattern of repeated refunds can
    // indicate payment-then-dispute abuse rather than isolated bad luck.
    if (refundedPayments >= 3) {
      riskScore += 20;
      flags.push(`${refundedPayments} refunded payments`);
    }

    const accountAgeDays = recentAccount
      ? (Date.now() - recentAccount.createdAt.getTime()) / (1000 * 60 * 60 * 24)
      : 0;
    if (accountAgeDays < 1 && totalCount > 2) {
      riskScore += 25;
      flags.push('New account with unusually high booking volume');
    }

    const riskLevel = riskScore >= 60 ? 'HIGH' : riskScore >= 30 ? 'MEDIUM' : 'LOW';

    return { userId, riskScore, riskLevel, flags };
  }

  /**
   * Voice Booking — transcribes an uploaded audio clip (via the speech
   * provider) then extracts a structured booking draft from the transcript.
   * Deliberately returns a draft rather than creating the booking directly:
   * the customer reviews/edits the extracted fields before the existing
   * POST /bookings endpoint is called, so a misheard word can't silently
   * create a wrong booking.
   */
  async voiceBooking(audioUrl: string) {
    const transcript = await speech.transcribe(audioUrl);

    const messages: ChatMessage[] = [
      { role: 'system', content: SYSTEM_CONTEXT },
      {
        role: 'user',
        content: `A customer recorded this voice message to request a home-service booking. Extract a
structured booking draft from it.

Transcript: "${transcript}"

Respond ONLY as JSON: {"category": string, "description": string, "type": "INSTANT"|"SCHEDULED"|"EMERGENCY", "pricingType": "HOURLY"|"DAILY"|"PROJECT_BASED", "confidence": number}`,
      },
    ];

    const raw = await ai.complete(messages, true);
    const draft = parseJsonSafe(raw, {
      category: 'General',
      description: transcript,
      type: 'INSTANT' as const,
      pricingType: 'HOURLY' as const,
      confidence: 0,
    });

    return { transcript, draft };
  }
}

export const aiService = new AiService();
