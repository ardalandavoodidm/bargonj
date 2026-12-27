import {
  Controller,
  ForbiddenException,
  Get,
  Header,
  Injectable,
  Module,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { IsOptional, IsString, IsUUID } from 'class-validator';
import ExcelJS from 'exceljs';
import { resolveReadTenantId } from '../../common/cms/content-workflow.utils';
import {
  AuthenticatedPrincipal,
  CurrentUser,
  Roles,
} from '../../common/decorators/auth.decorators';
import { buildPaginationMeta, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { buildAnalyticsKpiSummary } from '../../common/phase5/learning-social.utils';
import { buildSafeCsvBuffer, neutralizeCsvCell } from '../../common/transfer/csv-transfer.utils';
import { PrismaService } from '../../infrastructure/prisma/prisma.module';

class AnalyticsFilterDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  companyId?: string;

  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsString()
  dateFrom?: string;

  @IsOptional()
  @IsString()
  dateTo?: string;
}

class AnalyticsExportQueryDto extends AnalyticsFilterDto {
  @IsOptional()
  @IsString()
  format?: string;
}

function parseDateRange(dateFrom?: string, dateTo?: string): { gte?: Date; lte?: Date } {
  const range: { gte?: Date; lte?: Date } = {};
  if (dateFrom) {
    const d = new Date(dateFrom);
    if (!Number.isNaN(d.getTime())) range.gte = d;
  }
  if (dateTo) {
    const d = new Date(dateTo);
    if (!Number.isNaN(d.getTime())) range.lte = d;
  }
  return range;
}

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboard(filter: AnalyticsFilterDto, actor: AuthenticatedPrincipal) {
    const tenant = resolveReadTenantId(actor, filter.companyId);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);
    const dateRange = parseDateRange(filter.dateFrom, filter.dateTo);
    const hasDateRange = Boolean(dateRange.gte || dateRange.lte);

    const userWhere = {
      isActive: true,
      ...(tenant.companyId ? { companyId: tenant.companyId } : {}),
      ...(filter.branchId ? { branchId: filter.branchId } : {}),
      ...(filter.department ? { department: filter.department } : {}),
    };

    const [
      totalActiveEmployees,
      participatingUsers,
      sessions,
      knowledgeAll,
      coinCredits,
      coinDebits,
      activeCompetitions,
      activeDuels,
      branchBreakdown,
    ] = await this.prisma.$transaction([
      this.prisma.user.count({ where: userWhere }),
      this.prisma.gameSession.findMany({
        where: {
          user: userWhere,
          ...(hasDateRange ? { startedAt: dateRange } : {}),
        },
        distinct: ['userId'],
        select: { userId: true },
      }),
      this.prisma.gameSession.findMany({
        where: {
          user: userWhere,
          ...(hasDateRange ? { startedAt: dateRange } : {}),
        },
        select: {
          totalQuestions: true,
          correctAnswers: true,
          accuracyPercent: true,
          status: true,
        },
      }),
      this.prisma.userProductKnowledge.findMany({
        where: { user: userWhere },
        select: { masteryLevel: true, questionsAnswered: true, accuracyPercent: true },
      }),
      this.prisma.coinTransaction.aggregate({
        where: {
          user: userWhere,
          amount: { gt: 0 },
          ...(hasDateRange ? { createdAt: dateRange } : {}),
        },
        _sum: { amount: true },
      }),
      this.prisma.coinTransaction.aggregate({
        where: {
          user: userWhere,
          amount: { lt: 0 },
          ...(hasDateRange ? { createdAt: dateRange } : {}),
        },
        _sum: { amount: true },
      }),
      this.prisma.competition.count({
        where: {
          status: 'active',
          ...(tenant.companyId ? { companyId: tenant.companyId } : {}),
        },
      }),
      this.prisma.duel.count({
        where: {
          status: 'active',
          ...(tenant.companyId ? { companyId: tenant.companyId } : {}),
        },
      }),
      this.prisma.user.groupBy({
        by: ['department'],
        orderBy: { department: 'asc' },
        where: userWhere,
        _count: { id: true },
      }),
    ]);

    const completedSessions = sessions.filter((s) => s.status === 'COMPLETED');
    const passedSessions = completedSessions.filter((s) => s.accuracyPercent >= 70);
    const totalQuestionsAnswered = sessions.reduce((acc, s) => acc + s.totalQuestions, 0);
    const totalCorrectAnswers = sessions.reduce((acc, s) => acc + s.correctAnswers, 0);
    const masteredRecords = knowledgeAll.filter((k) => k.masteryLevel === 'mastered').length;
    const weakTopicsCount = knowledgeAll.filter(
      (k) => k.questionsAnswered >= 2 && k.accuracyPercent < 70,
    ).length;

    const coinsEarned = coinCredits._sum.amount ?? 0;
    const coinsSpent = Math.abs(coinDebits._sum.amount ?? 0);

    const kpis = buildAnalyticsKpiSummary({
      totalActiveEmployees,
      participatingEmployees: participatingUsers.length,
      totalKnowledgeRecords: knowledgeAll.length,
      masteredRecords,
      totalQuizSessions: completedSessions.length,
      passedQuizSessions: passedSessions.length,
      totalQuestionsAnswered,
      totalCorrectAnswers,
      weakTopicsCount,
      coinsEarned,
      coinsSpent,
    });

    return {
      kpiDefinitions: {
        participationRatePercent: 'درصد کارکنان فعال دارای حداقل یک نشست بازی در بازه انتخابی',
        masteryRatePercent: 'درصد رکوردهای محصولی دارای تسلط واقعی (مطالعه + حداقل ۴ سؤال + دقت ۸۵٪ + ۲ تلاش)',
        quizPassRatePercent: 'درصد نشست‌های تکمیل‌شده با دقت حداقل ۷۰٪',
        netCoinCirculation: 'مجموع سولی‌کوین‌های اعطاشده منهای سولی‌کوین‌های خرج‌شده',
      },
      totals: {
        totalActiveEmployees,
        participatingEmployees: participatingUsers.length,
        totalQuizSessions: completedSessions.length,
        coinsEarned,
        coinsSpent,
        activeCompetitions,
        activeDuels,
      },
      kpis,
      departments: branchBreakdown.map((d) => {
        // Prisma groupBy's generic type is broader than this selected result.
        // Fail explicitly instead of silently reporting an incorrect employee count.
        if (typeof d._count !== 'object' || typeof d._count.id !== 'number') {
          throw new Error('Department aggregation did not return the requested employee count.');
        }
        return { department: d.department, employees: d._count.id };
      }),
    };
  }

  async getEmployeesReport(filter: AnalyticsFilterDto, actor: AuthenticatedPrincipal) {
    const tenant = resolveReadTenantId(actor, filter.companyId);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);
    const page = filter.page ?? 1;
    const pageSize = Math.min(100, filter.pageSize ?? 20);

    const where = {
      isActive: true,
      ...(tenant.companyId ? { companyId: tenant.companyId } : {}),
      ...(filter.branchId ? { branchId: filter.branchId } : {}),
      ...(filter.department ? { department: filter.department } : {}),
      ...(filter.search
        ? {
            OR: [
              { displayName: { contains: filter.search, mode: 'insensitive' as const } },
              { employeeCode: { contains: filter.search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const [users, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { displayName: 'asc' },
        select: {
          id: true,
          employeeCode: true,
          displayName: true,
          department: true,
          branchId: true,
          learningProgress: {
            select: {
              totalXp: true,
              level: true,
              coinBalance: true,
              currentStreak: true,
              questionsAnswered: true,
              correctAnswers: true,
              lastActiveDate: true,
            },
          },
          _count: {
            select: {
              productKnowledge: { where: { masteryLevel: 'mastered' } },
              pathEnrollments: { where: { status: 'completed' } },
            },
          },
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items: users.map((u) => {
        const lp = u.learningProgress;
        const answered = lp?.questionsAnswered ?? 0;
        const correct = lp?.correctAnswers ?? 0;
        return {
          userId: u.id,
          employeeCode: u.employeeCode ?? '',
          displayName: u.displayName,
          department: u.department,
          branchId: u.branchId ?? '',
          level: lp?.level ?? 1,
          totalXp: lp?.totalXp ?? 0,
          coinBalance: lp?.coinBalance ?? 0,
          currentStreak: lp?.currentStreak ?? 0,
          accuracyPercent: answered > 0 ? Math.round((correct / answered) * 100) : 0,
          masteredProductsCount: u._count.productKnowledge,
          completedPathsCount: u._count.pathEnrollments,
          lastActiveDate: lp?.lastActiveDate ?? '',
        };
      }),
      pagination: buildPaginationMeta(page, pageSize, total),
    };
  }

  async getWeakTopics(filter: AnalyticsFilterDto, actor: AuthenticatedPrincipal) {
    const tenant = resolveReadTenantId(actor, filter.companyId);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);

    const rows = await this.prisma.userProductKnowledge.findMany({
      where: {
        questionsAnswered: { gte: 2 },
        accuracyPercent: { lt: 70 },
        user: {
          isActive: true,
          ...(tenant.companyId ? { companyId: tenant.companyId } : {}),
          ...(filter.branchId ? { branchId: filter.branchId } : {}),
          ...(filter.department ? { department: filter.department } : {}),
        },
      },
      select: {
        productId: true,
        accuracyPercent: true,
        questionsAnswered: true,
      },
    });

    const grouped = new Map<string, { learners: number; sumAcc: number; totalQ: number }>();
    for (const r of rows) {
      const prev = grouped.get(r.productId) ?? { learners: 0, sumAcc: 0, totalQ: 0 };
      prev.learners += 1;
      prev.sumAcc += r.accuracyPercent;
      prev.totalQ += r.questionsAnswered;
      grouped.set(r.productId, prev);
    }

    const productIds = Array.from(grouped.keys());
    const products = productIds.length
      ? await this.prisma.product.findMany({
          where: { id: { in: productIds } },
          select: { id: true, nameFa: true, brand: true },
        })
      : [];
    const productMap = new Map(products.map((p) => [p.id, p]));

    return Array.from(grouped.entries())
      .map(([productId, stat]) => ({
        productId,
        nameFa: productMap.get(productId)?.nameFa ?? 'محصول نامشخص',
        brand: productMap.get(productId)?.brand ?? '',
        weakLearnersCount: stat.learners,
        avgAccuracyPercent: Math.round(stat.sumAcc / stat.learners),
        totalAttempts: stat.totalQ,
      }))
      .sort((a, b) => a.avgAccuracyPercent - b.avgAccuracyPercent)
      .slice(0, 30);
  }

  async exportEmployeesReport(
    query: AnalyticsExportQueryDto,
    actor: AuthenticatedPrincipal,
  ): Promise<{ buffer: Buffer; mimeType: string; filename: string }> {
    const data = await this.getEmployeesReport(
      { ...query, page: 1, pageSize: 5000 },
      actor,
    );
    const headers = [
      'employeeCode',
      'displayName',
      'department',
      'level',
      'totalXp',
      'coinBalance',
      'currentStreak',
      'accuracyPercent',
      'masteredProductsCount',
      'completedPathsCount',
      'lastActiveDate',
    ];
    const rows = data.items.map((item) => ({
      employeeCode: item.employeeCode,
      displayName: item.displayName,
      department: item.department,
      level: item.level,
      totalXp: item.totalXp,
      coinBalance: item.coinBalance,
      currentStreak: item.currentStreak,
      accuracyPercent: item.accuracyPercent,
      masteredProductsCount: item.masteredProductsCount,
      completedPathsCount: item.completedPathsCount,
      lastActiveDate: item.lastActiveDate,
    }));

    const format = (query.format ?? 'csv').toLowerCase();
    if (format === 'xlsx') {
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Bargonj Analytics');
      sheet.columns = headers.map((h) => ({ header: h, key: h, width: 18 }));
      for (const row of rows) {
        const sanitizedRow: Record<string, unknown> = {};
        for (const h of headers) {
          const val = (row as Record<string, unknown>)[h];
          sanitizedRow[h] =
            typeof val === 'string' && /^[=+\-@\t\r]/.test(val) ? neutralizeCsvCell(val) : val;
        }
        sheet.addRow(sanitizedRow);
      }
      const arrBuf = await workbook.xlsx.writeBuffer();
      return {
        buffer: Buffer.from(arrBuf),
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename: `bargonj-analytics-${new Date().toISOString().slice(0, 10)}.xlsx`,
      };
    }

    return {
      buffer: buildSafeCsvBuffer(headers, rows),
      mimeType: 'text/csv; charset=utf-8',
      filename: `bargonj-analytics-${new Date().toISOString().slice(0, 10)}.csv`,
    };
  }
}

@ApiTags('Analytics')
@ApiBearerAuth()
@Roles('super_admin', 'org_admin', 'training_manager', 'approver')
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Get RBAC & tenant-scoped learning and gamification KPI dashboard' })
  getDashboard(
    @Query() query: AnalyticsFilterDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.analyticsService.getDashboard(query, actor);
  }

  @Get('employees')
  @ApiOperation({ summary: 'Get paginated employee learning analytics report' })
  getEmployees(
    @Query() query: AnalyticsFilterDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.analyticsService.getEmployeesReport(query, actor);
  }

  @Get('weak-topics')
  @ApiOperation({ summary: 'Get weak product topics across employees' })
  getWeakTopics(
    @Query() query: AnalyticsFilterDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.analyticsService.getWeakTopics(query, actor);
  }

  @Get('export')
  @ApiOperation({ summary: 'Export RBAC-scoped analytics report as CSV or Excel (formula-safe)' })
  @ApiQuery({ name: 'format', required: false, enum: ['csv', 'xlsx'] })
  @Header('X-Content-Type-Options', 'nosniff')
  async exportReport(
    @Query() query: AnalyticsExportQueryDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Res() res: Response,
  ) {
    const file = await this.analyticsService.exportEmployeesReport(query, actor);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(file.buffer);
  }
}

@Module({
  controllers: [AnalyticsController],
  providers: [AnalyticsService],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
