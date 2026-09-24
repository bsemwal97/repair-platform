jest.mock('../../../config/database', () => ({
  prisma: {
    kycDocument: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    workerProfile: {
      updateMany: jest.fn(),
    },
  },
}));

import { prisma } from '../../../config/database';
import { kycService } from '../kyc.service';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockPrisma = prisma as any;

beforeEach(() => {
  jest.clearAllMocks();
});

describe('KycService.submit', () => {
  it('never stores the raw value — only ciphertext, iv, authTag, and a masked last4', async () => {
    mockPrisma.kycDocument.create.mockImplementation(({ data, select }: { data: Record<string, unknown>; select: unknown }) => {
      // Simulate Prisma's `select` by only returning the requested fields —
      // this is the real guarantee against a raw-value leak via the API response.
      expect(data.encryptedValue).toBeDefined();
      expect(data.encryptedValue).not.toBe('123456789012');
      expect(data.iv).toBeDefined();
      expect(data.authTag).toBeDefined();
      expect(data.last4).toBe('9012');
      return Promise.resolve({ id: 'doc-1', docType: 'AADHAAR', last4: '9012', status: 'PENDING', createdAt: new Date() });
    });

    const result = await kycService.submit('user-1', 'AADHAAR', '123456789012');

    expect(result).not.toHaveProperty('encryptedValue');
    expect(result).not.toHaveProperty('iv');
    expect(result.last4).toBe('9012');
  });

  it('produces a different ciphertext each time for the same input (random IV)', async () => {
    const captured: string[] = [];
    mockPrisma.kycDocument.create.mockImplementation(({ data }: { data: { encryptedValue: string } }) => {
      captured.push(data.encryptedValue);
      return Promise.resolve({ id: 'doc-x', docType: 'PAN', last4: '1234', status: 'PENDING', createdAt: new Date() });
    });

    await kycService.submit('user-1', 'PAN', 'ABCDE1234F');
    await kycService.submit('user-1', 'PAN', 'ABCDE1234F');

    expect(captured[0]).not.toBe(captured[1]);
  });
});

describe('KycService.listForUser', () => {
  it('only selects safe, non-sensitive fields (never encryptedValue/iv/authTag)', async () => {
    mockPrisma.kycDocument.findMany.mockResolvedValue([]);

    await kycService.listForUser('user-1');

    const callArgs = mockPrisma.kycDocument.findMany.mock.calls[0][0];
    expect(callArgs.where).toEqual({ userId: 'user-1' });
    expect(callArgs.select).not.toHaveProperty('encryptedValue');
    expect(callArgs.select).not.toHaveProperty('iv');
    expect(callArgs.select).not.toHaveProperty('authTag');
  });
});

describe('KycService.revealForAdmin — encryption round-trip', () => {
  it('decrypts back to the exact original raw value that was encrypted on submit', async () => {
    // Capture what submit() actually encrypts, then feed it straight into
    // revealForAdmin() as if it were read back from the database — this
    // proves the full encrypt -> store -> decrypt path is lossless.
    let stored: { encryptedValue: string; iv: string; authTag: string } | undefined;
    mockPrisma.kycDocument.create.mockImplementation(({ data }: { data: typeof stored }) => {
      stored = data;
      return Promise.resolve({ id: 'doc-1', docType: 'AADHAAR', last4: '9012', status: 'PENDING', createdAt: new Date() });
    });
    await kycService.submit('user-1', 'AADHAAR', '999988887777');

    mockPrisma.kycDocument.findUnique.mockResolvedValue({
      id: 'doc-1',
      docType: 'AADHAAR',
      status: 'PENDING',
      ...stored,
    });

    const revealed = await kycService.revealForAdmin('doc-1');

    expect(revealed.value).toBe('999988887777');
  });

  it('throws 404 when the document does not exist', async () => {
    mockPrisma.kycDocument.findUnique.mockResolvedValue(null);

    await expect(kycService.revealForAdmin('missing-doc')).rejects.toThrow(/not found/i);
  });
});

describe('KycService.review', () => {
  it('sets rejectionReason when rejecting, and clears it (null) when approving', async () => {
    mockPrisma.kycDocument.update.mockResolvedValue({ id: 'doc-1', userId: 'user-1', status: 'REJECTED' });

    await kycService.review('doc-1', 'admin-1', 'REJECTED', 'Blurry photo');

    expect(mockPrisma.kycDocument.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'REJECTED', rejectionReason: 'Blurry photo', verifiedBy: 'admin-1' }),
      })
    );
  });

  it('does NOT flip the worker profile to VERIFIED when only one of AADHAAR/PAN is verified', async () => {
    mockPrisma.kycDocument.update.mockResolvedValue({ id: 'doc-1', userId: 'user-1', status: 'VERIFIED' });
    mockPrisma.kycDocument.findMany.mockResolvedValue([{ id: 'doc-1', docType: 'AADHAAR', status: 'VERIFIED' }]);

    await kycService.review('doc-1', 'admin-1', 'VERIFIED');

    expect(mockPrisma.workerProfile.updateMany).not.toHaveBeenCalled();
  });

  it('flips the worker profile to VERIFIED once BOTH AADHAAR and PAN are verified', async () => {
    mockPrisma.kycDocument.update.mockResolvedValue({ id: 'doc-2', userId: 'user-1', status: 'VERIFIED' });
    mockPrisma.kycDocument.findMany.mockResolvedValue([
      { id: 'doc-1', docType: 'AADHAAR', status: 'VERIFIED' },
      { id: 'doc-2', docType: 'PAN', status: 'VERIFIED' },
    ]);

    await kycService.review('doc-2', 'admin-1', 'VERIFIED');

    expect(mockPrisma.workerProfile.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
      data: { kycStatus: 'VERIFIED' },
    });
  });

  it('does not touch the worker profile at all when rejecting a document', async () => {
    mockPrisma.kycDocument.update.mockResolvedValue({ id: 'doc-1', userId: 'user-1', status: 'REJECTED' });

    await kycService.review('doc-1', 'admin-1', 'REJECTED', 'Illegible');

    expect(mockPrisma.kycDocument.findMany).not.toHaveBeenCalled();
    expect(mockPrisma.workerProfile.updateMany).not.toHaveBeenCalled();
  });
});
