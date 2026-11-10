import { DynamicModule, Module } from '@nestjs/common';
import type { AppConfig } from './config/config.js';
import { APP_CONFIG } from './config/config.token.js';
import { HealthModule } from './health/health.module.js';

@Module({})
export class AppModule {
  static register(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      global: true,
      imports: [HealthModule],
      providers: [{ provide: APP_CONFIG, useValue: config }],
      exports: [APP_CONFIG],
    };
  }
}
