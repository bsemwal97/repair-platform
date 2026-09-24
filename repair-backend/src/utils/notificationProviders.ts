import { logger } from './logger';

/**
 * Provider abstraction so swapping Twilio <-> MSG91, or adding a real email
 * provider (SES/SendGrid/SMTP), only touches this file.
 *
 * In development (no credentials set), OTPs are logged to the console/log
 * file instead of actually being sent — this keeps local dev free and fast.
 */

interface SmsProvider {
  send(phone: string, message: string): Promise<void>;
}

interface EmailProvider {
  send(email: string, subject: string, message: string): Promise<void>;
}

class ConsoleSmsProvider implements SmsProvider {
  async send(phone: string, message: string): Promise<void> {
    logger.info(`[DEV SMS] To: ${phone} | ${message}`);
  }
}

class ConsoleEmailProvider implements EmailProvider {
  async send(email: string, subject: string, message: string): Promise<void> {
    logger.info(`[DEV EMAIL] To: ${email} | Subject: ${subject} | ${message}`);
  }
}

/**
 * TODO (production): replace with real Twilio/MSG91 client, e.g.:
 *
 * import twilio from 'twilio';
 * const client = twilio(env.TWILIO_SID, env.TWILIO_AUTH_TOKEN);
 * await client.messages.create({ to: phone, from: env.TWILIO_FROM, body: message });
 *
 * or MSG91's REST API via axios/fetch with env.MSG91_AUTH_KEY.
 */
export const smsProvider: SmsProvider = new ConsoleSmsProvider();
export const emailProvider: EmailProvider = new ConsoleEmailProvider();

interface PushProvider {
  send(userId: string, title: string, body: string): Promise<void>;
}

class ConsolePushProvider implements PushProvider {
  async send(userId: string, title: string, body: string): Promise<void> {
    logger.info(`[DEV PUSH] To user ${userId} | ${title}: ${body}`);
  }
}

/**
 * TODO (production): replace with real Firebase Cloud Messaging client, e.g.:
 *
 * import admin from 'firebase-admin';
 * await admin.messaging().send({ token: deviceToken, notification: { title, body } });
 */
export const pushProvider: PushProvider = new ConsolePushProvider();

class ConsoleCallProvider {
  async place(phone: string, context: string): Promise<void> {
    logger.info(`[DEV CALL] Would place an automated/IVR call to ${phone} | Context: ${context}`);
  }
}

/**
 * TODO (production): replace with Twilio Voice / MSG91 Voice API for
 * automated "Everything OK?" outbound calls at Escalation Level 3.
 */
export const callProvider = new ConsoleCallProvider();

