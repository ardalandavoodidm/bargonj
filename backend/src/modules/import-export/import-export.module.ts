import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ContentStatus,
  ImportExportFormat,
  ImportExportStatus,
  ImportExportType,
  Prisma,
  QuestionDifficulty,
  QuestionType,
} from '@prisma/client';
import type { Response } from 'express';
import {
  resolveReadTenantId,
  resolveWriteTenantId,
} from '../../common/cms/content-workflow.utils';
import {
  AuthenticatedPrincipal,
  CurrentUser,
  Roles,
} from '../../common/decorators/auth.decorators';
import {
  buildSafeCsvBuffer,
  neutralizeCsvCell,
  parseCsvText,
  RowValidationError,
  validateProductImportRow,
  validateQuestionImportRow,
} from '../../common/transfer/csv-transfer.utils';
import { PrismaService } from '../../infrastructure/prisma/prisma.module';

type SupportedEntity = 'products' | 'questions';

const PRODUCT_HEADERS = [
  'nameFa',
  'nameEn',
  'categorySlug',
  'brand',
  'sku',
  'shortDescription',
  'summary',
  'contentSource',
  'contentStatus',
] as const;

const QUESTION_HEADERS = [
  'productKey',
  'questionType',
  'difficulty',
  'prompt',
  'explanation',
  'contentSource',
  'points',
  'contentStatus',
] as const;

@Injectable()
export class ImportExportService {
  constructor(private readonly prisma: PrismaService) {}

  private async loadRowsFromSpreadsheet(
    buffer: Buffer,
    originalName: string,
  ): Promise<{ format: ImportExportFormat; rows: Record<string, string>[] }> {
    const lower = originalName.toLowerCase();
    if (lower.endsWith('.csv')) {
      const parsed = parseCsvText(buffer.toString('utf8'), 1000);
      return { format: ImportExportFormat.csv, rows: parsed.rows };
    }
    if (lower.endsWith('.xlsx')) {
      const ExcelJS = await import('exceljs');
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
      const sheet = workbook.worksheets[0];
      if (!sheet) return { format: ImportExportFormat.xlsx, rows: [] };
      const headers: string[] = [];
      const rows: Record<string, string>[] = [];
      sheet.eachRow({ includeEmpty: false }, (row, rowIndex) => {
        if (rowIndex === 1) {
          row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
            headers[colNumber - 1] = String(cell.value ?? '').trim();
          });
        } else if (rows.length < 1000) {
          const obj: Record<string, string> = {};
          headers.forEach((h, idx) => {
            if (!h) return;
            obj[h] = String(row.getCell(idx + 1).value ?? '').trim();
          });
          if (Object.values(obj).some((v) => v.length > 0)) rows.push(obj);
        }
      });
      return { format: ImportExportFormat.xlsx, rows };
    }
    throw new BadRequestException('فقط فرمت‌های CSV و XLSX پشتیبانی می‌شوند.');
  }

  async importProducts(
    file: Express.Multer.File,
    companyIdQuery: string | undefined,
    actor: AuthenticatedPrincipal,
  ) {
    const tenant = resolveWriteTenantId(actor, companyIdQuery);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);

    const { format, rows } = await this.loadRowsFromSpreadsheet(file.buffer, file.originalname);
    if (rows.length === 0) throw new BadRequestException('فایل ورودی هیچ ردیف داده‌ای ندارد.');

    const categories = await this.prisma.productCategory.findMany({
      where: tenant.companyId ? { companyId: tenant.companyId } : {},
      select: { id: true, slug: true },
    });
    const catMap = new Map(categories.map((c) => [c.slug, c.id]));
    const catSlugs = new Set(catMap.keys());

    const errors: RowValidationError[] = [];
    let successRows = 0;

    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      const rowNumber = i + 2;
      const rowErrors = validateProductImportRow(row, rowNumber, catSlugs);
      if (rowErrors.length > 0) {
        errors.push(...rowErrors);
        continue;
      }

      try {
        const categoryId = catMap.get(row.categorySlug.trim())!;
        const slug = `${row.nameFa.trim().toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, '-')}-${Date.now().toString(36)}-${i}`;
        await this.prisma.$transaction(async (tx) => {
          const created = await tx.product.create({
            data: {
              companyId: tenant.companyId,
              categoryId,
              slug,
              nameFa: row.nameFa.trim(),
              nameEn: row.nameEn?.trim() || null,
              brand: row.brand.trim(),
              sku: row.sku?.trim() || null,
              shortDescription: row.shortDescription?.trim() || null,
              summary: row.summary.trim(),
              contentSource: row.contentSource?.trim() || null,
              sourceVerified: false,
              // Imported records always land safely in Draft.
              contentStatus: ContentStatus.Draft,
              versionNumber: 1,
              createdByUserId: actor.userId,
              updatedByUserId: actor.userId,
            },
          });
          await tx.contentVersion.create({
            data: {
              companyId: tenant.companyId,
              entityType: 'Product',
              entityId: created.id,
              productId: created.id,
              versionNumber: 1,
              action: 'IMPORTED',
              statusAfter: ContentStatus.Draft,
              changeNote: `ورود گروهی (${format.toUpperCase()})`,
              snapshot: created as unknown as Prisma.InputJsonValue,
              authorUserId: actor.userId,
            },
          });
        });
        successRows += 1;
      } catch (err) {
        errors.push({
          rowNumber,
          field: 'record',
          message: err instanceof Error ? err.message : 'خطای ثبت ردیف در پایگاه داده.',
        });
      }
    }

    const status =
      errors.length === 0
        ? ImportExportStatus.completed
        : successRows > 0
          ? ImportExportStatus.completed_with_errors
          : ImportExportStatus.failed;

    const job = await this.prisma.importExportJob.create({
      data: {
        companyId: tenant.companyId,
        actorUserId: actor.userId,
        jobType: ImportExportType.import,
        format,
        entityType: 'Product',
        status,
        totalRows: rows.length,
        successRows,
        errorRows: errors.length,
        errorReport: errors as unknown as Prisma.InputJsonValue,
        completedAt: new Date(),
      },
    });

    await this.prisma.activityLog.create({
      data: {
        companyId: tenant.companyId,
        actorUserId: actor.userId,
        action: 'BULK_IMPORT_PRODUCTS',
        entityType: 'ImportExportJob',
        entityId: job.id,
        summary: `ورود گروهی محصولات: موفق ${successRows}، خطا ${errors.length}`,
      },
    });

    return job;
  }

  async importQuestions(
    file: Express.Multer.File,
    companyIdQuery: string | undefined,
    actor: AuthenticatedPrincipal,
  ) {
    const tenant = resolveWriteTenantId(actor, companyIdQuery);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);

    const { format, rows } = await this.loadRowsFromSpreadsheet(file.buffer, file.originalname);
    if (rows.length === 0) throw new BadRequestException('فایل ورودی هیچ ردیف داده‌ای ندارد.');

    const products = await this.prisma.product.findMany({
      where: { isArchived: false, ...(tenant.companyId ? { companyId: tenant.companyId } : {}) },
      select: { id: true, sku: true },
    });
    const lookup = new Map<string, string>();
    for (const p of products) {
      lookup.set(p.id, p.id);
      if (p.sku) lookup.set(p.sku, p.id);
    }
    const validKeys = new Set(lookup.keys());

    const errors: RowValidationError[] = [];
    let successRows = 0;

    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      const rowNumber = i + 2;
      const rowErrors = validateQuestionImportRow(row, rowNumber, validKeys);
      if (rowErrors.length > 0) {
        errors.push(...rowErrors);
        continue;
      }

      try {
        const productId = lookup.get(row.productKey.trim())!;
        await this.prisma.$transaction(async (tx) => {
          const created = await tx.question.create({
            data: {
              companyId: tenant.companyId,
              productId,
              questionType: row.questionType as QuestionType,
              difficulty: row.difficulty as QuestionDifficulty,
              prompt: row.prompt.trim(),
              explanation: row.explanation?.trim() || null,
              contentSource: row.contentSource?.trim() || null,
              sourceVerified: false,
              points: Number(row.points) > 0 ? Math.min(100, Number(row.points)) : 10,
              payload: { options: [], imported: true } as Prisma.InputJsonValue,
              contentStatus: ContentStatus.Draft,
              versionNumber: 1,
              createdByUserId: actor.userId,
              updatedByUserId: actor.userId,
            },
          });
          await tx.contentVersion.create({
            data: {
              companyId: tenant.companyId,
              entityType: 'Question',
              entityId: created.id,
              questionId: created.id,
              versionNumber: 1,
              action: 'IMPORTED',
              statusAfter: ContentStatus.Draft,
              changeNote: `ورود گروهی (${format.toUpperCase()})`,
              snapshot: created as unknown as Prisma.InputJsonValue,
              authorUserId: actor.userId,
            },
          });
        });
        successRows += 1;
      } catch (err) {
        errors.push({
          rowNumber,
          field: 'record',
          message: err instanceof Error ? err.message : 'خطای ثبت سؤال.',
        });
      }
    }

    const status =
      errors.length === 0
        ? ImportExportStatus.completed
        : successRows > 0
          ? ImportExportStatus.completed_with_errors
          : ImportExportStatus.failed;

    const job = await this.prisma.importExportJob.create({
      data: {
        companyId: tenant.companyId,
        actorUserId: actor.userId,
        jobType: ImportExportType.import,
        format,
        entityType: 'Question',
        status,
        totalRows: rows.length,
        successRows,
        errorRows: errors.length,
        errorReport: errors as unknown as Prisma.InputJsonValue,
        completedAt: new Date(),
      },
    });

    await this.prisma.activityLog.create({
      data: {
        companyId: tenant.companyId,
        actorUserId: actor.userId,
        action: 'BULK_IMPORT_QUESTIONS',
        entityType: 'ImportExportJob',
        entityId: job.id,
        summary: `ورود گروهی سؤالات: موفق ${successRows}، خطا ${errors.length}`,
      },
    });

    return job;
  }

  async exportEntity(
    entity: SupportedEntity,
    format: 'csv' | 'xlsx',
    companyIdQuery: string | undefined,
    actor: AuthenticatedPrincipal,
    res: Response,
  ) {
    const tenant = resolveReadTenantId(actor, companyIdQuery);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);

    let headers: readonly string[];
    let rows: Record<string, unknown>[];

    if (entity === 'products') {
      headers = PRODUCT_HEADERS;
      const items = await this.prisma.product.findMany({
        where: tenant.companyId ? { companyId: tenant.companyId } : {},
        include: { category: { select: { slug: true } } },
        take: 5000,
        orderBy: { updatedAt: 'desc' },
      });
      rows = items.map((p) => ({
        nameFa: p.nameFa,
        nameEn: p.nameEn ?? '',
        categorySlug: p.category.slug,
        brand: p.brand,
        sku: p.sku ?? '',
        shortDescription: p.shortDescription ?? '',
        summary: p.summary,
        contentSource: p.contentSource ?? '',
        contentStatus: p.contentStatus,
      }));
    } else {
      headers = QUESTION_HEADERS;
      const items = await this.prisma.question.findMany({
        where: tenant.companyId ? { companyId: tenant.companyId } : {},
        include: { product: { select: { sku: true, id: true } } },
        take: 5000,
        orderBy: { updatedAt: 'desc' },
      });
      rows = items.map((q) => ({
        productKey: q.product.sku ?? q.product.id,
        questionType: q.questionType,
        difficulty: q.difficulty,
        prompt: q.prompt,
        explanation: q.explanation ?? '',
        contentSource: q.contentSource ?? '',
        points: q.points,
        contentStatus: q.contentStatus,
      }));
    }

    await this.prisma.importExportJob.create({
      data: {
        companyId: tenant.companyId ?? null,
        actorUserId: actor.userId,
        jobType: ImportExportType.export,
        format: format === 'xlsx' ? ImportExportFormat.xlsx : ImportExportFormat.csv,
        entityType: entity,
        status: ImportExportStatus.completed,
        totalRows: rows.length,
        successRows: rows.length,
        errorRows: 0,
        completedAt: new Date(),
      },
    });

    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (format === 'xlsx') {
      const ExcelJS = await import('exceljs');
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet(entity);
      sheet.addRow([...headers]);
      for (const row of rows) {
        sheet.addRow(headers.map((h) => neutralizeCsvCell(row[h]).replace(/^"/, '').replace(/"$/, '')));
      }
      const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.setHeader('Content-Disposition', `attachment; filename="bargonj-${entity}.xlsx"`);
      res.send(buffer);
      return;
    }

    const csv = buildSafeCsvBuffer(headers, rows);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="bargonj-${entity}.csv"`);
    res.send(csv);
  }

  async listJobs(companyIdQuery: string | undefined, actor: AuthenticatedPrincipal) {
    const tenant = resolveReadTenantId(actor, companyIdQuery);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);
    return this.prisma.importExportJob.findMany({
      where: tenant.companyId ? { companyId: tenant.companyId } : {},
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }
}

@ApiTags('CMS Import / Export')
@ApiBearerAuth()
@Controller('cms-transfer')
export class ImportExportController {
  constructor(private readonly service: ImportExportService) {}

  @Post('products/import')
  @Roles('super_admin', 'org_admin', 'content_manager')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  @ApiOperation({ summary: 'Bulk import products from CSV or Excel (XLSX) with row validation report' })
  importProducts(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Query('companyId') companyId: string | undefined,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    if (!file) throw new BadRequestException('فایل CSV یا XLSX انتخاب نشده است.');
    return this.service.importProducts(file, companyId, actor);
  }

  @Post('questions/import')
  @Roles('super_admin', 'org_admin', 'content_manager')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  @ApiOperation({ summary: 'Bulk import questions from CSV or Excel (XLSX) validating product links' })
  importQuestions(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Query('companyId') companyId: string | undefined,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    if (!file) throw new BadRequestException('فایل CSV یا XLSX انتخاب نشده است.');
    return this.service.importQuestions(file, companyId, actor);
  }

  @Get('products/export')
  @Roles('super_admin', 'org_admin', 'content_manager', 'approver')
  exportProducts(
    @Query('format') format: 'csv' | 'xlsx' | undefined,
    @Query('companyId') companyId: string | undefined,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Res() res: Response,
  ) {
    return this.service.exportEntity('products', format === 'xlsx' ? 'xlsx' : 'csv', companyId, actor, res);
  }

  @Get('questions/export')
  @Roles('super_admin', 'org_admin', 'content_manager', 'approver')
  exportQuestions(
    @Query('format') format: 'csv' | 'xlsx' | undefined,
    @Query('companyId') companyId: string | undefined,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Res() res: Response,
  ) {
    return this.service.exportEntity('questions', format === 'xlsx' ? 'xlsx' : 'csv', companyId, actor, res);
  }

  @Get('jobs')
  @Roles('super_admin', 'org_admin', 'content_manager', 'approver')
  listJobs(
    @Query('companyId') companyId: string | undefined,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.service.listJobs(companyId, actor);
  }
}

@Module({
  controllers: [ImportExportController],
  providers: [ImportExportService],
})
export class ImportExportModule {}
