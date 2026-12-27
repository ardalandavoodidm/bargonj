import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ContentStatus, Prisma } from '@prisma/client';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  evaluateContentTransition,
  isRecordInTenant,
  resolveReadTenantId,
  resolveSafeSort,
  resolveStatusAfterContentEdit,
  resolveWriteTenantId,
  WorkflowStatus,
} from '../../common/cms/content-workflow.utils';
import {
  AuthenticatedPrincipal,
  CurrentUser,
  Roles,
} from '../../common/decorators/auth.decorators';
import { buildPaginationMeta, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../infrastructure/prisma/prisma.module';
import { RedisService } from '../../infrastructure/redis/redis.module';

class ProductQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  categorySlug?: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsUUID()
  brandId?: string;

  @IsOptional()
  @IsUUID()
  companyId?: string;

  @IsOptional()
  @IsEnum(ContentStatus)
  status?: ContentStatus;

  @IsOptional()
  @IsString()
  includeArchived?: string;
}

class UpsertCategoryDto {
  @IsOptional()
  @IsUUID()
  companyId?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  slug!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  nameFa!: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  nameEn?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  imageUrl?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  expectedVersion?: number;
}

class UpsertProductDto {
  @IsOptional()
  @IsUUID()
  companyId?: string;

  @IsOptional()
  @IsUUID()
  brandId?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(200)
  nameFa!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  nameEn?: string;

  @IsUUID()
  categoryId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  brand!: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  shortDescription?: string;

  @IsString()
  summary!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  sku?: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  imageUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  thumbnailUrl?: string;

  @IsOptional()
  @IsUUID()
  mediaAssetId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  storageConditions?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  servingSize?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  shelfLife?: string;

  @IsOptional()
  @IsBoolean()
  isNew?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  contentSource?: string;

  @IsOptional()
  @IsBoolean()
  sourceVerified?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  features?: unknown;

  @IsOptional()
  ingredients?: unknown;

  @IsOptional()
  sellingPoints?: unknown;

  @IsOptional()
  nutritionInfo?: unknown;

  @IsOptional()
  @IsInt()
  @Min(1)
  expectedVersion?: number;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  changeNote?: string;
}

class TransitionStatusDto {
  @IsEnum(ContentStatus)
  nextStatus!: ContentStatus;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  comment?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  expectedVersion?: number;
}

@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  private async isSourceVerificationRequired(companyId: string | null): Promise<boolean> {
    const keys = [
      companyId ? `${companyId}:requireSourceVerification` : null,
      'global:requireSourceVerification',
    ].filter((k): k is string => Boolean(k));
    const setting = await this.prisma.systemSetting.findFirst({
      where: { scopeKey: { in: keys } },
      orderBy: { updatedAt: 'desc' },
    });
    if (!setting) return false;
    return setting.value === true || (setting.value as { enabled?: boolean })?.enabled === true;
  }

  // ---- Categories CRUD ----
  async listCategories(query: PaginationQueryDto & { companyId?: string }, actor: AuthenticatedPrincipal) {
    const tenant = resolveReadTenantId(actor, query.companyId);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);

    const cacheKey = `catalog:categories:${tenant.companyId ?? 'all'}`;
    if (!query.search && !query.sortBy) {
      const cached = await this.redis.getJson<unknown[]>(cacheKey);
      if (cached) return cached;
    }

    const where: Prisma.ProductCategoryWhereInput = {
      ...(tenant.companyId ? { companyId: tenant.companyId } : {}),
      ...(query.search
        ? {
            OR: [
              { nameFa: { contains: query.search, mode: 'insensitive' } },
              { nameEn: { contains: query.search, mode: 'insensitive' } },
              { slug: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const categories = await this.prisma.productCategory.findMany({
      where,
      orderBy: resolveSafeSort({
        sortBy: query.sortBy,
        sortOrder: query.sortOrder,
        allowedFields: ['sortOrder', 'nameFa', 'updatedAt'],
        defaultField: 'sortOrder',
        defaultOrder: 'asc',
      }),
      include: { _count: { select: { products: true } } },
    });
    if (!query.search && !query.sortBy) {
      await this.redis.setJson(cacheKey, categories, 300);
    }
    return categories;
  }

  async createCategory(dto: UpsertCategoryDto, actor: AuthenticatedPrincipal) {
    const tenant = resolveWriteTenantId(actor, dto.companyId);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);

    const created = await this.prisma.$transaction(async (tx) => {
      const category = await tx.productCategory.create({
        data: {
          companyId: tenant.companyId,
          slug: dto.slug.trim().toLowerCase(),
          nameFa: dto.nameFa.trim(),
          nameEn: dto.nameEn?.trim() ?? null,
          description: dto.description?.trim() ?? null,
          imageUrl: dto.imageUrl?.trim() ?? null,
          sortOrder: dto.sortOrder ?? 0,
          isActive: dto.isActive ?? true,
          updatedByUserId: actor.userId,
        },
      });
      await tx.activityLog.create({
        data: {
          companyId: tenant.companyId,
          actorUserId: actor.userId,
          action: 'CREATE_CATEGORY',
          entityType: 'ProductCategory',
          entityId: category.id,
          summary: `دسته‌بندی جدید ثبت شد: ${category.nameFa}`,
          afterSnapshot: category as unknown as Prisma.InputJsonValue,
        },
      });
      return category;
    });

    await this.redis.invalidatePrefix('catalog:');
    return created;
  }

  async updateCategory(id: string, dto: UpsertCategoryDto, actor: AuthenticatedPrincipal) {
    const updated = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.productCategory.findUnique({ where: { id } });
      if (!existing) throw new NotFoundException('دسته‌بندی یافت نشد.');
      if (!isRecordInTenant(actor, existing.companyId)) {
        throw new ForbiddenException('ویرایش دسته‌بندی شرکت دیگر مجاز نیست.');
      }

      if (dto.expectedVersion !== undefined) {
        const lockResult = await tx.productCategory.updateMany({
          where: { id, versionNumber: dto.expectedVersion },
          data: {
            slug: dto.slug.trim().toLowerCase(),
            nameFa: dto.nameFa.trim(),
            nameEn: dto.nameEn?.trim() ?? existing.nameEn,
            description: dto.description?.trim() ?? existing.description,
            imageUrl: dto.imageUrl?.trim() ?? existing.imageUrl,
            sortOrder: dto.sortOrder ?? existing.sortOrder,
            isActive: dto.isActive ?? existing.isActive,
            versionNumber: { increment: 1 },
            updatedByUserId: actor.userId,
          },
        });
        if (lockResult.count === 0) {
          throw new ConflictException('این دسته‌بندی توسط کاربر دیگری تغییر کرده است. صفحه را تازه‌سازی کنید.');
        }
      } else {
        await tx.productCategory.update({
          where: { id },
          data: {
            slug: dto.slug.trim().toLowerCase(),
            nameFa: dto.nameFa.trim(),
            nameEn: dto.nameEn?.trim() ?? existing.nameEn,
            description: dto.description?.trim() ?? existing.description,
            imageUrl: dto.imageUrl?.trim() ?? existing.imageUrl,
            sortOrder: dto.sortOrder ?? existing.sortOrder,
            isActive: dto.isActive ?? existing.isActive,
            versionNumber: { increment: 1 },
            updatedByUserId: actor.userId,
          },
        });
      }

      const fresh = await tx.productCategory.findUniqueOrThrow({ where: { id } });
      await tx.activityLog.create({
        data: {
          companyId: existing.companyId,
          actorUserId: actor.userId,
          action: 'UPDATE_CATEGORY',
          entityType: 'ProductCategory',
          entityId: id,
          summary: `دسته‌بندی ویرایش شد: ${fresh.nameFa}`,
          beforeSnapshot: existing as unknown as Prisma.InputJsonValue,
          afterSnapshot: fresh as unknown as Prisma.InputJsonValue,
        },
      });
      return fresh;
    });

    await this.redis.invalidatePrefix('catalog:');
    return updated;
  }

  async deleteCategory(id: string, actor: AuthenticatedPrincipal) {
    const existing = await this.prisma.productCategory.findUnique({
      where: { id },
      include: { _count: { select: { products: true } } },
    });
    if (!existing) throw new NotFoundException('دسته‌بندی یافت نشد.');
    if (!isRecordInTenant(actor, existing.companyId)) {
      throw new ForbiddenException('حذف دسته‌بندی شرکت دیگر مجاز نیست.');
    }
    if (existing._count.products > 0) {
      throw new ConflictException('این دسته‌بندی دارای محصول فعال است و قابل حذف نیست.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.productCategory.delete({ where: { id } });
      await tx.activityLog.create({
        data: {
          companyId: existing.companyId,
          actorUserId: actor.userId,
          action: 'DELETE_CATEGORY',
          entityType: 'ProductCategory',
          entityId: id,
          summary: `دسته‌بندی حذف شد: ${existing.nameFa}`,
        },
      });
    });

    await this.redis.invalidatePrefix('catalog:');
    return { id, deleted: true };
  }

  // ---- Products CRUD + Governance Workflow + Version History & Restore ----
  async listProducts(query: ProductQueryDto, actor: AuthenticatedPrincipal) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const tenant = resolveReadTenantId(actor, query.companyId);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);
    const canViewDrafts = actor.role !== 'employee';

    const where: Prisma.ProductWhereInput = {
      ...(tenant.companyId ? { companyId: tenant.companyId } : {}),
      ...(query.includeArchived === 'true' && canViewDrafts ? {} : { isArchived: false }),
      ...(canViewDrafts
        ? query.status
          ? { contentStatus: query.status }
          : {}
        : { contentStatus: ContentStatus.Published }),
      ...(query.categorySlug ? { category: { slug: query.categorySlug } } : {}),
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.brandId ? { brandId: query.brandId } : {}),
      ...(query.search
        ? {
            OR: [
              { nameFa: { contains: query.search, mode: 'insensitive' } },
              { nameEn: { contains: query.search, mode: 'insensitive' } },
              { brand: { contains: query.search, mode: 'insensitive' } },
              { sku: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const orderBy = resolveSafeSort({
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
      allowedFields: ['nameFa', 'brand', 'contentStatus', 'versionNumber', 'updatedAt', 'publishedAt', 'createdAt'],
      defaultField: 'updatedAt',
    });

    const [items, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy,
        include: {
          category: { select: { id: true, slug: true, nameFa: true } },
          brandRef: { select: { id: true, code: true, nameFa: true } },
          _count: { select: { questions: true, materials: true } },
        },
      }),
      this.prisma.product.count({ where }),
    ]);

    return { items, pagination: buildPaginationMeta(page, pageSize, total) };
  }

  async getProductById(id: string, actor: AuthenticatedPrincipal) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: {
        category: true,
        brandRef: true,
        _count: { select: { questions: true, materials: true } },
      },
    });
    if (!product) throw new NotFoundException('محصول درخواستی یافت نشد.');
    if (!isRecordInTenant(actor, product.companyId)) {
      throw new ForbiddenException('دسترسی به محصول شرکت دیگر مجاز نیست.');
    }
    if (product.contentStatus !== ContentStatus.Published && actor.role === 'employee') {
      throw new NotFoundException('محصول منتشرشده یافت نشد.');
    }
    return product;
  }

  async createProduct(dto: UpsertProductDto, actor: AuthenticatedPrincipal) {
    const tenant = resolveWriteTenantId(actor, dto.companyId);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);

    const slugBase = (dto.nameEn ?? dto.nameFa).toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, '-');
    const slug = `${slugBase.replace(/^-|-$/g, '')}-${Date.now().toString(36)}`;

    const created = await this.prisma.$transaction(async (tx) => {
      const category = await tx.productCategory.findUnique({ where: { id: dto.categoryId } });
      if (!category) throw new BadRequestException('دسته‌بندی انتخاب‌شده معتبر نیست.');
      if (tenant.companyId && category.companyId && category.companyId !== tenant.companyId) {
        throw new ForbiddenException('دسته‌بندی انتخاب‌شده متعلق به این شرکت نیست.');
      }

      // Always create new products strictly in Draft state (never auto-published).
      const product = await tx.product.create({
        data: {
          companyId: tenant.companyId,
          brandId: dto.brandId ?? null,
          slug,
          nameFa: dto.nameFa.trim(),
          nameEn: dto.nameEn?.trim() ?? null,
          categoryId: dto.categoryId,
          brand: dto.brand.trim(),
          sku: dto.sku?.trim() ?? null,
          shortDescription: dto.shortDescription?.trim() ?? null,
          summary: dto.summary.trim(),
          features: (dto.features ?? undefined) as Prisma.InputJsonValue | undefined,
          ingredients: (dto.ingredients ?? undefined) as Prisma.InputJsonValue | undefined,
          sellingPoints: (dto.sellingPoints ?? undefined) as Prisma.InputJsonValue | undefined,
          nutritionInfo: (dto.nutritionInfo ?? undefined) as Prisma.InputJsonValue | undefined,
          storageConditions: dto.storageConditions?.trim() ?? null,
          servingSize: dto.servingSize?.trim() ?? null,
          shelfLife: dto.shelfLife?.trim() ?? null,
          isNew: dto.isNew ?? false,
          imageUrl: dto.imageUrl?.trim() ?? null,
          thumbnailUrl: dto.thumbnailUrl?.trim() ?? null,
          mediaAssetId: dto.mediaAssetId ?? null,
          tags: dto.tags ?? [],
          contentSource: dto.contentSource?.trim() ?? null,
          sourceVerified: dto.sourceVerified ?? false,
          contentStatus: ContentStatus.Draft,
          versionNumber: 1,
          createdByUserId: actor.userId,
          updatedByUserId: actor.userId,
        },
      });

      if (dto.mediaAssetId) {
        await tx.mediaReference.create({
          data: {
            assetId: dto.mediaAssetId,
            entityType: 'Product',
            entityId: product.id,
            fieldName: 'imageUrl',
          },
        });
        await tx.mediaAsset.update({
          where: { id: dto.mediaAssetId },
          data: { referenceCount: { increment: 1 }, lastUsedAt: new Date() },
        });
      }

      await tx.contentVersion.create({
        data: {
          companyId: tenant.companyId,
          entityType: 'Product',
          entityId: product.id,
          productId: product.id,
          versionNumber: 1,
          action: 'CREATED',
          statusBefore: null,
          statusAfter: ContentStatus.Draft,
          contentSource: product.contentSource,
          sourceVerified: product.sourceVerified,
          changeNote: dto.changeNote ?? 'ایجاد پیش‌نویس اولیه محصول',
          snapshot: product as unknown as Prisma.InputJsonValue,
          authorUserId: actor.userId,
        },
      });

      await tx.activityLog.create({
        data: {
          companyId: tenant.companyId,
          actorUserId: actor.userId,
          action: 'CREATE_PRODUCT',
          entityType: 'Product',
          entityId: product.id,
          summary: `محصول جدید ایجاد شد: ${product.nameFa}`,
          afterSnapshot: product as unknown as Prisma.InputJsonValue,
        },
      });

      return product;
    });

    await this.redis.invalidatePrefix('catalog:');
    return created;
  }

  async updateProduct(id: string, dto: UpsertProductDto, actor: AuthenticatedPrincipal) {
    const updated = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.product.findUnique({ where: { id } });
      if (!existing) throw new NotFoundException('محصول درخواستی یافت نشد.');
      if (!isRecordInTenant(actor, existing.companyId)) {
        throw new ForbiddenException('ویرایش محصول شرکت دیگر مجاز نیست.');
      }

      const nextStatus = resolveStatusAfterContentEdit(
        existing.contentStatus as WorkflowStatus,
      ) as ContentStatus;
      const nextVersion = existing.versionNumber + 1;

      const lockFilter: Prisma.ProductWhereInput = {
        id,
        ...(dto.expectedVersion !== undefined ? { versionNumber: dto.expectedVersion } : { versionNumber: existing.versionNumber }),
      };

      const updateResult = await tx.product.updateMany({
        where: lockFilter,
        data: {
          nameFa: dto.nameFa.trim(),
          nameEn: dto.nameEn?.trim() ?? existing.nameEn,
          categoryId: dto.categoryId,
          brandId: dto.brandId !== undefined ? dto.brandId : existing.brandId,
          brand: dto.brand.trim(),
          sku: dto.sku !== undefined ? dto.sku.trim() : existing.sku,
          shortDescription: dto.shortDescription !== undefined ? dto.shortDescription.trim() : existing.shortDescription,
          summary: dto.summary.trim(),
          ...(dto.features !== undefined ? { features: dto.features as Prisma.InputJsonValue } : {}),
          ...(dto.ingredients !== undefined ? { ingredients: dto.ingredients as Prisma.InputJsonValue } : {}),
          ...(dto.sellingPoints !== undefined ? { sellingPoints: dto.sellingPoints as Prisma.InputJsonValue } : {}),
          ...(dto.nutritionInfo !== undefined ? { nutritionInfo: dto.nutritionInfo as Prisma.InputJsonValue } : {}),
          storageConditions: dto.storageConditions !== undefined ? dto.storageConditions.trim() : existing.storageConditions,
          servingSize: dto.servingSize !== undefined ? dto.servingSize.trim() : existing.servingSize,
          shelfLife: dto.shelfLife !== undefined ? dto.shelfLife.trim() : existing.shelfLife,
          isNew: dto.isNew ?? existing.isNew,
          imageUrl: dto.imageUrl !== undefined ? dto.imageUrl.trim() : existing.imageUrl,
          thumbnailUrl: dto.thumbnailUrl !== undefined ? dto.thumbnailUrl.trim() : existing.thumbnailUrl,
          tags: dto.tags ?? existing.tags,
          contentSource: dto.contentSource !== undefined ? dto.contentSource.trim() : existing.contentSource,
          sourceVerified: dto.sourceVerified ?? existing.sourceVerified,
          contentStatus: nextStatus,
          needsResubmission: existing.contentStatus === ContentStatus.Published || existing.contentStatus === ContentStatus.Approved,
          versionNumber: nextVersion,
          updatedByUserId: actor.userId,
        },
      });

      if (updateResult.count === 0) {
        throw new ConflictException(
          'تعارض هم‌زمانی: این محصول هم‌زمان توسط کاربر دیگری ویرایش شده است. لطفاً نسخه جدید را دریافت کنید.',
        );
      }

      const fresh = await tx.product.findUniqueOrThrow({ where: { id } });

      await tx.contentVersion.create({
        data: {
          companyId: existing.companyId,
          entityType: 'Product',
          entityId: fresh.id,
          productId: fresh.id,
          versionNumber: nextVersion,
          action: 'UPDATED',
          statusBefore: existing.contentStatus,
          statusAfter: fresh.contentStatus,
          contentSource: fresh.contentSource,
          sourceVerified: fresh.sourceVerified,
          changeNote: dto.changeNote ?? 'ویرایش محتوای محصول',
          snapshot: fresh as unknown as Prisma.InputJsonValue,
          authorUserId: actor.userId,
        },
      });

      await tx.activityLog.create({
        data: {
          companyId: existing.companyId,
          actorUserId: actor.userId,
          action: 'UPDATE_PRODUCT',
          entityType: 'Product',
          entityId: fresh.id,
          summary: `محصول «${fresh.nameFa}» به نسخه ${fresh.versionNumber} به‌روزرسانی شد`,
          beforeSnapshot: existing as unknown as Prisma.InputJsonValue,
          afterSnapshot: fresh as unknown as Prisma.InputJsonValue,
        },
      });

      return fresh;
    });

    await this.redis.invalidatePrefix('catalog:');
    return updated;
  }

  async transitionProductStatus(id: string, dto: TransitionStatusDto, actor: AuthenticatedPrincipal) {
    const updated = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.product.findUnique({ where: { id } });
      if (!existing) throw new NotFoundException('محصول یافت نشد.');
      if (!isRecordInTenant(actor, existing.companyId)) {
        throw new ForbiddenException('تغییر وضعیت محصول شرکت دیگر مجاز نیست.');
      }

      const requireSource = await this.isSourceVerificationRequired(existing.companyId);
      const evaluation = evaluateContentTransition({
        currentStatus: existing.contentStatus as WorkflowStatus,
        nextStatus: dto.nextStatus as WorkflowStatus,
        actorRole: actor.role,
        requireSourceVerification: requireSource,
        sourceVerified: existing.sourceVerified,
        contentSource: existing.contentSource,
        comment: dto.comment,
      });

      if (!evaluation.ok) {
        if (evaluation.code === 'FORBIDDEN') throw new ForbiddenException(evaluation.message);
        throw new BadRequestException(evaluation.message);
      }

      const nextVersion = existing.versionNumber + 1;
      const now = new Date();
      const lockResult = await tx.product.updateMany({
        where: {
          id,
          versionNumber: dto.expectedVersion ?? existing.versionNumber,
        },
        data: {
          contentStatus: dto.nextStatus,
          reviewComment: dto.comment?.trim() ?? existing.reviewComment,
          needsResubmission: dto.nextStatus === ContentStatus.NeedsRevision,
          isArchived: dto.nextStatus === ContentStatus.Archived,
          ...(dto.nextStatus === ContentStatus.Approved
            ? { approvedAt: now, approvedByUserId: actor.userId }
            : {}),
          ...(dto.nextStatus === ContentStatus.Published ? { publishedAt: now } : {}),
          ...(dto.nextStatus === ContentStatus.Archived ? { archivedAt: now } : {}),
          versionNumber: nextVersion,
          updatedByUserId: actor.userId,
        },
      });
      if (lockResult.count === 0) {
        throw new ConflictException('تعارض هم‌زمانی در تغییر وضعیت محصول رخ داد.');
      }

      const fresh = await tx.product.findUniqueOrThrow({ where: { id } });

      await tx.contentVersion.create({
        data: {
          companyId: existing.companyId,
          entityType: 'Product',
          entityId: fresh.id,
          productId: fresh.id,
          versionNumber: nextVersion,
          action: `STATUS_${dto.nextStatus.toUpperCase()}`,
          statusBefore: existing.contentStatus,
          statusAfter: fresh.contentStatus,
          contentSource: fresh.contentSource,
          sourceVerified: fresh.sourceVerified,
          changeNote: dto.comment?.trim() ?? `تغییر وضعیت به ${dto.nextStatus}`,
          snapshot: fresh as unknown as Prisma.InputJsonValue,
          authorUserId: actor.userId,
        },
      });

      await tx.activityLog.create({
        data: {
          companyId: existing.companyId,
          actorUserId: actor.userId,
          action: `PRODUCT_${dto.nextStatus.toUpperCase()}`,
          entityType: 'Product',
          entityId: fresh.id,
          summary: `وضعیت محصول «${fresh.nameFa}» از ${existing.contentStatus} به ${fresh.contentStatus} تغییر یافت`,
        },
      });

      return fresh;
    });

    await this.redis.invalidatePrefix('catalog:');
    return updated;
  }

  async listProductVersions(id: string, actor: AuthenticatedPrincipal) {
    const product = await this.prisma.product.findUnique({ where: { id } });
    if (!product) throw new NotFoundException('محصول یافت نشد.');
    if (!isRecordInTenant(actor, product.companyId)) {
      throw new ForbiddenException('دسترسی به تاریخچه شرکت دیگر مجاز نیست.');
    }
    return this.prisma.contentVersion.findMany({
      where: { entityType: 'Product', entityId: id },
      orderBy: { versionNumber: 'desc' },
      take: 50,
    });
  }

  async restoreProductVersion(
    id: string,
    targetVersionNumber: number,
    actor: AuthenticatedPrincipal,
  ) {
    const restored = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.product.findUnique({ where: { id } });
      if (!existing) throw new NotFoundException('محصول یافت نشد.');
      if (!isRecordInTenant(actor, existing.companyId)) {
        throw new ForbiddenException('بازیابی نسخه شرکت دیگر مجاز نیست.');
      }

      const targetVersion = await tx.contentVersion.findUnique({
        where: {
          entityType_entityId_versionNumber: {
            entityType: 'Product',
            entityId: id,
            versionNumber: targetVersionNumber,
          },
        },
      });
      if (!targetVersion) {
        throw new NotFoundException(`نسخه ${targetVersionNumber} یافت نشد.`);
      }

      const snap = targetVersion.snapshot as Record<string, unknown>;
      const nextVersion = existing.versionNumber + 1;

      const fresh = await tx.product.update({
        where: { id },
        data: {
          nameFa: typeof snap.nameFa === 'string' ? snap.nameFa : existing.nameFa,
          nameEn: typeof snap.nameEn === 'string' ? snap.nameEn : existing.nameEn,
          brand: typeof snap.brand === 'string' ? snap.brand : existing.brand,
          shortDescription: typeof snap.shortDescription === 'string' ? snap.shortDescription : existing.shortDescription,
          summary: typeof snap.summary === 'string' ? snap.summary : existing.summary,
          contentSource: typeof snap.contentSource === 'string' ? snap.contentSource : existing.contentSource,
          sourceVerified: false,
          // Always restore into Draft so restored content goes through review before live publish.
          contentStatus: ContentStatus.Draft,
          isArchived: false,
          versionNumber: nextVersion,
          updatedByUserId: actor.userId,
        },
      });

      await tx.contentVersion.create({
        data: {
          companyId: existing.companyId,
          entityType: 'Product',
          entityId: id,
          productId: id,
          versionNumber: nextVersion,
          action: 'RESTORED',
          statusBefore: existing.contentStatus,
          statusAfter: ContentStatus.Draft,
          restoredFromVersion: targetVersionNumber,
          changeNote: `بازیابی از نسخه ${targetVersionNumber}`,
          snapshot: fresh as unknown as Prisma.InputJsonValue,
          authorUserId: actor.userId,
        },
      });

      await tx.activityLog.create({
        data: {
          companyId: existing.companyId,
          actorUserId: actor.userId,
          action: 'RESTORE_PRODUCT_VERSION',
          entityType: 'Product',
          entityId: id,
          summary: `محصول «${fresh.nameFa}» از نسخه ${targetVersionNumber} بازیابی و به پیش‌نویس منتقل شد`,
        },
      });

      return fresh;
    });

    await this.redis.invalidatePrefix('catalog:');
    return restored;
  }

  async archiveOrDeleteProduct(id: string, actor: AuthenticatedPrincipal) {
    const existing = await this.prisma.product.findUnique({
      where: { id },
      include: { _count: { select: { questions: true } } },
    });
    if (!existing) throw new NotFoundException('محصول یافت نشد.');
    if (!isRecordInTenant(actor, existing.companyId)) {
      throw new ForbiddenException('حذف محصول شرکت دیگر مجاز نیست.');
    }

    if (existing._count.questions > 0) {
      throw new ConflictException(
        'این محصول دارای سؤال متصل در بانک سؤالات است؛ ابتدا آن را بایگانی کنید.',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id },
        data: {
          contentStatus: ContentStatus.Archived,
          isArchived: true,
          archivedAt: new Date(),
          versionNumber: { increment: 1 },
          updatedByUserId: actor.userId,
        },
      });
      await tx.activityLog.create({
        data: {
          companyId: existing.companyId,
          actorUserId: actor.userId,
          action: 'ARCHIVE_PRODUCT',
          entityType: 'Product',
          entityId: id,
          summary: `محصول بایگانی شد: ${existing.nameFa}`,
        },
      });
    });

    await this.redis.invalidatePrefix('catalog:');
    return { id, isArchived: true };
  }
}

@ApiTags('Catalog')
@ApiBearerAuth()
@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get('categories')
  listCategories(
    @Query() query: PaginationQueryDto & { companyId?: string },
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.catalogService.listCategories(query, actor);
  }

  @Post('categories')
  @Roles('super_admin', 'org_admin', 'content_manager')
  createCategory(@Body() dto: UpsertCategoryDto, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.catalogService.createCategory(dto, actor);
  }

  @Put('categories/:id')
  @Roles('super_admin', 'org_admin', 'content_manager')
  updateCategory(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertCategoryDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.catalogService.updateCategory(id, dto, actor);
  }

  @Delete('categories/:id')
  @Roles('super_admin', 'org_admin')
  deleteCategory(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.catalogService.deleteCategory(id, actor);
  }

  @Get('products')
  listProducts(@Query() query: ProductQueryDto, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.catalogService.listProducts(query, actor);
  }

  @Get('products/:id')
  getProduct(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.catalogService.getProductById(id, actor);
  }

  @Post('products')
  @Roles('super_admin', 'org_admin', 'content_manager', 'approver')
  createProduct(@Body() dto: UpsertProductDto, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.catalogService.createProduct(dto, actor);
  }

  @Put('products/:id')
  @Roles('super_admin', 'org_admin', 'content_manager', 'approver')
  updateProduct(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertProductDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.catalogService.updateProduct(id, dto, actor);
  }

  @Patch('products/:id/status')
  @Roles('super_admin', 'org_admin', 'content_manager', 'approver')
  @ApiOperation({ summary: 'Transition product workflow status with strict approval checks' })
  transitionProduct(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TransitionStatusDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.catalogService.transitionProductStatus(id, dto, actor);
  }

  @Get('products/:id/versions')
  listVersions(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.catalogService.listProductVersions(id, actor);
  }

  @Post('products/:id/versions/:versionNumber/restore')
  @Roles('super_admin', 'org_admin', 'content_manager', 'approver')
  restoreVersion(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('versionNumber', ParseIntPipe) versionNumber: number,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.catalogService.restoreProductVersion(id, versionNumber, actor);
  }

  @Delete('products/:id')
  @Roles('super_admin', 'org_admin', 'approver')
  archiveProduct(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.catalogService.archiveOrDeleteProduct(id, actor);
  }
}

@Module({
  controllers: [CatalogController],
  providers: [CatalogService],
  exports: [CatalogService],
})
export class CatalogModule {}
