import { Controller, Get, Injectable, Module, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/auth.decorators';
import type { ValidatedEnv } from '../../common/env/env.schema';
import { PrismaService } from '../../infrastructure/prisma/prisma.module';
import { RedisService } from '../../infrastructure/redis/redis.module';

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly config: ConfigService<ValidatedEnv, true>,
  ) {}

  async getStatus() {
    const [database, redis] = await Promise.all([
      this.prisma.checkHealth(),
      this.redis.checkHealth(),
    ]);

    const status: 'ok' | 'degraded' | 'error' =
      database.status === 'down'
        ? 'error'
        : redis.status === 'down'
          ? 'degraded'
          : 'ok';

    return {
      status,
      environment: this.config.get('NODE_ENV', { infer: true }),
      uptimeSeconds: Math.floor(process.uptime()),
      version: '1.0.0',
      services: {
        database,
        redis,
        queue: { status: redis.status },
      },
    };
  }
}

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Full service readiness and dependency status' })
  async getHealth() {
    const payload = await this.healthService.getStatus();
    if (payload.status !== 'ok') {
      throw new ServiceUnavailableException('سرویس پایگاه داده یا Redis در دسترس نیست.');
    }
    return payload;
  }

  @Public()
  @Get('live')
  @ApiOperation({ summary: 'Liveness probe for container orchestration' })
  getLiveness() {
    return { status: 'ok', uptimeSeconds: Math.floor(process.uptime()) };
  }

  @Public()
  @Get('ready')
  @ApiOperation({ summary: 'Readiness probe checking PostgreSQL and Redis' })
  async getReadiness() {
    return this.getHealth();
  }
}

@Module({
  controllers: [HealthController],
  providers: [HealthService],
})
export class HealthModule {}
