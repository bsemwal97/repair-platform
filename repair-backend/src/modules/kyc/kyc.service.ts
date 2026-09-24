import { prisma } from '../../config/database';
import { encryptKycValue, decryptKycValue, maskLast4 } from '../../utils/encryption';
import { ApiError } from '../../utils/ApiError';

export class KycService {
  /** Encrypts the raw value before it ever touches the database. */
  async submit(userId: string, docType: string, rawValue: string, fileUrl?: string) {
    const { encryptedValue, iv, authTag } = encryptKycValue(rawValue);

    const doc = await prisma.kycDocument.create({
      data: {
        userId,
        docType,
        encryptedValue,
        iv,
        authTag,
        last4: maskLast4(rawValue),
        fileUrl,
        status: 'PENDING',
      },
      select: { id: true, docType: true, last4: true, status: true, createdAt: true },
    });

    return doc;
  }

  /** Lists a user's own KYC docs — never exposes decrypted values. */
  async listForUser(userId: string) {
    return prisma.kycDocument.findMany({
      where: { userId },
      select: {
        id: true,
        docType: true,
        last4: true,
        status: true,
        rejectionReason: true,
        createdAt: true,
      },
    });
  }

  /** Admin-only: decrypts a single document for manual verification. */
  async revealForAdmin(docId: string) {
    const doc = await prisma.kycDocument.findUnique({ where: { id: docId } });
    if (!doc) throw ApiError.notFound('KYC document not found');

    const decrypted = decryptKycValue({
      encryptedValue: doc.encryptedValue,
      iv: doc.iv,
      authTag: doc.authTag,
    });

    return { id: doc.id, docType: doc.docType, value: decrypted, status: doc.status };
  }

  async review(docId: string, adminId: string, status: 'VERIFIED' | 'REJECTED', reason?: string) {
    const doc = await prisma.kycDocument.update({
      where: { id: docId },
      data: {
        status,
        verifiedBy: adminId,
        verifiedAt: new Date(),
        rejectionReason: status === 'REJECTED' ? reason : null,
      },
    });

    // If all mandatory docs (Aadhaar + PAN) for a worker are verified, flip worker profile KYC status.
    if (status === 'VERIFIED') {
      const mandatoryTypes = ['AADHAAR', 'PAN'];
      const verifiedDocs = await prisma.kycDocument.findMany({
        where: { userId: doc.userId, docType: { in: mandatoryTypes }, status: 'VERIFIED' },
      });
      if (verifiedDocs.length >= mandatoryTypes.length) {
        await prisma.workerProfile.updateMany({
          where: { userId: doc.userId },
          data: { kycStatus: 'VERIFIED' },
        });
      }
    }

    return doc;
  }
}

export const kycService = new KycService();
