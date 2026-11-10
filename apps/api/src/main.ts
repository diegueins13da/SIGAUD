import 'reflect-metadata';
import { createApp } from './app.factory.js';
import { createLogger } from './common/logger.js';
import { loadConfig } from './config/config.js';

async function bootstrap(): Promise<void> {
  const config = loadConfig();
  const logger = createLogger(config.logLevel);
  const app = await createApp(config, logger);
  app.enableShutdownHooks();
  await app.listen(config.port, config.host);
  logger.info({ mode: config.mode, port: config.port }, 'SIGAUD started');
}

bootstrap().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
