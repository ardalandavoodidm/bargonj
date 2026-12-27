import { Controller, Get, Injectable, Module } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/auth.decorators';
import { PrismaService } from '../../infrastructure/prisma/prisma.module';

@Injectable()
export class MigrationService {
  constructor(private readonly prisma: PrismaService) {}

  async listReports() {
    return this.prisma.migrationReport.findMany({
      orderBy: { startedAt: 'desc' },
      take: 30,
    });
  }
}

@ApiTags('Migration')
@ApiBearerAuth()
@Controller('migration')
export class MigrationController {
  constructor(private readonly migrationService: MigrationService) {}

  @Get('reports')
  @Roles('super_admin')
  @ApiOperation({ summary: 'List immutable Firebase-to-PostgreSQL migration reports' })
  listReports() {
    return this.migrationService.listReports();
  }
}

@Module({
  controllers: [MigrationController],
  providers: [MigrationService],
})
export class MigrationModule {}
