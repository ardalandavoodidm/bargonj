import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Inject,
  Injectable,
  Logger,
  Module,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MediaKind, MediaVisibility, Prisma, StorageDriverType } from '@prisma/client';
import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';
import type { Request, Response } from 'express';
import * as fs from 'node:fs/promises';
import { createReadStream, existsSync, statSync } from 'node:fs';
import * as path from 'node:path';
import {
  isRecordInTenant,
  resolveReadTenantId,
  resolveSafeSort,
  resolveWriteTenantId,
} from '../../common/cms/content-workflow.utils';
import {
  AuthenticatedPrincipal,
  CurrentUser,
  Public,
  Roles,
} from '../../common/decorators/auth.decorators';
import { buildPaginationMeta, PaginationQueryDto } from '../../common/dto/pagination.dto';
import type { ValidatedEnv } from '../../common/env/env.schema';
import {
  createSignedMediaToken,
  detectFileSignature,
  generateSafeStorageKey,
  generateThumbnailKey,
  resolveSafeStoragePath,
  sanitizeFolderName,
  sanitizeOriginalFilename,
  sha256Buffer,
  verifySignedMediaToken,
} from '../../common/storage/file-security.utils';
import { PrismaService } from '../../infrastructure/prisma/prisma.module';

export const STORAGE_DRIVER = 'BARGONJ_STORAGE_DRIVER';

export interface StorageDriverAdapter {
  readonly driverType: StorageDriverType;
  putObject(storageKey: string, data: Buffer, mimeType: string): Promise<void>;
  getObjectStream(
    storageKey: string,
    range?: { start: number; end: number },
  ): Promise<{ stream: NodeJS.ReadableStream; totalSize: number }>;
  deleteObject(storageKey: string): Promise<void>;
}

/**
 * Local VPS Filesystem Storage Driver with strict path.resolve + path.sep confinement.
 */
@Injectable()
export class LocalVpsStorageDriver implements StorageDriverAdapter {
  readonly driverType: StorageDriverType = StorageDriverType.local_vps;
  private readonly rootDir: string;

  constructor(private readonly config: ConfigService<ValidatedEnv, true>) {
    this.rootDir = path.resolve(this.config.get('STORAGE_ROOT_DIR', { infer: true }));
  }

  private safePath(storageKey: string): string {
    return resolveSafeStoragePath(this.rootDir, storageKey);
  }

  async putObject(storageKey: string, data: Buffer): Promise<void> {
    const filePath = this.safePath(storageKey);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, data, { mode: 0o640 });
  }

  async getObjectStream(
    storageKey: string,
    range?: { start: number; end: number },
  ): Promise<{ stream: NodeJS.ReadableStream; totalSize: number }> {
    const filePath = this.safePath(storageKey);
    if (!existsSync(filePath)) {
      throw new NotFoundException('فایل روی فضای ذخیره‌سازی یافت نشد.');
    }
    const stat = statSync(filePath);
    const stream = range
      ? createReadStream(filePath, { start: range.start, end: range.end })
      : createReadStream(filePath);
    return { stream, totalSize: stat.size };
  }

  async deleteObject(storageKey: string): Promise<void> {
    const filePath = this.safePath(storageKey);
    await fs.unlink(filePath).catch((err: NodeJS.ErrnoException) => {
      if (err.code !== 'ENOENT') throw err;
    });
  }
}

class MediaQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(MediaKind)
  kind?: MediaKind;

  @IsOptional()
  @IsEnum(MediaVisibility)
  visibility?: MediaVisibility;

  @IsOptional()
  @IsString()
  folder?: string;

  @IsOptional()
  @IsUUID()
  companyId?: string;

  @IsOptional()
  @IsString()
  unusedOnly?: string;
}

class CreateSignedUrlDto {
  @IsOptional()
  @IsInt()
  @Min(30)
  @Max(3600)
  expiresInSeconds?: number;

  @IsOptional()
  @IsEnum(['original', 'thumb'])
  variant?: 'original' | 'thumb';
}

interface SharpLike {
  (input: Buffer): {
    rotate(): {
      metadata(): Promise<{ width?: number; height?: number }>;
      resize(opts: { width: number; withoutEnlargement?: boolean; fit?: string }): {
        webp(opts: { quality: number }): { toBuffer(): Promise<Buffer> };
      };
      webp(opts: { quality: number }): { toBuffer(): Promise<Buffer> };
    };
  };
}

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<ValidatedEnv, true>,
    @Inject(STORAGE_DRIVER) private readonly driver: StorageDriverAdapter,
  ) {}

  private getSigningSecret(): string {
    return this.config.get('STORAGE_SIGNING_SECRET', { infer: true });
  }

  private getSizeLimitBytes(kind: MediaKind): number {
    if (kind === MediaKind.image) {
      return this.config.get('STORAGE_MAX_IMAGE_MB', { infer: true }) * 1024 * 1024;
    }
    if (kind === MediaKind.video) {
      return this.config.get('STORAGE_MAX_VIDEO_MB', { infer: true }) * 1024 * 1024;
    }
    return this.config.get('STORAGE_MAX_DOC_MB', { infer: true }) * 1024 * 1024;
  }

  private async tryLoadSharp(): Promise<SharpLike | null> {
    try {
      const mod = await import('sharp');
      return (mod.default ?? mod) as unknown as SharpLike;
    } catch {
      this.logger.warn('sharp is not available in this runtime; storing validated original image.');
      return null;
    }
  }

  async uploadFile(params: {
    buffer: Buffer;
    originalName: string;
    declaredMime: string;
    folder?: string;
    visibility?: MediaVisibility;
    companyId?: string;
    actor: AuthenticatedPrincipal;
  }) {
    const tenant = resolveWriteTenantId(params.actor, params.companyId);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);

    // 1. Magic-byte signature check (blocks spoofed MIME & SVG/HTML/JS/EXE)
    const detected = detectFileSignature(params.buffer, params.originalName);
    if (!detected.ok) {
      throw new BadRequestException(detected.reason);
    }

    const kind = detected.fileType.kind as MediaKind;
    const maxBytes = this.getSizeLimitBytes(kind);
    if (params.buffer.length > maxBytes) {
      throw new BadRequestException(
        `حجم فایل از حد مجاز (${Math.round(maxBytes / (1024 * 1024))} مگابایت) بیشتر است.`,
      );
    }

    const folder = sanitizeFolderName(params.folder);
    const safeName = sanitizeOriginalFilename(params.originalName);
    let finalBuffer = params.buffer;
    let finalMime = detected.fileType.mime;
    let finalExt = detected.fileType.extension;
    let isOptimizedWebp = false;
    let width: number | null = null;
    let height: number | null = null;
    let thumbBuffer: Buffer | null = null;

    // 2. Optimize images to WebP and produce 400px thumbnail when sharp is available
    if (kind === MediaKind.image) {
      const sharpFn = await this.tryLoadSharp();
      if (sharpFn) {
        try {
          const meta = await sharpFn(params.buffer).rotate().metadata();
          width = meta.width ?? null;
          height = meta.height ?? null;

          finalBuffer = await sharpFn(params.buffer)
            .rotate()
            .resize({ width: 1920, withoutEnlargement: true })
            .webp({ quality: 82 })
            .toBuffer();
          finalMime = 'image/webp';
          finalExt = 'webp';
          isOptimizedWebp = true;

          thumbBuffer = await sharpFn(params.buffer)
            .rotate()
            .resize({ width: 400, withoutEnlargement: true })
            .webp({ quality: 75 })
            .toBuffer();
        } catch (err) {
          this.logger.warn(
            `Image optimization skipped: ${err instanceof Error ? err.message : 'unknown error'}`,
          );
        }
      }
    }

    const storageKey = generateSafeStorageKey(folder, finalExt);
    const thumbnailKey = thumbBuffer ? generateThumbnailKey(storageKey) : null;
    const checksum = sha256Buffer(finalBuffer);

    await this.driver.putObject(storageKey, finalBuffer, finalMime);
    if (thumbBuffer && thumbnailKey) {
      await this.driver.putObject(thumbnailKey, thumbBuffer, 'image/webp');
    }

    try {
      const asset = await this.prisma.$transaction(async (tx) => {
        const created = await tx.mediaAsset.create({
          data: {
            companyId: tenant.companyId,
            ownerUserId: params.actor.userId,
            storageDriver: this.driver.driverType,
            storageKey,
            thumbnailKey,
            originalName: safeName,
            mimeType: finalMime,
            detectedMime: detected.fileType.mime,
            extension: finalExt,
            kind,
            visibility: params.visibility ?? MediaVisibility.public_tenant,
            sizeBytes: finalBuffer.length,
            width,
            height,
            sha256Checksum: checksum,
            isOptimizedWebp,
            folder,
          },
        });

        await tx.activityLog.create({
          data: {
            companyId: tenant.companyId,
            actorUserId: params.actor.userId,
            action: 'UPLOAD_MEDIA',
            entityType: 'MediaAsset',
            entityId: created.id,
            summary: `فایل ${created.originalName} (${created.kind}, ${Math.round(created.sizeBytes / 1024)}KB) بارگذاری شد`,
          },
        });
        return created;
      });

      return {
        ...asset,
        downloadUrl: `/api/v1/storage/assets/${asset.id}/download`,
        thumbnailUrl: asset.thumbnailKey
          ? `/api/v1/storage/assets/${asset.id}/download?variant=thumb`
          : null,
      };
    } catch (err) {
      // Roll back written disk/object files if DB transaction fails
      await this.driver.deleteObject(storageKey).catch(() => undefined);
      if (thumbnailKey) await this.driver.deleteObject(thumbnailKey).catch(() => undefined);
      throw err;
    }
  }

  async listAssets(query: MediaQueryDto, actor: AuthenticatedPrincipal) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 24;
    const tenant = resolveReadTenantId(actor, query.companyId);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);

    const where: Prisma.MediaAssetWhereInput = {
      deletedAt: null,
      ...(tenant.companyId ? { companyId: tenant.companyId } : {}),
      ...(query.kind ? { kind: query.kind } : {}),
      ...(query.visibility ? { visibility: query.visibility } : {}),
      ...(query.folder ? { folder: sanitizeFolderName(query.folder) } : {}),
      ...(query.unusedOnly === 'true' ? { referenceCount: 0 } : {}),
      ...(query.search
        ? { originalName: { contains: query.search, mode: 'insensitive' } }
        : {}),
    };

    const orderBy = resolveSafeSort({
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
      allowedFields: ['createdAt', 'sizeBytes', 'originalName', 'referenceCount'],
      defaultField: 'createdAt',
    });

    const [items, total] = await this.prisma.$transaction([
      this.prisma.mediaAsset.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy,
      }),
      this.prisma.mediaAsset.count({ where }),
    ]);

    return {
      items: items.map((a) => ({
        ...a,
        downloadUrl: `/api/v1/storage/assets/${a.id}/download`,
        thumbnailUrl: a.thumbnailKey
          ? `/api/v1/storage/assets/${a.id}/download?variant=thumb`
          : null,
      })),
      pagination: buildPaginationMeta(page, pageSize, total),
    };
  }

  async createSignedDownloadUrl(
    assetId: string,
    dto: CreateSignedUrlDto,
    actor: AuthenticatedPrincipal,
  ) {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id: assetId, deletedAt: null },
    });
    if (!asset) throw new NotFoundException('فایل یافت نشد.');
    if (!isRecordInTenant(actor, asset.companyId)) {
      throw new ForbiddenException('دسترسی به فایل شرکت دیگر مجاز نیست.');
    }
    if (
      asset.visibility === MediaVisibility.confidential &&
      actor.role === 'employee' &&
      asset.ownerUserId !== actor.userId
    ) {
      throw new ForbiddenException('دسترسی به فایل محرمانه مجاز نیست.');
    }

    const { token, expiresAt } = createSignedMediaToken({
      assetId: asset.id,
      companyId: asset.companyId,
      expiresInSeconds: dto.expiresInSeconds ?? 300,
      secret: this.getSigningSecret(),
      variant: dto.variant ?? 'original',
    });

    return {
      url: `/api/v1/storage/signed/${encodeURIComponent(token)}`,
      expiresAt: new Date(expiresAt * 1000).toISOString(),
    };
  }

  async streamAsset(params: {
    assetId: string;
    variant: 'original' | 'thumb';
    req: Request;
    res: Response;
    actor?: AuthenticatedPrincipal;
    verifiedToken?: boolean;
  }) {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id: params.assetId, deletedAt: null },
    });
    if (!asset) throw new NotFoundException('فایل درخواستی یافت نشد.');

    if (!params.verifiedToken) {
      if (!params.actor) throw new ForbiddenException('احراز هویت برای دانلود الزامی است.');
      if (!isRecordInTenant(params.actor, asset.companyId)) {
        throw new ForbiddenException('دسترسی به فایل شرکت دیگر مجاز نیست.');
      }
      if (
        asset.visibility === MediaVisibility.confidential &&
        params.actor.role === 'employee' &&
        asset.ownerUserId !== params.actor.userId
      ) {
        throw new ForbiddenException('دسترسی به فایل محرمانه مجاز نیست.');
      }
    }

    const key =
      params.variant === 'thumb' && asset.thumbnailKey ? asset.thumbnailKey : asset.storageKey;
    const contentType =
      params.variant === 'thumb' && asset.thumbnailKey ? 'image/webp' : asset.mimeType;

    // Security headers preventing MIME sniffing and active inline rendering for documents
    params.res.setHeader('X-Content-Type-Options', 'nosniff');
    params.res.setHeader('Content-Type', contentType);
    const isMedia = asset.kind === MediaKind.image || asset.kind === MediaKind.video;
    const disposition =
      asset.visibility === MediaVisibility.confidential || !isMedia ? 'attachment' : 'inline';
    params.res.setHeader(
      'Content-Disposition',
      `${disposition}; filename="${encodeURIComponent(asset.originalName)}"`,
    );
    params.res.setHeader(
      'Cache-Control',
      asset.visibility === MediaVisibility.confidential
        ? 'private, no-store'
        : 'private, max-age=3600',
    );

    const rangeHeader = params.req.headers.range;
    if (rangeHeader && asset.kind === MediaKind.video) {
      const { totalSize } = await this.driver.getObjectStream(key);
      const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader);
      if (match) {
        const start = match[1] ? parseInt(match[1], 10) : 0;
        const end = match[2] ? Math.min(parseInt(match[2], 10), totalSize - 1) : totalSize - 1;
        if (start <= end && start < totalSize) {
          const { stream } = await this.driver.getObjectStream(key, { start, end });
          params.res.status(206);
          params.res.setHeader('Accept-Ranges', 'bytes');
          params.res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
          params.res.setHeader('Content-Length', String(end - start + 1));
          stream.pipe(params.res);
          return;
        }
      }
    }

    const { stream, totalSize } = await this.driver.getObjectStream(key);
    params.res.setHeader('Accept-Ranges', asset.kind === MediaKind.video ? 'bytes' : 'none');
    params.res.setHeader('Content-Length', String(totalSize));
    stream.pipe(params.res);
  }

  async streamBySignedToken(token: string, req: Request, res: Response) {
    const verified = verifySignedMediaToken(token, this.getSigningSecret());
    if (!verified.ok) {
      throw new ForbiddenException('لینک دانلود امضاشده نامعتبر یا منقضی شده است.');
    }
    await this.streamAsset({
      assetId: verified.assetId,
      variant: verified.variant,
      req,
      res,
      verifiedToken: true,
    });
  }

  async deleteAsset(assetId: string, actor: AuthenticatedPrincipal, force = false) {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id: assetId, deletedAt: null },
    });
    if (!asset) throw new NotFoundException('فایل یافت نشد.');
    if (!isRecordInTenant(actor, asset.companyId)) {
      throw new ForbiddenException('حذف فایل شرکت دیگر مجاز نیست.');
    }
    if (asset.referenceCount > 0 && !force) {
      throw new ConflictException(
        `این فایل در ${asset.referenceCount} رکورد فعال استفاده شده و قابل حذف نیست.`,
      );
    }

    await this.driver.deleteObject(asset.storageKey);
    if (asset.thumbnailKey) await this.driver.deleteObject(asset.thumbnailKey);

    await this.prisma.$transaction(async (tx) => {
      await tx.mediaAsset.update({
        where: { id: assetId },
        data: { deletedAt: new Date() },
      });
      await tx.activityLog.create({
        data: {
          companyId: asset.companyId,
          actorUserId: actor.userId,
          action: 'DELETE_MEDIA',
          entityType: 'MediaAsset',
          entityId: assetId,
          summary: `فایل ${asset.originalName} حذف شد`,
        },
      });
    });

    return { id: assetId, deleted: true };
  }

  async cleanupOrphanAssets(olderThanHours: number, actor: AuthenticatedPrincipal) {
    const tenant = resolveReadTenantId(actor);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);

    const cutoff = new Date(Date.now() - Math.max(1, olderThanHours) * 3600_000);
    const orphans = await this.prisma.mediaAsset.findMany({
      where: {
        deletedAt: null,
        referenceCount: 0,
        createdAt: { lt: cutoff },
        ...(tenant.companyId ? { companyId: tenant.companyId } : {}),
      },
      take: 100,
    });

    let deletedCount = 0;
    for (const orphan of orphans) {
      await this.driver.deleteObject(orphan.storageKey).catch(() => undefined);
      if (orphan.thumbnailKey) {
        await this.driver.deleteObject(orphan.thumbnailKey).catch(() => undefined);
      }
      await this.prisma.mediaAsset.update({
        where: { id: orphan.id },
        data: { deletedAt: new Date() },
      });
      deletedCount += 1;
    }

    await this.prisma.activityLog.create({
      data: {
        companyId: tenant.companyId ?? null,
        actorUserId: actor.userId,
        action: 'CLEANUP_ORPHAN_MEDIA',
        entityType: 'MediaAsset',
        entityId: actor.userId,
        summary: `${deletedCount} فایل بلااستفاده پاک‌سازی شد`,
      },
    });

    return { deletedCount, scannedCount: orphans.length };
  }
}

@ApiTags('Storage & Media')
@Controller('storage')
export class StorageController {
  constructor(private readonly storageService: StorageService) {}

  @Post('upload')
  @ApiBearerAuth()
  @Roles('super_admin', 'org_admin', 'content_manager', 'approver', 'training_manager')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 160 * 1024 * 1024 } }))
  @ApiOperation({ summary: 'Upload file with magic-byte verification, WebP optimization, and thumbnailing' })
  upload(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body('folder') folder: string | undefined,
    @Body('visibility') visibility: MediaVisibility | undefined,
    @Body('companyId') companyId: string | undefined,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    if (!file) throw new BadRequestException('هیچ فایلی ارسال نشده است.');
    return this.storageService.uploadFile({
      buffer: file.buffer,
      originalName: file.originalname,
      declaredMime: file.mimetype,
      folder,
      visibility,
      companyId,
      actor,
    });
  }

  @Get('assets')
  @ApiBearerAuth()
  @Roles('super_admin', 'org_admin', 'content_manager', 'approver', 'training_manager')
  @ApiOperation({ summary: 'List tenant-scoped media library with pagination, filters, and sort' })
  listAssets(@Query() query: MediaQueryDto, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.storageService.listAssets(query, actor);
  }

  @Post('assets/:id/signed-url')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Generate short-lived HMAC signed URL for confidential download' })
  createSignedUrl(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateSignedUrlDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.storageService.createSignedDownloadUrl(id, dto, actor);
  }

  @Get('assets/:id/download')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Authenticated download / video Range stream with nosniff & access checks' })
  async download(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('variant') variant: 'original' | 'thumb' | undefined,
    @Req() req: Request,
    @Res() res: Response,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    await this.storageService.streamAsset({
      assetId: id,
      variant: variant === 'thumb' ? 'thumb' : 'original',
      req,
      res,
      actor,
    });
  }

  @Get('signed/:token')
  @Public()
  @ApiOperation({ summary: 'Download confidential asset via short-lived HMAC signed token' })
  async downloadSigned(@Param('token') token: string, @Req() req: Request, @Res() res: Response) {
    await this.storageService.streamBySignedToken(token, req, res);
  }

  @Delete('assets/:id')
  @ApiBearerAuth()
  @Roles('super_admin', 'org_admin', 'content_manager', 'approver')
  @ApiOperation({ summary: 'Delete unused media asset from storage and database' })
  deleteAsset(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.storageService.deleteAsset(id, actor, false);
  }

  @Post('orphans/cleanup')
  @ApiBearerAuth()
  @Roles('super_admin', 'org_admin')
  @ApiOperation({ summary: 'Delete unused orphan media assets older than threshold hours' })
  cleanupOrphans(
    @Body('olderThanHours') olderThanHours: number | undefined,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.storageService.cleanupOrphanAssets(olderThanHours ?? 24, actor);
  }
}

@Module({
  controllers: [StorageController],
  providers: [
    LocalVpsStorageDriver,
    {
      provide: STORAGE_DRIVER,
      useExisting: LocalVpsStorageDriver,
    },
    StorageService,
  ],
  exports: [StorageService],
})
export class StorageModule {}
