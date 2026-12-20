import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import {
  serializerCompiler,
  validatorCompiler,
} from 'fastify-type-provider-zod';
import { loggerOptions } from './lib/logger.js';
import { problemDetailsErrorHandler } from './lib/problem-details.js';
import { authRoutes } from './routes/auth.routes.js';
import { rbacRoutes } from './routes/rbac.routes.js';
import { kurPmiRoutes } from './routes/kur-pmi.routes.js';
import { productRoutes } from './routes/product.routes.js';
import { simulationRoutes } from './routes/simulation.routes.js';

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: loggerOptions,
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.setErrorHandler(problemDetailsErrorHandler);

  await app.register(cors, {
    origin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
    credentials: true,
  });

  const jwtSecret = process.env.JWT_SECRET ?? 'dev-insecure-jwt-secret-change-in-prod';
  await app.register(jwt, {
    secret: jwtSecret,
    sign: { algorithm: 'HS256' },
    verify: { algorithms: ['HS256'] },
  });

  app.get('/health', async () => ({
    status: 'ok',
    service: 'iblos-backend',
    timestamp: new Date().toISOString(),
  }));

  await app.register(authRoutes);
  await app.register(rbacRoutes);
  await app.register(kurPmiRoutes);
  await app.register(productRoutes);
  await app.register(simulationRoutes);

  return app;
}
