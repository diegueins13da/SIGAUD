import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Logger } from 'pino';
import { AppModule } from './app.module.js';
import { PinoNestLogger } from './common/logger.js';
import type { AppConfig } from './config/config.js';

const REQUEST_ID_PATTERN = /^[\w-]{8,64}$/;

export async function createApp(
  config: AppConfig,
  logger: Logger,
): Promise<NestFastifyApplication> {
  const adapter = new FastifyAdapter({
    loggerInstance: logger,
    genReqId: (req: IncomingMessage) => {
      const incoming = req.headers['x-request-id'];
      return typeof incoming === 'string' && REQUEST_ID_PATTERN.test(incoming)
        ? incoming
        : randomUUID();
    },
  });
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule.register(config),
    adapter,
    { logger: new PinoNestLogger(logger) },
  );
  app.setGlobalPrefix('api/v1', { exclude: ['health'] });
  app
    .getHttpAdapter()
    .getInstance()
    .addHook('onSend', (req, reply, _payload, done) => {
      void reply.header('x-request-id', req.id);
      done();
    });
  return app;
}
