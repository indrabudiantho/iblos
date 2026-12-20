import { createHmac } from 'node:crypto';

export async function notifyIbbptLoanCreated(application: {
  id: string;
  status: string;
  [key: string]: unknown;
}) {
  const secret = process.env.IBBPT_WEBHOOK_SECRET ?? 'webhuksecret';
  const url = process.env.IBBPT_WEBHOOK_URL ?? 'http://127.0.0.1:3000/api/events';

  const body = JSON.stringify({
    entityType: 'LoanApplication',
    entityId: application.id,
    eventType: 'CREATED',
    data: { status: application.status },
  });

  const signature = createHmac('sha256', secret).update(body, 'utf8').digest('hex');

  await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Webhook-Signature': `sha256=${signature}`,
    },
    body,
  });
}
