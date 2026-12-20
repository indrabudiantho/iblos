import 'dotenv/config';
import { buildApp } from './app.js';

const PORT = Number(process.env.PORT ?? 3001);
const HOST = process.env.HOST ?? '0.0.0.0';

async function start(): Promise<void> {
  const app = await buildApp();
  try {
    await app.listen({ port: PORT, host: HOST });
    app.log.info(`IBLOS backend listening on http://${HOST}:${PORT}`);
  } catch (err) {
    app.log.error(err, 'Failed to start IBLOS backend');
    process.exit(1);
  }
}

void start();
