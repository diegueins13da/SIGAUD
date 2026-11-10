import { Inject, Injectable, Optional } from '@nestjs/common';
import type { HealthCheckResult, HealthResponse } from '@sigaud/shared';
import { APP_CONFIG } from '../config/config.token.js';
import type { AppConfig } from '../config/config.js';
import { APP_VERSION } from '../version.js';

export const HEALTH_CHECKS = Symbol('HEALTH_CHECKS');

export interface HealthCheck {
  readonly name: string;
  run(): Promise<HealthCheckResult>;
}

@Injectable()
export class HealthService {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Optional() @Inject(HEALTH_CHECKS) private readonly checks: HealthCheck[] = [],
  ) {}

  async check(): Promise<HealthResponse> {
    const entries = await Promise.all(
      this.checks.map(async (c): Promise<[string, HealthCheckResult]> => {
        try {
          return [c.name, await c.run()];
        } catch (error) {
          return [
            c.name,
            { status: 'down', detail: error instanceof Error ? error.message : 'error' },
          ];
        }
      }),
    );
    const checks = Object.fromEntries(entries);
    const degraded = Object.values(checks).some((c) => c.status === 'down');
    return {
      status: degraded ? 'degraded' : 'ok',
      version: APP_VERSION,
      mode: this.config.mode,
      checks,
    };
  }
}
