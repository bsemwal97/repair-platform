import { createApp } from './app';
import { env } from './config/env';
import { logger } from './utils/logger';
import { prisma } from './config/database';
import { initQueues, closeQueues } from './queues';
import { closeCacheClient } from './utils/cache';
import { initSocketIO, closeSocketIO } from './realtime/socket';

const app = createApp();

const server = app.listen(env.PORT, () => {
  logger.info(`🚀 Repair backend listening on port ${env.PORT} [${env.NODE_ENV}]`);
});

initSocketIO(server);

// Fire-and-forget: the API is fully functional whether or not this succeeds.
initQueues().catch((err) => logger.warn('initQueues failed unexpectedly', { error: err?.message }));

async function shutdown(signal: string) {
  logger.info(`${signal} received. Shutting down gracefully...`);
  server.close(async () => {
    // Order: stop accepting new work (queues, sockets) before tearing down
    // the DB connection they might still be using, then the cache connection last.
    await closeQueues().catch((err) => logger.warn('closeQueues failed during shutdown', { error: err?.message }));
    await closeSocketIO().catch((err) => logger.warn('closeSocketIO failed during shutdown', { error: err?.message }));
    await prisma.$disconnect();
    await closeCacheClient().catch((err) => logger.warn('closeCacheClient failed during shutdown', { error: err?.message }));
    logger.info('Server closed, all connections released. Bye 👋');
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled Rejection', { reason });
});
