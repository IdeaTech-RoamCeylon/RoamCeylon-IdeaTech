import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
} from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit() {
    await this.connectWithRetry();

    // Auto-reconnect middleware: if any query fails with P1001 (DB unreachable),
    // reconnect and retry once. This handles the Nhost free-tier DB going to sleep.
    this.$use(async (params, next) => {
      try {
        return (await next(params)) as unknown;
      } catch (error: unknown) {
        if (
          error !== null &&
          typeof error === 'object' &&
          'code' in error &&
          (error.code === 'P1001' || error.code === 'P1017')
        ) {
          this.logger.warn(
            `DB connection lost (${error.code as string}) during ${params.model as string}.${params.action as string} — reconnecting…`,
          );
          await this.$disconnect().catch(() => undefined);
          await this.connectWithRetry(5, 2000);
          return (await next(params)) as unknown;
        }
        throw error;
      }
    });
  }

  /**
   * Retries the DB connection with exponential backoff.
   * Nhost free-tier databases go to sleep and need a few seconds to wake up.
   * This prevents a single failed $connect() from crashing the whole server.
   */
  private async connectWithRetry(maxAttempts = 10, delayMs = 3000) {
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        await this.$connect();
        this.logger.log('Connected to PostgreSQL via Prisma');
        return;
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        const code =
          err !== null && typeof err === 'object' && 'code' in err
            ? ` (${String((err as { code?: unknown }).code)})`
            : '';
        this.logger.warn(
          `DB connection attempt ${attempt}/${maxAttempts} failed${code}: ${message}. Retrying in ${delayMs / 1000}s…`,
        );
        if (attempt === maxAttempts) {
          this.logger.error(
            'Could not connect to the database after all retries. The server will continue running and retry on next request.',
          );
          // Do NOT re-throw — let the server start and serve requests that don't need the DB
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        // Exponential backoff capped at 15 s
        delayMs = Math.min(delayMs * 1.5, 15_000);
      }
    }
  }

  /**
   * Reconnects on demand (called before DB operations when the connection may
   * have been lost while the free-tier database was asleep).
   */
  async ensureConnected() {
    try {
      await this.$queryRaw`SELECT 1`;
    } catch {
      this.logger.warn('DB ping failed — attempting to reconnect…');
      await this.$disconnect().catch(() => undefined);
      await this.connectWithRetry(5, 2000);
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
