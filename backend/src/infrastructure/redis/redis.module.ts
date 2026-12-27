import { Global, Injectable, Logger, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import type { ValidatedEnv } from '../../common/env/env.schema';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private readonly prefix: string;
  private client: Redis;

  constructor(private readonly config: ConfigService<ValidatedEnv, true>) {
    this.prefix = config.get('REDIS_KEY_PREFIX', { infer: true });
    this.client = new Redis(config.get('REDIS_URL', { infer: true }), {
      lazyConnect: true,
      maxRetriesPerRequest: 3,
      enableReadyCheck: true,
    });
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.client.connect();
      this.logger.log('Redis connection established.');
    } catch (error) {
      const nodeEnv = this.config.get('NODE_ENV', { infer: true });
      const msg = error instanceof Error ? error.message : String(error);
      if (nodeEnv === 'staging' || nodeEnv === 'production') {
        throw error;
      }
      this.logger.warn(`Redis unavailable in development (${msg}). Cache checks will report down.`);
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client.status !== 'end') {
      await this.client.quit().catch(() => undefined);
    }
  }

  private namespacedKey(key: string): string {
    return `${this.prefix}:${key}`;
  }

  async getJson<T>(key: string): Promise<T | null> {
    try {
      const raw = await this.client.get(this.namespacedKey(key));
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  async setJson(key: string, value: unknown, ttlSeconds = 120): Promise<void> {
    try {
      await this.client.set(this.namespacedKey(key), JSON.stringify(value), 'EX', ttlSeconds);
    } catch (error) {
      this.logger.warn(`Redis setJson failed for ${key}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async del(key: string): Promise<void> {
    try {
      await this.client.del(this.namespacedKey(key));
    } catch {
      // Cache invalidation failure is logged without breaking primary DB write.
    }
  }

  async invalidatePrefix(prefixSegment: string): Promise<number> {
    let deleted = 0;
    let cursor = '0';
    const match = `${this.prefix}:${prefixSegment}*`;
    try {
      do {
        const [nextCursor, keys] = await this.client.scan(cursor, 'MATCH', match, 'COUNT', 100);
        cursor = nextCursor;
        if (keys.length > 0) {
          deleted += await this.client.del(...keys);
        }
      } while (cursor !== '0');
    } catch (error) {
      this.logger.warn(
        `Redis invalidatePrefix failed for ${prefixSegment}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    return deleted;
  }

  async acquireLock(lockKey: string, token: string, ttlMs = 15_000): Promise<boolean> {
    try {
      const result = await this.client.set(this.namespacedKey(`lock:${lockKey}`), token, 'PX', ttlMs, 'NX');
      return result === 'OK';
    } catch {
      return false;
    }
  }

  async releaseLock(lockKey: string, token: string): Promise<void> {
    const releaseScript =
      "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end";
    try {
      await this.client.eval(releaseScript, 1, this.namespacedKey(`lock:${lockKey}`), token);
    } catch {
      // Safe expiry via TTL guarantees eventual lock release.
    }
  }

  async checkHealth(): Promise<{ status: 'up' | 'down'; latencyMs: number }> {
    const startedAt = Date.now();
    try {
      const pong = await this.client.ping();
      return { status: pong === 'PONG' ? 'up' : 'down', latencyMs: Date.now() - startedAt };
    } catch {
      return { status: 'down', latencyMs: Date.now() - startedAt };
    }
  }
}

@Global()
@Module({
  providers: [RedisService],
  exports: [RedisService],
})
export class RedisModule {}
