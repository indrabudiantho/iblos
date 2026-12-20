import { Worker, type Job } from 'bullmq';
import { Redis } from 'ioredis';
import { logger } from '../lib/logger.js';
import {
  VERIFICATION_QUEUE_NAME,
  type Siskop2miVerifyJobPayload,
  type SlikCheckJobPayload,
  type VerificationJobData,
} from '../queues/verification.queue.js';

export function startVerificationWorker(): Worker<VerificationJobData> {
  const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6380';
  const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });

  const worker = new Worker<VerificationJobData>(
    VERIFICATION_QUEUE_NAME,
    async (job: Job<VerificationJobData>) => {
      if (job.name === 'slik-ojk-check') {
        const payload = job.data as SlikCheckJobPayload;
        logger.info(
          {
            jobId: job.id,
            loanApplicationId: payload.loanApplicationId,
            applicationNumber: payload.applicationNumber,
          },
          'Executing asynchronous SLIK OJK credit bureau inquiry',
        );
        // Vendor adapter boundary for SLIK OJK integration
        return {
          status: 'DISPATCHED',
          provider: 'SLIK_OJK',
          loanApplicationId: payload.loanApplicationId,
        };
      }

      if (job.name === 'siskop2mi-verify') {
        const payload = job.data as Siskop2miVerifyJobPayload;
        logger.info(
          {
            jobId: job.id,
            loanApplicationId: payload.loanApplicationId,
            siskop2miId: payload.siskop2miId,
          },
          'Executing asynchronous SISKOP2MI BP2MI regulatory verification',
        );
        // Vendor adapter boundary for SISKOP2MI BP2MI integration
        return {
          status: 'DISPATCHED',
          provider: 'SISKOP2MI_BP2MI',
          siskop2miId: payload.siskop2miId,
        };
      }

      logger.warn({ jobId: job.id, jobName: job.name }, 'Unknown verification job type');
      return { status: 'IGNORED' };
    },
    { connection, concurrency: 5 },
  );

  worker.on('failed', (job, err) => {
    logger.error(
      { jobId: job?.id, jobName: job?.name, err: err.message },
      'KUR PMI verification worker job failed',
    );
  });

  return worker;
}
