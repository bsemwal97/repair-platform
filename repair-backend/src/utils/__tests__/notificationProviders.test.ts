import { smsProvider, emailProvider, pushProvider, callProvider } from '../notificationProviders';
import { logger } from '../logger';

jest.mock('../logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

describe('notificationProviders (dev console stubs)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('smsProvider', () => {
    it('logs the phone number and message', async () => {
      await smsProvider.send('9876543210', 'Your OTP is 123456');

      expect(logger.info).toHaveBeenCalledWith(
        expect.stringContaining('9876543210')
      );
      expect(logger.info).toHaveBeenCalledWith(
        expect.stringContaining('Your OTP is 123456')
      );
    });

    it('resolves without throwing', async () => {
      await expect(smsProvider.send('9876543210', 'test')).resolves.toBeUndefined();
    });
  });

  describe('emailProvider', () => {
    it('logs the recipient, subject, and message', async () => {
      await emailProvider.send('user@example.com', 'Welcome', 'Thanks for signing up');

      const loggedLine = (logger.info as jest.Mock).mock.calls[0][0];
      expect(loggedLine).toContain('user@example.com');
      expect(loggedLine).toContain('Welcome');
      expect(loggedLine).toContain('Thanks for signing up');
    });
  });

  describe('pushProvider', () => {
    it('logs the target user id, title, and body', async () => {
      await pushProvider.send('user-123', 'Everything OK?', 'Please respond');

      const loggedLine = (logger.info as jest.Mock).mock.calls[0][0];
      expect(loggedLine).toContain('user-123');
      expect(loggedLine).toContain('Everything OK?');
      expect(loggedLine).toContain('Please respond');
    });
  });

  describe('callProvider', () => {
    it('logs the phone number and context for the automated call', async () => {
      await callProvider.place('9876543210', 'Safety check-in escalation');

      const loggedLine = (logger.info as jest.Mock).mock.calls[0][0];
      expect(loggedLine).toContain('9876543210');
      expect(loggedLine).toContain('Safety check-in escalation');
    });
  });
});
