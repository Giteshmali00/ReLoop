import { logger } from '../config/logger.ts';
import { storageAdapter } from '../integrations/storage.ts';
import { OutboxJobModel } from '../models/index.ts';

let timer: NodeJS.Timeout | null = null;
let processing = false;

export async function processDueOutboxJobs(limit = 20): Promise<number> {
  if (processing) return 0;
  processing = true;
  let processedCount = 0;

  try {
    const now = new Date();
    for (let i = 0; i < limit; i += 1) {
      const job = await OutboxJobModel.findOneAndUpdate(
        { status: 'pending', nextAttemptAt: { $lte: now } },
        { $set: { status: 'processing', updatedAt: new Date() } },
        { sort: { nextAttemptAt: 1 }, returnDocument: 'after' }
      );
      if (!job) break;

      try {
        if (job.jobType === 'purge_verification_image') {
          const storageKey = job.payload?.storageKey;
          if (storageKey) {
            await storageAdapter.deleteObject('private', storageKey);
          }
        } else if (job.jobType === 'cleanup_orphan_media') {
          const storageKey = job.payload?.storageKey;
          if (storageKey) {
            await storageAdapter.deleteObject('public', storageKey);
          }
        }

        job.status = 'completed';
        job.updatedAt = new Date();
        await job.save();
        processedCount += 1;
        logger.info('outbox.job_completed', {
          jobId: job.id,
          tenantId: job.tenantId,
          jobType: job.jobType,
        });
      } catch (err) {
        const attempts = job.attempts + 1;
        const exhausted = attempts >= job.maxAttempts;
        const backoffMs = Math.min(60_000, 1000 * 2 ** attempts);
        job.attempts = attempts;
        job.status = exhausted ? 'dead_letter' : 'pending';
        job.nextAttemptAt = new Date(Date.now() + backoffMs);
        job.lastError = err instanceof Error ? err.message : String(err);
        job.updatedAt = new Date();
        await job.save();
        logger.error('outbox.job_failed', {
          jobId: job.id,
          tenantId: job.tenantId,
          jobType: job.jobType,
          attempts,
          deadLetter: exhausted,
        });
      }
    }
  } finally {
    processing = false;
  }

  return processedCount;
}

export function startOutboxWorker(intervalMs = 5000): void {
  if (timer) return;
  timer = setInterval(() => {
    void processDueOutboxJobs().catch((err) => {
      logger.error('outbox.worker_tick_error', {
        errMessage: err instanceof Error ? err.message : String(err),
      });
    });
  }, intervalMs);
  timer.unref();
}

export function stopOutboxWorker(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
