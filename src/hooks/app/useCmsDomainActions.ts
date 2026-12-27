/**
 * Independent CMS & Content Governance domain controller hook extracted from App.tsx.
 * Encapsulates RBAC role switching, Product/Question/Learning CRUD, approval workflows,
 * version snapshots, category edits, and audit log emission.
 */
import { useCallback, type Dispatch, type SetStateAction } from 'react';
import type { LearningFormValues } from '../../components/admin/AdminLearningDrawer';
import type { ProductFormValues } from '../../components/admin/AdminProductDrawer';
import type { QuestionFormValues } from '../../components/admin/AdminQuestionDrawer';
import type { ToastMessage } from '../../components/admin/ToastBanner';
import { getRoleMeta } from '../../config/navigation';
import { FRONTEND_ENV } from '../../config/environment';
import { ApiClientError, bargonjApiClient } from '../../services/api/apiClient';
import { bargonjRepository } from '../../services/repository';
import type {
  BargonjDataset,
  ContentStatus,
  ContentStoreState,
  LearningMaterial,
  Product,
  ProductCategoryId,
  Question,
  UserRole,
} from '../../types/domain';
import {
  canEditContent,
  canManageSettings,
  checkStatusTransition,
  createActivityEntry,
  createNowIsoDate,
  createVersionEntry,
  resolveStatusAfterEdit,
} from '../../utils/adminLogic';
import {
  generateNextQuestionId,
  generateSlugId,
  statusToAction,
} from '../../utils/appRoute';

interface UseCmsDomainActionsParams {
  baseDataset: BargonjDataset;
  contentStore: ContentStoreState;
  setContentStore: Dispatch<SetStateAction<ContentStoreState>>;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
}

export function useCmsDomainActions({
  baseDataset,
  contentStore,
  setContentStore,
  showToast,
}: UseCmsDomainActionsParams) {
  const handleChangeRole = useCallback(
    (nextRole: UserRole) => {
      const nextMeta = getRoleMeta(nextRole);
      setContentStore((prev) => {
        if (prev.activeRole === nextRole) return prev;
        return {
          ...prev,
          activeRole: nextRole,
          activityLog: [
            createActivityEntry({
              role: nextRole,
              entityType: 'settings',
              entityId: 'demo-role',
              entityTitle: nextMeta.shortLabelFa,
              action: 'role_changed',
              note: `نقش نمایشی برای آزمایش دسترسی به «${nextMeta.labelFa}» تغییر یافت.`,
            }),
            ...prev.activityLog,
          ],
        };
      });
      showToast(`نقش نمایشی به «${nextMeta.shortLabelFa}» تغییر کرد.`, 'warning');
    },
    [setContentStore, showToast]
  );

  const handleSaveProduct = useCallback(
    (values: ProductFormValues, existingId?: string) => {
      if (FRONTEND_ENV.dataSource === 'api') {
        void (async () => {
          try {
            const payload = {
              nameFa: values.name,
              nameEn: values.nameEn || undefined,
              categoryId: values.category,
              brand: values.brandFa,
              sku: values.skuCode || undefined,
              shortDescription: values.shortDescription || undefined,
              summary: values.description,
              imageUrl: values.image || undefined,
              storageConditions: values.storageConditions || undefined,
              servingSize: values.servingSize || undefined,
              shelfLife: values.shelfLife || undefined,
              isNew: values.isNew,
              features: values.features,
              ingredients: values.ingredients,
              sellingPoints: values.sellingPoints,
              nutritionInfo: values.nutritionalInformation,
            };
            const res = existingId
              ? await bargonjApiClient.request<Product>(`/catalog/products/${encodeURIComponent(existingId)}`, {
                  method: 'PUT',
                  body: {
                    ...payload,
                    expectedVersion: contentStore.products.find((p) => p.id === existingId)?.version,
                  },
                })
              : await bargonjApiClient.post<Product>('/catalog/products', payload);
            if (res.data) {
              showToast('تغییرات محصول با موفقیت در سرور ذخیره شد.');
            }
          } catch (err) {
            showToast(err instanceof ApiClientError ? err.message : 'ثبت محصول در سرور ناموفق بود.', 'error');
          }
        })();
        return;
      }

      if (!canEditContent(contentStore.activeRole)) {
        showToast('نقش فعلی اجازه ویرایش محصولات را ندارد.', 'error');
        return;
      }

      const today = createNowIsoDate();
      const role = contentStore.activeRole;
      const roleMeta = getRoleMeta(role);

      setContentStore((prev) => {
        if (existingId) {
          const target = prev.products.find((p) => p.id === existingId);
          if (!target) return prev;

          const baseNextStatus = resolveStatusAfterEdit(target.contentStatus);
          const nextStatus: ContentStatus = values.submitForReview
            ? 'Pending Review'
            : baseNextStatus;
          const nextVersion = (target.version ?? 1) + 1;
          const requiredReReview =
            target.contentStatus === 'Published' || target.contentStatus === 'Approved';

          const summary = values.submitForReview
            ? requiredReReview
              ? 'ویرایش محصول منتشرشده و ارسال مجدد برای بررسی'
              : 'ویرایش و ارسال محصول برای بررسی'
            : requiredReReview
              ? 'ویرایش محصول تأییدشده (بازگشت خودکار به انتظار بررسی)'
              : 'به‌روزرسانی پیش‌نویس محصول';

          const updated: Product = {
            ...target,
            name: values.name,
            nameEn: values.nameEn || target.nameEn,
            category: values.category,
            brandFa: values.brandFa,
            brandEn: values.brandEn || target.brandEn,
            skuCode: values.skuCode || target.skuCode,
            image: values.image || undefined,
            shortDescription: values.shortDescription,
            description: values.description,
            features: values.features,
            ingredients: values.ingredients.length > 0 ? values.ingredients : undefined,
            nutritionalInformation:
              values.nutritionalInformation.length > 0 ? values.nutritionalInformation : undefined,
            storageConditions: values.storageConditions || undefined,
            servingSize: values.servingSize || undefined,
            shelfLife: values.shelfLife || undefined,
            sellingPoints:
              values.sellingPoints.length > 0 ? values.sellingPoints : target.sellingPoints,
            isNew: values.isNew,
            isDemoContent: values.isDemoContent,
            contentStatus: nextStatus,
            lastUpdated: today,
            updatedBy: roleMeta.actorName,
            needsResubmission: false,
            reviewComment: requiredReReview ? undefined : target.reviewComment,
            version: nextVersion,
            versionHistory: [
              createVersionEntry({
                version: nextVersion,
                role,
                summary,
                statusAfter: nextStatus,
              }),
              ...(target.versionHistory ?? []),
            ],
          };

          return {
            ...prev,
            products: prev.products.map((p) => (p.id === existingId ? updated : p)),
            activityLog: [
              createActivityEntry({
                role,
                entityType: 'product',
                entityId: updated.id,
                entityTitle: updated.name,
                action: values.submitForReview ? 'submitted' : 'updated',
                note: summary,
              }),
              ...prev.activityLog,
            ],
          };
        }

        const newId = generateSlugId('prod');
        const nextStatus: ContentStatus = values.submitForReview ? 'Pending Review' : 'Draft';
        const fallbackSku =
          values.skuCode || `SOL-${Math.floor(100 + Math.random() * 899)}`;
        const created: Product = {
          id: newId,
          skuCode: fallbackSku,
          name: values.name,
          nameEn: values.nameEn || values.name,
          brandFa: values.brandFa,
          brandEn: values.brandEn || 'SOLICO Demo',
          category: values.category,
          image: values.image || undefined,
          shortDescription: values.shortDescription,
          description: values.description,
          features: values.features,
          ingredients: values.ingredients.length > 0 ? values.ingredients : undefined,
          nutritionalInformation:
            values.nutritionalInformation.length > 0 ? values.nutritionalInformation : undefined,
          storageConditions: values.storageConditions || undefined,
          servingSize: values.servingSize || undefined,
          shelfLife: values.shelfLife || undefined,
          isNew: values.isNew,
          dateAdded: today,
          relatedProducts: [],
          contentStatus: nextStatus,
          isDemoContent: values.isDemoContent,
          estimatedReadMinutes: 2,
          rewardCoins: 35,
          rewardXp: 45,
          accentTone: 'crimson',
          sellingPoints:
            values.sellingPoints.length > 0
              ? values.sellingPoints
              : ['توضیحات فروش این محصول در نسخه نمایشی تکمیل خواهد شد.'],
          relatedLearningMaterials: [],
          author: roleMeta.actorName,
          updatedBy: roleMeta.actorName,
          lastUpdated: today,
          version: 1,
          versionHistory: [
            createVersionEntry({
              version: 1,
              role,
              summary: values.submitForReview
                ? 'ایجاد محصول جدید و ارسال برای بررسی'
                : 'ایجاد پیش‌نویس محصول جدید',
              statusAfter: nextStatus,
            }),
          ],
        };

        return {
          ...prev,
          products: [created, ...prev.products],
          activityLog: [
            createActivityEntry({
              role,
              entityType: 'product',
              entityId: created.id,
              entityTitle: created.name,
              action: values.submitForReview ? 'submitted' : 'created',
              note: values.submitForReview
                ? 'محصول جدید ایجاد و در صف بررسی ثبت شد.'
                : 'محصول جدید به‌عنوان پیش‌نویس ذخیره شد.',
            }),
            ...prev.activityLog,
          ],
        };
      });

      showToast(
        values.submitForReview
          ? 'محصول برای بررسی مدیر ارشد ارسال شد.'
          : 'تغییرات محصول ذخیره شد (به‌صورت خودکار منتشر نمی‌شود).'
      );
    },
    [contentStore.activeRole, setContentStore, showToast]
  );

  const handleProductStatus = useCallback(
    (product: Product, nextStatus: ContentStatus, comment?: string) => {
      if (FRONTEND_ENV.dataSource === 'api') {
        const apiStatus =
          nextStatus === 'Pending Review' ? 'PendingReview' : nextStatus;
        void (async () => {
          try {
            await bargonjApiClient.patch(`/catalog/products/${encodeURIComponent(product.id)}/status`, {
              nextStatus: apiStatus,
              comment,
              expectedVersion: product.version,
            });
            showToast('وضعیت محصول پس از تأیید سرور به‌روزرسانی شد.');
          } catch (err) {
            showToast(err instanceof ApiClientError ? err.message : 'تغییر وضعیت در سرور ناموفق بود.', 'error');
          }
        })();
        return;
      }

      const check = checkStatusTransition({
        role: contentStore.activeRole,
        from: product.contentStatus,
        to: nextStatus,
        reviewComment: comment,
      });

      if (!check.allowed) {
        showToast(check.reason ?? 'این تغییر وضعیت مجاز نیست.', 'error');
        return;
      }

      const role = contentStore.activeRole;
      const roleMeta = getRoleMeta(role);
      const action = statusToAction(nextStatus, product.contentStatus);
      const isReject = action === 'rejected';
      const today = createNowIsoDate();
      const note = isReject
        ? `رد شد و برای اصلاح بازگردانده شد: ${comment?.trim()}`
        : nextStatus === 'Published'
          ? 'محصول منتشر شد و در کتابخانه کارکنان نمایش داده می‌شود.'
          : nextStatus === 'Approved'
            ? 'محصول تأیید نهایی شد و آماده انتشار است.'
            : nextStatus === 'Pending Review'
              ? 'محصول برای بررسی به صف مدیریت ارسال شد.'
              : nextStatus === 'Archived'
                ? 'محصول بایگانی و از نمایش کارکنان خارج شد.'
                : 'وضعیت محصول به‌روزرسانی شد.';

      setContentStore((prev) => ({
        ...prev,
        products: prev.products.map((p) => {
          if (p.id !== product.id) return p;
          const nextVersion = (p.version ?? 1) + 1;
          return {
            ...p,
            contentStatus: nextStatus,
            lastUpdated: today,
            updatedBy: roleMeta.actorName,
            reviewComment: isReject
              ? comment?.trim()
              : nextStatus === 'Approved' || nextStatus === 'Published'
                ? undefined
                : p.reviewComment,
            needsResubmission: isReject,
            reviewedBy: role === 'admin' ? roleMeta.actorName : p.reviewedBy,
            version: nextVersion,
            versionHistory: [
              createVersionEntry({
                version: nextVersion,
                role,
                summary: note,
                statusAfter: nextStatus,
              }),
              ...(p.versionHistory ?? []),
            ],
          };
        }),
        activityLog: [
          createActivityEntry({
            role,
            entityType: 'product',
            entityId: product.id,
            entityTitle: product.name,
            action,
            note,
          }),
          ...prev.activityLog,
        ],
      }));

      showToast(
        isReject
          ? 'محصول با یادداشت اصلاحی به مدیر محتوا بازگردانده شد.'
          : nextStatus === 'Published'
            ? 'محصول با موفقیت منتشر شد.'
            : 'وضعیت محصول به‌روزرسانی شد.'
      );
    },
    [contentStore.activeRole, setContentStore, showToast]
  );

  const handleSaveQuestion = useCallback(
    (values: QuestionFormValues, existingId?: string) => {
      if (FRONTEND_ENV.dataSource === 'api') {
        void (async () => {
          try {
            const mappedQuestionType =
              values.questionType === 'true_false'
                ? 'true_false'
                : values.questionType === 'matching'
                  ? 'ordering'
                  : 'multiple_choice';
            const payload = {
              productId: values.relatedProductId,
              questionType: mappedQuestionType,
              difficulty: values.difficulty,
              prompt: values.questionText,
              explanation: values.explanation || undefined,
              educationalObjective: values.educationalObjective || undefined,
              contentSource: values.contentSource || undefined,
              sourceVerified: values.sourceVerified,
              payload: {
                originalQuestionType: values.questionType,
                options: values.options,
                correctAnswer: values.correctAnswer,
                correctOptionIds: values.correctOptionIds,
                matchingPairs: values.matchingPairs,
              },
            };
            const res = existingId
              ? await bargonjApiClient.request<Question>(
                  `/questions/${encodeURIComponent(existingId)}`,
                  {
                    method: 'PUT',
                    body: {
                      ...payload,
                      expectedVersion: contentStore.questions.find((q) => q.id === existingId)
                        ?.version,
                    },
                  }
                )
              : await bargonjApiClient.post<Question>('/questions', payload);
            if (res.data) {
              showToast('تغییرات سؤال پس از تأیید سرور ذخیره شد.');
            }
          } catch (err) {
            showToast(
              err instanceof ApiClientError ? err.message : 'ثبت سؤال در سرور ناموفق بود.',
              'error'
            );
          }
        })();
        return;
      }

      if (!canEditContent(contentStore.activeRole)) {
        showToast('نقش فعلی اجازه ویرایش بانک سؤال را ندارد.', 'error');
        return;
      }

      const role = contentStore.activeRole;
      const roleMeta = getRoleMeta(role);
      const today = createNowIsoDate();

      setContentStore((prev) => {
        const linkedProduct = prev.products.find((p) => p.id === values.relatedProductId);
        const relatedCategory: ProductCategoryId = linkedProduct?.category ?? 'other';

        if (existingId) {
          const target = prev.questions.find((q) => q.id === existingId);
          if (!target) return prev;

          const baseNextStatus = resolveStatusAfterEdit(target.contentStatus);
          const nextStatus: ContentStatus = values.submitForReview
            ? 'Pending Review'
            : baseNextStatus;
          const nextVersion = target.version + 1;
          const requiredReReview =
            target.contentStatus === 'Published' || target.contentStatus === 'Approved';
          const summary = values.submitForReview
            ? requiredReReview
              ? 'ویرایش سؤال منتشرشده و ارسال مجدد برای بررسی'
              : 'ویرایش و ارسال سؤال برای بررسی'
            : requiredReReview
              ? 'ویرایش سؤال تأییدشده (بازگشت خودکار به انتظار بررسی)'
              : 'به‌روزرسانی پیش‌نویس سؤال';

          const updated: Question = {
            ...target,
            questionText: values.questionText,
            questionType: values.questionType,
            relatedProductId: values.relatedProductId,
            relatedCategory,
            difficulty: values.difficulty,
            options: values.options,
            correctAnswer: values.correctAnswer,
            correctOptionIds: values.correctOptionIds,
            matchingPairs: values.matchingPairs,
            explanation: values.explanation,
            educationalObjective: values.educationalObjective,
            contentSource: values.contentSource,
            sourceVerified: values.sourceVerified,
            isDemoContent: values.isDemoContent,
            contentStatus: nextStatus,
            lastUpdated: today,
            needsResubmission: false,
            reviewComment: requiredReReview ? undefined : target.reviewComment,
            version: nextVersion,
            versionHistory: [
              createVersionEntry({
                version: nextVersion,
                role,
                summary,
                statusAfter: nextStatus,
              }),
              ...target.versionHistory,
            ],
          };

          return {
            ...prev,
            questions: prev.questions.map((q) => (q.id === existingId ? updated : q)),
            activityLog: [
              createActivityEntry({
                role,
                entityType: 'question',
                entityId: updated.id,
                entityTitle: updated.questionText.slice(0, 48),
                action: values.submitForReview ? 'submitted' : 'updated',
                note: summary,
              }),
              ...prev.activityLog,
            ],
          };
        }

        const newId = generateNextQuestionId(prev.questions);
        const nextStatus: ContentStatus = values.submitForReview ? 'Pending Review' : 'Draft';
        const created: Question = {
          id: newId,
          questionText: values.questionText,
          questionType: values.questionType,
          relatedProductId: values.relatedProductId,
          relatedCategory,
          difficulty: values.difficulty,
          options: values.options,
          correctAnswer: values.correctAnswer,
          correctOptionIds: values.correctOptionIds,
          matchingPairs: values.matchingPairs,
          explanation: values.explanation,
          educationalObjective: values.educationalObjective,
          contentSource: values.contentSource,
          sourceVerified: values.sourceVerified,
          contentStatus: nextStatus,
          author: roleMeta.actorName,
          lastUpdated: today,
          isDemoContent: values.isDemoContent,
          version: 1,
          versionHistory: [
            createVersionEntry({
              version: 1,
              role,
              summary: values.submitForReview
                ? 'ایجاد سؤال جدید و ارسال برای بررسی'
                : 'ایجاد پیش‌نویس سؤال جدید',
              statusAfter: nextStatus,
            }),
          ],
        };

        return {
          ...prev,
          questions: [created, ...prev.questions],
          activityLog: [
            createActivityEntry({
              role,
              entityType: 'question',
              entityId: created.id,
              entityTitle: created.questionText.slice(0, 48),
              action: values.submitForReview ? 'submitted' : 'created',
              note: values.submitForReview
                ? 'سؤال جدید ایجاد و برای بررسی ارسال شد.'
                : 'سؤال جدید به‌عنوان پیش‌نویس ذخیره شد.',
            }),
            ...prev.activityLog,
          ],
        };
      });

      showToast(
        values.submitForReview
          ? 'سؤال برای بررسی مدیر ارشد ارسال شد.'
          : 'سؤال با موفقیت ذخیره شد.'
      );
    },
    [contentStore.activeRole, contentStore.questions, setContentStore, showToast]
  );

  const handleQuestionStatus = useCallback(
    (question: Question, nextStatus: ContentStatus, comment?: string) => {
      if (FRONTEND_ENV.dataSource === 'api') {
        const apiStatus = nextStatus === 'Pending Review' ? 'PendingReview' : nextStatus;
        void (async () => {
          try {
            await bargonjApiClient.patch(`/questions/${encodeURIComponent(question.id)}/status`, {
              nextStatus: apiStatus,
              comment,
              expectedVersion: question.version,
            });
            showToast('وضعیت سؤال پس از تأیید سرور به‌روزرسانی شد.');
          } catch (err) {
            showToast(
              err instanceof ApiClientError ? err.message : 'تغییر وضعیت سؤال در سرور ناموفق بود.',
              'error'
            );
          }
        })();
        return;
      }

      const check = checkStatusTransition({
        role: contentStore.activeRole,
        from: question.contentStatus,
        to: nextStatus,
        reviewComment: comment,
      });

      if (!check.allowed) {
        showToast(check.reason ?? 'این تغییر وضعیت مجاز نیست.', 'error');
        return;
      }

      const role = contentStore.activeRole;
      const roleMeta = getRoleMeta(role);
      const action = statusToAction(nextStatus, question.contentStatus);
      const isReject = action === 'rejected';
      const today = createNowIsoDate();
      const note = isReject
        ? `رد شد و برای اصلاح بازگردانده شد: ${comment?.trim()}`
        : nextStatus === 'Published'
          ? 'سؤال منتشر شد و در فهرست سؤال‌های مجاز بازی قرار گرفت.'
          : nextStatus === 'Approved'
            ? 'سؤال تأیید نهایی شد و آماده انتشار است.'
            : nextStatus === 'Pending Review'
              ? 'سؤال برای بررسی به صف مدیریت ارسال شد.'
              : nextStatus === 'Archived'
                ? 'سؤال بایگانی شد و از بازی‌ها خارج ماند.'
                : 'وضعیت سؤال به‌روزرسانی شد.';

      setContentStore((prev) => ({
        ...prev,
        questions: prev.questions.map((q) => {
          if (q.id !== question.id) return q;
          const nextVersion = q.version + 1;
          return {
            ...q,
            contentStatus: nextStatus,
            lastUpdated: today,
            reviewComment: isReject
              ? comment?.trim()
              : nextStatus === 'Approved' || nextStatus === 'Published'
                ? undefined
                : q.reviewComment,
            needsResubmission: isReject,
            reviewedBy: role === 'admin' ? roleMeta.actorName : q.reviewedBy,
            version: nextVersion,
            versionHistory: [
              createVersionEntry({
                version: nextVersion,
                role,
                summary: note,
                statusAfter: nextStatus,
              }),
              ...q.versionHistory,
            ],
          };
        }),
        activityLog: [
          createActivityEntry({
            role,
            entityType: 'question',
            entityId: question.id,
            entityTitle: question.questionText.slice(0, 48),
            action,
            note,
          }),
          ...prev.activityLog,
        ],
      }));

      showToast(
        isReject
          ? 'سؤال با یادداشت اصلاحی به مدیر محتوا بازگردانده شد.'
          : nextStatus === 'Published'
            ? 'سؤال منتشر شد و به بانک سؤال‌های مجاز بازی اضافه شد.'
            : 'وضعیت سؤال به‌روزرسانی شد.'
      );
    },
    [contentStore.activeRole, setContentStore, showToast]
  );

  const handleDuplicateQuestion = useCallback(
    (question: Question) => {
      if (FRONTEND_ENV.dataSource === 'api') {
        void (async () => {
          try {
            const res = await bargonjApiClient.post<Question>(
              `/questions/${encodeURIComponent(question.id)}/duplicate`,
              {}
            );
            if (res.data) {
              showToast('کپی پیش‌نویس سؤال پس از تأیید سرور ایجاد شد.');
            }
          } catch (err) {
            showToast(
              err instanceof ApiClientError ? err.message : 'کپی سؤال در سرور ناموفق بود.',
              'error'
            );
          }
        })();
        return;
      }

      if (!canEditContent(contentStore.activeRole)) {
        showToast('نقش فعلی اجازه کپی سؤال را ندارد.', 'error');
        return;
      }
      const role = contentStore.activeRole;
      const roleMeta = getRoleMeta(role);
      const today = createNowIsoDate();

      setContentStore((prev) => {
        const newId = generateNextQuestionId(prev.questions);
        const clone: Question = {
          ...question,
          id: newId,
          questionText: `${question.questionText} (کپی)`,
          contentStatus: 'Draft',
          author: roleMeta.actorName,
          lastUpdated: today,
          reviewComment: undefined,
          needsResubmission: false,
          reviewedBy: undefined,
          version: 1,
          versionHistory: [
            createVersionEntry({
              version: 1,
              role,
              summary: `کپی‌شده از سؤال ${question.id}`,
              statusAfter: 'Draft',
            }),
          ],
        };

        return {
          ...prev,
          questions: [clone, ...prev.questions],
          activityLog: [
            createActivityEntry({
              role,
              entityType: 'question',
              entityId: clone.id,
              entityTitle: clone.questionText.slice(0, 48),
              action: 'duplicated',
              note: `کپی پیش‌نویس از سؤال ${question.id} ایجاد شد.`,
            }),
            ...prev.activityLog,
          ],
        };
      });

      showToast('کپی پیش‌نویس سؤال در بانک سؤال ایجاد شد.');
    },
    [contentStore.activeRole, setContentStore, showToast]
  );

  const handleSaveLearning = useCallback(
    (values: LearningFormValues, existingId?: string) => {
      if (FRONTEND_ENV.dataSource === 'api') {
        void (async () => {
          try {
            const payload = {
              productId: values.relatedProductId || undefined,
              title: values.title,
              materialType: values.mediaType,
              summary: values.shortDescription || undefined,
              body: values.mainContent || undefined,
              learningObjectives: values.learningObjectives,
              mediaUrl: values.mediaUrl || undefined,
              estimatedMins: values.estimatedReadMinutes,
            };
            const res = existingId
              ? await bargonjApiClient.request<LearningMaterial>(
                  `/learning/materials/${encodeURIComponent(existingId)}`,
                  {
                    method: 'PUT',
                    body: {
                      ...payload,
                      expectedVersion: contentStore.learningMaterials.find(
                        (m) => m.id === existingId
                      )?.version,
                    },
                  }
                )
              : await bargonjApiClient.post<LearningMaterial>('/learning/materials', payload);
            if (res.data) {
              showToast('تغییرات محتوای آموزشی پس از تأیید سرور ذخیره شد.');
            }
          } catch (err) {
            showToast(
              err instanceof ApiClientError ? err.message : 'ثبت محتوای آموزشی در سرور ناموفق بود.',
              'error'
            );
          }
        })();
        return;
      }

      if (!canEditContent(contentStore.activeRole)) {
        showToast('نقش فعلی اجازه ویرایش محتوای آموزشی را ندارد.', 'error');
        return;
      }

      const role = contentStore.activeRole;
      const roleMeta = getRoleMeta(role);
      const today = createNowIsoDate();

      setContentStore((prev) => {
        const linkedProduct = prev.products.find((p) => p.id === values.relatedProductId);
        const category: ProductCategoryId = linkedProduct?.category ?? 'other';

        if (existingId) {
          const target = prev.learningMaterials.find((m) => m.id === existingId);
          if (!target) return prev;

          const baseNextStatus = resolveStatusAfterEdit(target.contentStatus);
          const nextStatus: ContentStatus = values.submitForReview
            ? 'Pending Review'
            : baseNextStatus;
          const nextVersion = target.version + 1;
          const requiredReReview =
            target.contentStatus === 'Published' || target.contentStatus === 'Approved';
          const summary = values.submitForReview
            ? 'ویرایش و ارسال محتوای آموزشی برای بررسی'
            : requiredReReview
              ? 'ویرایش محتوای منتشرشده (بازگشت خودکار به انتظار بررسی)'
              : 'به‌روزرسانی پیش‌نویس محتوای آموزشی';

          const updated: LearningMaterial = {
            ...target,
            title: values.title,
            shortDescription: values.shortDescription,
            mainContent: values.mainContent,
            relatedProductId: values.relatedProductId,
            category,
            mediaType: values.mediaType,
            mediaUrl: values.mediaUrl || undefined,
            estimatedReadMinutes: values.estimatedReadMinutes,
            learningObjectives: values.learningObjectives,
            isDemoContent: values.isDemoContent,
            contentStatus: nextStatus,
            lastUpdated: today,
            needsResubmission: false,
            reviewComment: requiredReReview ? undefined : target.reviewComment,
            version: nextVersion,
            versionHistory: [
              createVersionEntry({
                version: nextVersion,
                role,
                summary,
                statusAfter: nextStatus,
              }),
              ...target.versionHistory,
            ],
          };

          return {
            ...prev,
            learningMaterials: prev.learningMaterials.map((m) => (m.id === existingId ? updated : m)),
            activityLog: [
              createActivityEntry({
                role,
                entityType: 'learning',
                entityId: updated.id,
                entityTitle: updated.title,
                action: values.submitForReview ? 'submitted' : 'updated',
                note: summary,
              }),
              ...prev.activityLog,
            ],
          };
        }

        const newId = generateSlugId('learn');
        const nextStatus: ContentStatus = values.submitForReview ? 'Pending Review' : 'Draft';
        const created: LearningMaterial = {
          id: newId,
          title: values.title,
          shortDescription: values.shortDescription,
          mainContent: values.mainContent,
          relatedProductId: values.relatedProductId,
          category,
          mediaType: values.mediaType,
          mediaUrl: values.mediaUrl || undefined,
          estimatedReadMinutes: values.estimatedReadMinutes,
          learningObjectives: values.learningObjectives,
          contentStatus: nextStatus,
          author: roleMeta.actorName,
          lastUpdated: today,
          isDemoContent: values.isDemoContent,
          version: 1,
          versionHistory: [
            createVersionEntry({
              version: 1,
              role,
              summary: values.submitForReview
                ? 'ایجاد درسنامه جدید و ارسال برای بررسی'
                : 'ایجاد پیش‌نویس درسنامه جدید',
              statusAfter: nextStatus,
            }),
          ],
        };

        return {
          ...prev,
          learningMaterials: [created, ...prev.learningMaterials],
          activityLog: [
            createActivityEntry({
              role,
              entityType: 'learning',
              entityId: created.id,
              entityTitle: created.title,
              action: values.submitForReview ? 'submitted' : 'created',
              note: values.submitForReview
                ? 'درسنامه جدید ایجاد و برای بررسی ارسال شد.'
                : 'درسنامه جدید به‌عنوان پیش‌نویس ذخیره شد.',
            }),
            ...prev.activityLog,
          ],
        };
      });

      showToast(
        values.submitForReview
          ? 'محتوای آموزشی برای بررسی ارسال شد.'
          : 'محتوای آموزشی ذخیره شد.'
      );
    },
    [contentStore.activeRole, contentStore.learningMaterials, setContentStore, showToast]
  );

  const handleLearningStatus = useCallback(
    (material: LearningMaterial, nextStatus: ContentStatus, comment?: string) => {
      if (FRONTEND_ENV.dataSource === 'api') {
        const apiStatus = nextStatus === 'Pending Review' ? 'PendingReview' : nextStatus;
        void (async () => {
          try {
            await bargonjApiClient.patch(
              `/learning/materials/${encodeURIComponent(material.id)}/status`,
              {
                nextStatus: apiStatus,
                comment,
                expectedVersion: material.version,
              }
            );
            showToast('وضعیت درسنامه پس از تأیید سرور به‌روزرسانی شد.');
          } catch (err) {
            showToast(
              err instanceof ApiClientError
                ? err.message
                : 'تغییر وضعیت درسنامه در سرور ناموفق بود.',
              'error'
            );
          }
        })();
        return;
      }

      const check = checkStatusTransition({
        role: contentStore.activeRole,
        from: material.contentStatus,
        to: nextStatus,
        reviewComment: comment,
      });

      if (!check.allowed) {
        showToast(check.reason ?? 'این تغییر وضعیت مجاز نیست.', 'error');
        return;
      }

      const role = contentStore.activeRole;
      const action = statusToAction(nextStatus, material.contentStatus);
      const isReject = action === 'rejected';
      const today = createNowIsoDate();
      const note = isReject
        ? `رد شد و برای اصلاح بازگردانده شد: ${comment?.trim()}`
        : nextStatus === 'Published'
          ? 'محتوای آموزشی منتشر شد و در صفحه محصول نمایش داده می‌شود.'
          : nextStatus === 'Approved'
            ? 'محتوای آموزشی تأیید شد.'
            : nextStatus === 'Pending Review'
              ? 'محتوای آموزشی برای بررسی ارسال شد.'
              : 'محتوای آموزشی بایگانی شد.';

      setContentStore((prev) => ({
        ...prev,
        learningMaterials: prev.learningMaterials.map((m) => {
          if (m.id !== material.id) return m;
          const nextVersion = m.version + 1;
          return {
            ...m,
            contentStatus: nextStatus,
            lastUpdated: today,
            reviewComment: isReject
              ? comment?.trim()
              : nextStatus === 'Approved' || nextStatus === 'Published'
                ? undefined
                : m.reviewComment,
            needsResubmission: isReject,
            version: nextVersion,
            versionHistory: [
              createVersionEntry({
                version: nextVersion,
                role,
                summary: note,
                statusAfter: nextStatus,
              }),
              ...m.versionHistory,
            ],
          };
        }),
        activityLog: [
          createActivityEntry({
            role,
            entityType: 'learning',
            entityId: material.id,
            entityTitle: material.title,
            action,
            note,
          }),
          ...prev.activityLog,
        ],
      }));

      showToast(
        isReject
          ? 'درسنامه با یادداشت اصلاحی بازگردانده شد.'
          : nextStatus === 'Published'
            ? 'درسنامه منتشر شد و در صفحه محصول مرتبط در دسترس است.'
            : 'وضعیت درسنامه به‌روزرسانی شد.'
      );
    },
    [contentStore.activeRole, setContentStore, showToast]
  );

  const handleUpdateCategory = useCallback(
    (categoryId: ProductCategoryId, titleFa: string, description: string) => {
      const cleanTitle = titleFa.trim();
      const cleanDesc = description.trim();
      if (!cleanTitle) {
        showToast('عنوان دسته‌بندی نمی‌تواند خالی باشد.', 'error');
        return;
      }

      if (FRONTEND_ENV.dataSource === 'api') {
        void (async () => {
          try {
            const target = contentStore.categories.find((cat) => cat.id === categoryId);
            await bargonjApiClient.request(
              `/catalog/categories/${encodeURIComponent(categoryId)}`,
              {
                method: 'PUT',
                body: {
                  slug: target?.id ?? categoryId,
                  nameFa: cleanTitle,
                  description: cleanDesc || target?.description || undefined,
                },
              }
            );
            showToast('تغییرات دسته‌بندی پس از تأیید سرور ذخیره شد.');
          } catch (err) {
            showToast(
              err instanceof ApiClientError
                ? err.message
                : 'ذخیره دسته‌بندی در سرور ناموفق بود.',
              'error'
            );
          }
        })();
        return;
      }

      if (!canManageSettings(contentStore.activeRole)) {
        showToast('فقط مدیر ارشد اجازه ویرایش دسته‌بندی‌ها را دارد.', 'error');
        return;
      }

      setContentStore((prev) => ({
        ...prev,
        categories: prev.categories.map((cat) =>
          cat.id === categoryId
            ? { ...cat, titleFa: cleanTitle, description: cleanDesc || cat.description }
            : cat
        ),
        activityLog: [
          createActivityEntry({
            role: prev.activeRole,
            entityType: 'category',
            entityId: categoryId,
            entityTitle: cleanTitle,
            action: 'updated',
            note: 'عنوان و توضیح دسته‌بندی به‌روزرسانی شد.',
          }),
          ...prev.activityLog,
        ],
      }));

      showToast('تغییرات دسته‌بندی ذخیره شد.');
    },
    [contentStore.activeRole, contentStore.categories, setContentStore, showToast]
  );

  const handleToggleSourceRequirement = useCallback(
    (value: boolean) => {
      if (FRONTEND_ENV.dataSource === 'api') {
        void (async () => {
          try {
            await bargonjApiClient.request('/settings/requireSourceVerification', {
              method: 'PUT',
              body: { value, description: 'الزام تأیید منبع محتوا پیش از تأیید و انتشار' },
            });
            setContentStore((prev) => ({ ...prev, requireSourceVerification: value }));
            showToast('تنظیمات کنترل کیفیت در سرور ثبت شد.');
          } catch (err) {
            showToast(err instanceof ApiClientError ? err.message : 'ذخیره تنظیمات در سرور ناموفق بود.', 'error');
          }
        })();
        return;
      }

      if (!canManageSettings(contentStore.activeRole)) {
        showToast('فقط مدیر ارشد مجاز به تغییر تنظیمات کیفی است.', 'error');
        return;
      }
      setContentStore((prev) => ({
        ...prev,
        requireSourceVerification: value,
        activityLog: [
          createActivityEntry({
            role: prev.activeRole,
            entityType: 'settings',
            entityId: 'require-source',
            entityTitle: 'الزام تأیید منبع سؤال',
            action: 'updated',
            note: value
              ? 'تأیید منبع معتبر برای ثبت سؤال‌ها فعال شد.'
              : 'تأیید دستی منبع موقتاً غیرفعال شد (فقط در محیط نمایشی).',
          }),
          ...prev.activityLog,
        ],
      }));
      showToast('تنظیمات کنترل کیفیت ذخیره شد.');
    },
    [contentStore.activeRole, setContentStore, showToast]
  );

  const handleResetCmsData = useCallback(() => {
    if (FRONTEND_ENV.dataSource === 'api') {
      showToast('بازنشانی دمو در حالت عملیاتی مجاز نیست.', 'error');
      return;
    }
    if (!canManageSettings(contentStore.activeRole)) {
      showToast('فقط مدیر ارشد مجاز به بازنشانی داده‌های مدیریت محتوا است.', 'error');
      return;
    }
    const fresh = bargonjRepository.resetContentStore(baseDataset);
    setContentStore(fresh);
    showToast('داده‌های نمایشی پنل مدیریت محتوا به حالت اولیه بازنشانی شد.');
  }, [baseDataset, contentStore.activeRole, setContentStore, showToast]);

  return {
    handleChangeRole,
    handleSaveProduct,
    handleProductStatus,
    handleSaveQuestion,
    handleQuestionStatus,
    handleDuplicateQuestion,
    handleSaveLearning,
    handleLearningStatus,
    handleUpdateCategory,
    handleToggleSourceRequirement,
    handleResetCmsData,
  };
}
