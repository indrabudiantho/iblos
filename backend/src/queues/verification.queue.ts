import { Queue } from 'bullmq';
import { Redis } from 'ioredis';

export const VERIFICATION_QUEUE_NAME = 'kur-pmi-verification';

export interface SlikCheckJobPayload {
  loanApplicationId: string;
  migrantWorkerId: string;
  applicationNumber: string;
}

export interface Siskop2miVerifyJobPayload {
  loanApplicationId: string;
  migrantWorkerId: string;
  siskop2miId: string;
}

export type VerificationJobData = SlikCheckJobPayload | Siskop2miVerifyJobPayload;

function createRedisConnection(): Redis {
  const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6380';
  return new Redis(redisUrl, {
    maxRetriesPerRequest: null,
    lazyConnect: true,
  });
}

let queueInstance: Queue<VerificationJobData> | null = null;

export function getVerificationQueue(): Queue<VerificationJobData> {
  if (!queueInstance) {
    queueInstance = new Queue<VerificationJobData>(VERIFICATION_QUEUE_NAME, {
      connection: createRedisConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
        removeOnComplete: { count: 500 },
        removeOnFail: { count: 1000 },
      },
    });
  }
  return queueInstance;
}

export async function enqueueVerificationJobs(params: {
  loanApplicationId: string;
  migrantWorkerId: string;
  applicationNumber: string;
  siskop2miId: string;
}): Promise<{ slikJobId: string; siskop2miJobId: string }> {
  const queue = getVerificationQueue();
  const slikJobId = `slik-${params.loanApplicationId}`;
  const siskop2miJobId = `siskop2mi-${params.loanApplicationId}`;

  await queue.add(
    'slik-ojk-check',
    {
      loanApplicationId: params.loanApplicationId,
      migrantWorkerId: params.migrantWorkerId,
      applicationNumber: params.applicationNumber,
    },
    { jobId: slikJobId },
  );

  await queue.add(
    'siskop2mi-verify',
    {
      loanApplicationId: params.loanApplicationId,
      migrantWorkerId: params.migrantWorkerId,
      siskop2miId: params.siskop2miId,
    },
    { jobId: siskop2miJobId },
  );

  return { slikJobId, siskop2miJobId };
}
