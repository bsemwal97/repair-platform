import {
  createBookingSchema,
  assignWorkerSchema,
  cancelBookingSchema,
  verifyJobOtpSchema,
  verifyCompletionOtpSchema,
} from '../booking.validation';

const validBase = {
  category: 'Electrician',
  type: 'INSTANT' as const,
  pricingType: 'HOURLY' as const,
  addressText: '123 MG Road, Pune',
  estimatedCost: 500,
};

describe('createBookingSchema', () => {
  it('accepts a valid INSTANT booking with no scheduledAt', () => {
    const result = createBookingSchema.safeParse(validBase);
    expect(result.success).toBe(true);
  });

  it('rejects a SCHEDULED booking with no scheduledAt', () => {
    const result = createBookingSchema.safeParse({ ...validBase, type: 'SCHEDULED' });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.flatten().fieldErrors.scheduledAt).toBeDefined();
    }
  });

  it('accepts a SCHEDULED booking when scheduledAt is provided', () => {
    const result = createBookingSchema.safeParse({
      ...validBase,
      type: 'SCHEDULED',
      scheduledAt: new Date(Date.now() + 86400000).toISOString(),
    });
    expect(result.success).toBe(true);
  });

  it('rejects EMERGENCY bookings without scheduledAt too (only SCHEDULED is exempt)', () => {
    // EMERGENCY doesn't require scheduledAt per the refine condition — sanity check it's not accidentally required
    const result = createBookingSchema.safeParse({ ...validBase, type: 'EMERGENCY' });
    expect(result.success).toBe(true);
  });

  it('rejects a non-positive estimatedCost', () => {
    const result = createBookingSchema.safeParse({ ...validBase, estimatedCost: 0 });
    expect(result.success).toBe(false);
  });

  it('rejects an invalid preferredWorkerId (not a UUID)', () => {
    const result = createBookingSchema.safeParse({ ...validBase, preferredWorkerId: 'not-a-uuid' });
    expect(result.success).toBe(false);
  });

  it('rejects an unrecognized booking type', () => {
    const result = createBookingSchema.safeParse({ ...validBase, type: 'WHENEVER' });
    expect(result.success).toBe(false);
  });

  it('defaults materialIncluded to false when omitted', () => {
    const result = createBookingSchema.safeParse(validBase);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.materialIncluded).toBe(false);
  });
});

describe('assignWorkerSchema', () => {
  it('defaults role to ASSISTANT', () => {
    const result = assignWorkerSchema.safeParse({ workerId: '550e8400-e29b-41d4-a716-446655440000' });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.role).toBe('ASSISTANT');
  });

  it('rejects a non-UUID workerId', () => {
    const result = assignWorkerSchema.safeParse({ workerId: '123' });
    expect(result.success).toBe(false);
  });
});

describe('cancelBookingSchema', () => {
  it('rejects a reason shorter than 3 characters', () => {
    const result = cancelBookingSchema.safeParse({ reason: 'no' });
    expect(result.success).toBe(false);
  });

  it('accepts a valid reason', () => {
    const result = cancelBookingSchema.safeParse({ reason: 'Customer requested cancellation' });
    expect(result.success).toBe(true);
  });
});

describe('OTP verification schemas', () => {
  it('rejects a code that is not exactly 6 digits long', () => {
    expect(verifyJobOtpSchema.safeParse({ code: '12345' }).success).toBe(false);
    expect(verifyJobOtpSchema.safeParse({ code: '1234567' }).success).toBe(false);
    expect(verifyJobOtpSchema.safeParse({ code: '123456' }).success).toBe(true);
  });

  it('allows an optional positive finalCost on completion', () => {
    expect(verifyCompletionOtpSchema.safeParse({ code: '123456' }).success).toBe(true);
    expect(verifyCompletionOtpSchema.safeParse({ code: '123456', finalCost: 750 }).success).toBe(true);
    expect(verifyCompletionOtpSchema.safeParse({ code: '123456', finalCost: -10 }).success).toBe(false);
  });
});
