import { useState, type ChangeEvent } from 'react';
import { History, Upload } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { uploadMediaAsset } from '../../services/api/storageUploadClient';
import type { LearningMaterial, Product, ProductCategory } from '../../types/domain';
import { validateLearningMaterialInput } from '../../utils/adminLogic';
import { DrawerShell } from '../ui/DrawerShell';
import { StatusBadge } from './StatusBadge';

export interface LearningFormValues {
  title: string;
  shortDescription: string;
  mainContent: string;
  relatedProductId: string;
  mediaType: 'none' | 'image' | 'video';
  mediaUrl: string;
  estimatedReadMinutes: number;
  learningObjectives: string[];
  isDemoContent: boolean;
  submitForReview: boolean;
}

interface AdminLearningDrawerProps {
  material: LearningMaterial | null;
  products: Product[];
  categories: ProductCategory[];
  onClose: () => void;
  onSave: (values: LearningFormValues, existingId?: string) => void;
}

export function AdminLearningDrawer({
  material,
  products,
  categories,
  onClose,
  onSave,
}: AdminLearningDrawerProps) {
  const { isApiAuthMode } = useAuth();
  const [drawerTab, setDrawerTab] = useState<'form' | 'history'>('form');
  const [title, setTitle] = useState(material?.title ?? '');
  const [shortDescription, setShortDescription] = useState(material?.shortDescription ?? '');
  const [mainContent, setMainContent] = useState(material?.mainContent ?? '');
  const [relatedProductId, setRelatedProductId] = useState(
    material?.relatedProductId ?? products[0]?.id ?? ''
  );
  const [mediaType, setMediaType] = useState<'none' | 'image' | 'video'>(
    material?.mediaType ?? 'none'
  );
  const [mediaUrl, setMediaUrl] = useState(material?.mediaUrl ?? '');
  const [estimatedReadMinutes, setEstimatedReadMinutes] = useState(
    material?.estimatedReadMinutes ?? 3
  );
  const [objectivesText, setObjectivesText] = useState(
    (material?.learningObjectives ?? []).join('\n')
  );
  const [isDemoContent, setIsDemoContent] = useState(material?.isDemoContent ?? true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [mediaError, setMediaError] = useState('');
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  const selectedProduct = products.find((p) => p.id === relatedProductId);
  const selectedCategory = categories.find((c) => c.id === selectedProduct?.category);

  const handleImageUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    setMediaError('');
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setMediaError('لطفاً فقط فایل تصویری انتخاب کنید.');
      return;
    }

    if (isApiAuthMode) {
      setIsUploadingMedia(true);
      setUploadProgress(0);
      try {
        const uploaded = await uploadMediaAsset({
          file,
          folder: 'learning-materials',
          visibility: 'public_tenant',
          onProgress: setUploadProgress,
        });
        setMediaType('image');
        setMediaUrl(uploaded.downloadUrl);
      } catch (err) {
        setMediaError(
          err instanceof Error
            ? err.message
            : 'بارگذاری تصویر در فضای ذخیره‌سازی سرور ناموفق بود.'
        );
      } finally {
        setIsUploadingMedia(false);
        setUploadProgress(null);
      }
      return;
    }

    if (file.size > 1_200_000) {
      setMediaError('حجم تصویر نمایشی باید کمتر از ۱٫۲ مگابایت باشد.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setMediaType('image');
        setMediaUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (submitForReview: boolean) => {
    const learningObjectives = objectivesText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    const validationErrors = validateLearningMaterialInput({
      title,
      shortDescription,
      mainContent,
      relatedProductId,
      estimatedReadMinutes,
      learningObjectives,
    });

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      setDrawerTab('form');
      return;
    }

    onSave(
      {
        title: title.trim(),
        shortDescription: shortDescription.trim(),
        mainContent: mainContent.trim(),
        relatedProductId,
        mediaType,
        mediaUrl: mediaUrl.trim(),
        estimatedReadMinutes,
        learningObjectives,
        isDemoContent,
        submitForReview,
      },
      material?.id
    );
  };

  return (
    <DrawerShell
      titleId="admin-learning-drawer-title"
      eyebrow={material ? `ویرایش محتوای آموزشی · ${material.id}` : 'افزودن محتوای آموزشی جدید'}
      title={material ? material.title : 'ثبت درسنامه مرتبط با محصول'}
      closeLabel="بستن فرم محتوای آموزشی"
      maxWidthClassName="max-w-2xl"
      onClose={onClose}
      footer={
        drawerTab === 'form' ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-[11px] text-ink-muted">
              کارمندان فقط محتوای آموزشی «منتشرشده» را مشاهده می‌کنند.
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleSubmit(false)}
                className="min-h-[42px] flex-1 rounded-xl border border-border-hairline bg-surface px-4 text-xs font-bold text-ink-primary hover:bg-surface-subtle sm:flex-none"
              >
                ذخیره پیش‌نویس
              </button>
              <button
                type="button"
                onClick={() => handleSubmit(true)}
                className="min-h-[42px] flex-1 rounded-xl bg-crimson-600 px-4 text-xs font-bold text-white hover:bg-crimson-700 sm:flex-none"
              >
                ارسال برای بررسی
              </button>
            </div>
          </div>
        ) : undefined
      }
    >
      {material ? (
        <div className="mb-4 flex items-center justify-between gap-3 border-b border-border-hairline pb-3">
          <div className="inline-flex rounded-xl bg-surface-subtle p-1">
            <button
              type="button"
              onClick={() => setDrawerTab('form')}
              className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold ${
                drawerTab === 'form' ? 'bg-surface text-ink-primary shadow-xs' : 'text-ink-muted'
              }`}
            >
              متن آموزش
            </button>
            <button
              type="button"
              onClick={() => setDrawerTab('history')}
              className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg px-3 text-xs font-semibold ${
                drawerTab === 'history' ? 'bg-surface text-ink-primary shadow-xs' : 'text-ink-muted'
              }`}
            >
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              تاریخچه نسخه
            </button>
          </div>
          <StatusBadge
            status={material.contentStatus}
            needsResubmission={material.needsResubmission}
            compact
          />
        </div>
      ) : null}

      {drawerTab === 'history' && material ? (
        <div className="space-y-3">
          {material.versionHistory.map((entry) => (
            <div key={entry.id} className="rounded-2xl bg-surface-subtle p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-ink-primary">
                  نسخه {entry.version} · {entry.author}
                </span>
                <StatusBadge status={entry.statusAfter} compact />
              </div>
              <p className="mt-1.5 text-ink-secondary">{entry.summary}</p>
              <p className="mt-1 text-[11px] text-ink-muted">{entry.timestamp}</p>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          <div>
            <label htmlFor="lm-title" className="mb-1.5 block text-xs font-bold text-ink-primary">
              عنوان آموزش *
            </label>
            <input
              id="lm-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3.5 text-sm focus:border-crimson-600 focus:bg-surface"
            />
            {errors.title ? <p className="mt-1 text-[11px] font-medium text-crimson-600">{errors.title}</p> : null}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="lm-product" className="mb-1.5 block text-xs font-bold text-ink-primary">
                محصول مرتبط *
              </label>
              <select
                id="lm-product"
                value={relatedProductId}
                onChange={(e) => setRelatedProductId(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3 text-sm"
              >
                {products.map((prod) => (
                  <option key={prod.id} value={prod.id}>
                    {prod.name}
                  </option>
                ))}
              </select>
              {selectedCategory ? (
                <p className="mt-1 text-[11px] text-ink-muted">دسته: {selectedCategory.titleFa}</p>
              ) : null}
            </div>

            <div>
              <label htmlFor="lm-minutes" className="mb-1.5 block text-xs font-bold text-ink-primary">
                زمان تقریبی مطالعه (دقیقه) *
              </label>
              <input
                id="lm-minutes"
                type="number"
                min={1}
                max={60}
                value={estimatedReadMinutes}
                onChange={(e) => setEstimatedReadMinutes(Number(e.target.value) || 1)}
                className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3 text-sm tabular-nums"
              />
              {errors.estimatedReadMinutes ? (
                <p className="mt-1 text-[11px] font-medium text-crimson-600">{errors.estimatedReadMinutes}</p>
              ) : null}
            </div>
          </div>

          <div>
            <label htmlFor="lm-short" className="mb-1.5 block text-xs font-bold text-ink-primary">
              توضیح کوتاه *
            </label>
            <input
              id="lm-short"
              type="text"
              value={shortDescription}
              onChange={(e) => setShortDescription(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3.5 text-sm"
            />
            {errors.shortDescription ? (
              <p className="mt-1 text-[11px] font-medium text-crimson-600">{errors.shortDescription}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="lm-content" className="mb-1.5 block text-xs font-bold text-ink-primary">
              محتوای اصلی *
            </label>
            <textarea
              id="lm-content"
              rows={4}
              value={mainContent}
              onChange={(e) => setMainContent(e.target.value)}
              className="w-full rounded-xl border border-border-hairline bg-surface-subtle p-3.5 text-sm leading-7"
            />
            {errors.mainContent ? (
              <p className="mt-1 text-[11px] font-medium text-crimson-600">{errors.mainContent}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="lm-objectives" className="mb-1.5 block text-xs font-bold text-ink-primary">
              اهداف یادگیری (هر هدف در یک خط) *
            </label>
            <textarea
              id="lm-objectives"
              rows={2}
              value={objectivesText}
              onChange={(e) => setObjectivesText(e.target.value)}
              placeholder="درک نکات نگهداری صحیح&#10;پاسخ دقیق به مشتری"
              className="w-full rounded-xl border border-border-hairline bg-surface-subtle p-3 text-xs leading-6"
            />
            {errors.learningObjectives ? (
              <p className="mt-1 text-[11px] font-medium text-crimson-600">{errors.learningObjectives}</p>
            ) : null}
          </div>

          <div className="space-y-3 rounded-2xl border border-border-hairline bg-surface-subtle/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-ink-primary">رسانه آموزشی (اختیاری)</span>
              <div className="inline-flex gap-1 rounded-lg bg-surface p-0.5 text-[11px]">
                {([
                  { id: 'none', label: 'بدون رسانه' },
                  { id: 'image', label: 'تصویر' },
                  { id: 'video', label: 'جایگاه ویدیو' },
                ] as const).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setMediaType(item.id)}
                    className={`rounded-md px-2.5 py-1 font-semibold ${
                      mediaType === item.id ? 'bg-crimson-600 text-white' : 'text-ink-muted'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {mediaType === 'image' ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-3">
                  <label className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-surface px-3 py-2 text-xs font-semibold text-crimson-600 shadow-xs ${isUploadingMedia ? 'opacity-60 pointer-events-none' : ''}`}>
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isUploadingMedia ? `در حال بارگذاری... ${uploadProgress ?? 0}%` : 'بارگذاری تصویر'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleImageUpload(e)}
                      disabled={isUploadingMedia}
                      className="sr-only"
                    />
                  </label>
                  {mediaUrl ? (
                    <img
                      src={mediaUrl}
                      alt="پیش‌نمایش"
                      loading="lazy"
                      decoding="async"
                      className="h-14 w-24 rounded-lg object-cover border border-border-hairline"
                    />
                  ) : null}
                </div>
                {mediaError ? (
                  <p className="text-[11px] font-medium text-crimson-600">{mediaError}</p>
                ) : null}
              </div>
            ) : null}

            {mediaType === 'video' ? (
              <input
                type="url"
                dir="ltr"
                value={mediaUrl}
                onChange={(e) => setMediaUrl(e.target.value)}
                placeholder="https://... (اختیاری — جایگاه ویدیو)"
                className="min-h-[38px] w-full rounded-xl border border-border-hairline bg-surface px-3 text-xs"
              />
            ) : null}
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-ink-secondary">
            <input
              type="checkbox"
              checked={isDemoContent}
              onChange={(e) => setIsDemoContent(e.target.checked)}
              className="h-4 w-4 accent-amber-warm-600"
            />
            <span>علامت‌گذاری به‌عنوان محتوای نمایشی</span>
          </label>
        </div>
      )}
    </DrawerShell>
  );
}
