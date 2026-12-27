import { useState, type ChangeEvent } from 'react';
import { History, Plus, Trash2, Upload } from 'lucide-react';
import { ASSET_PATHS } from '../../data/demoData';
import { useAuth } from '../../context/AuthContext';
import { uploadMediaAsset } from '../../services/api/storageUploadClient';
import type {
  NutritionalInfoItem,
  Product,
  ProductCategory,
  ProductCategoryId,
  UserRole,
} from '../../types/domain';
import { resolveStatusAfterEdit, validateProductInput } from '../../utils/adminLogic';
import { DrawerShell } from '../ui/DrawerShell';
import { StatusBadge } from './StatusBadge';

export interface ProductFormValues {
  name: string;
  nameEn: string;
  category: ProductCategoryId;
  brandFa: string;
  brandEn: string;
  skuCode: string;
  image?: string;
  shortDescription: string;
  description: string;
  features: string[];
  ingredients: string[];
  nutritionalInformation: NutritionalInfoItem[];
  storageConditions: string;
  servingSize: string;
  shelfLife: string;
  sellingPoints: string[];
  isNew: boolean;
  isDemoContent: boolean;
  submitForReview: boolean;
}

interface AdminProductDrawerProps {
  product: Product | null;
  categories: ProductCategory[];
  activeRole: UserRole;
  onClose: () => void;
  onSave: (values: ProductFormValues, existingId?: string) => void;
}

const PRESET_IMAGES = [
  { label: 'ماست', url: ASSET_PATHS.productYogurt },
  { label: 'پنیر', url: ASSET_PATHS.productCheese },
  { label: 'شیر', url: ASSET_PATHS.productMilk },
  { label: 'خامه و کره', url: ASSET_PATHS.productCreamButter },
  { label: 'بستنی', url: ASSET_PATHS.productIceCream },
  { label: 'شیرینی', url: ASSET_PATHS.productConfectionery },
  { label: 'نان', url: ASSET_PATHS.productBread },
  { label: 'پروتئینی', url: ASSET_PATHS.productColdcuts },
  { label: 'نوشیدنی', url: ASSET_PATHS.productJuice },
];

export function AdminProductDrawer({
  product,
  categories,
  activeRole,
  onClose,
  onSave,
}: AdminProductDrawerProps) {
  const { isApiAuthMode } = useAuth();
  const [drawerTab, setDrawerTab] = useState<'form' | 'history'>('form');
  const [name, setName] = useState(product?.name ?? '');
  const [nameEn, setNameEn] = useState(product?.nameEn ?? '');
  const [category, setCategory] = useState<ProductCategoryId>(product?.category ?? categories[0]?.id ?? 'yogurt');
  const [brandFa, setBrandFa] = useState(product?.brandFa ?? 'کاله (نمونه)');
  const [brandEn, setBrandEn] = useState(product?.brandEn ?? 'Kalleh Demo');
  const [skuCode, setSkuCode] = useState(product?.skuCode ?? '');
  const [image, setImage] = useState<string>(product?.image ?? '');
  const [shortDescription, setShortDescription] = useState(product?.shortDescription ?? '');
  const [description, setDescription] = useState(product?.description ?? '');
  const [featuresText, setFeaturesText] = useState((product?.features ?? []).join('\n'));
  const [ingredientsText, setIngredientsText] = useState((product?.ingredients ?? []).join('\n'));
  const [sellingPointsText, setSellingPointsText] = useState((product?.sellingPoints ?? []).join('\n'));
  const [storageConditions, setStorageConditions] = useState(product?.storageConditions ?? '');
  const [servingSize, setServingSize] = useState(product?.servingSize ?? '');
  const [shelfLife, setShelfLife] = useState(product?.shelfLife ?? '');
  const [nutritionRows, setNutritionRows] = useState<NutritionalInfoItem[]>(
    product?.nutritionalInformation ?? [{ label: 'انرژی (نمایشی)', value: '', note: 'در ۱۰۰ گرم' }]
  );
  const [isNew, setIsNew] = useState(product?.isNew ?? false);
  const [isDemoContent, setIsDemoContent] = useState(product?.isDemoContent ?? true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [imageError, setImageError] = useState('');
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  const handleImageUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    setImageError('');
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setImageError('لطفاً فقط فایل تصویری انتخاب کنید.');
      return;
    }

    if (isApiAuthMode) {
      setIsUploadingImage(true);
      setUploadProgress(0);
      try {
        const uploaded = await uploadMediaAsset({
          file,
          folder: 'products',
          visibility: 'public_tenant',
          onProgress: setUploadProgress,
        });
        setImage(uploaded.downloadUrl);
      } catch (err) {
        setImageError(
          err instanceof Error
            ? err.message
            : 'بارگذاری تصویر در فضای ذخیره‌سازی سرور ناموفق بود.'
        );
      } finally {
        setIsUploadingImage(false);
        setUploadProgress(null);
      }
      return;
    }

    if (file.size > 1_200_000) {
      setImageError('حجم تصویر نمایشی باید کمتر از ۱٫۲ مگابایت باشد.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (submitForReview: boolean) => {
    const features = featuresText.split('\n').map((l) => l.trim()).filter(Boolean);
    const ingredients = ingredientsText.split('\n').map((l) => l.trim()).filter(Boolean);
    const sellingPoints = sellingPointsText.split('\n').map((l) => l.trim()).filter(Boolean);

    const validationErrors = validateProductInput({
      name,
      nameEn,
      category,
      brandFa,
      brandEn,
      skuCode,
      shortDescription,
      description,
      features,
      ingredients,
      storageConditions,
    });

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      setDrawerTab('form');
      return;
    }

    const cleanedNutrition = nutritionRows.filter(
      (row) => row.label.trim().length > 0 && row.value.trim().length > 0
    );

    onSave(
      {
        name: name.trim(),
        nameEn: nameEn.trim() || 'Demo Product',
        category,
        brandFa: brandFa.trim(),
        brandEn: brandEn.trim() || 'Demo Brand',
        skuCode: skuCode.trim() || `SL-${Math.floor(100 + Math.random() * 899)}`,
        image: image || undefined,
        shortDescription: shortDescription.trim(),
        description: description.trim(),
        features,
        ingredients,
        nutritionalInformation: cleanedNutrition,
        storageConditions: storageConditions.trim(),
        servingSize: servingSize.trim(),
        shelfLife: shelfLife.trim(),
        sellingPoints: sellingPoints.length > 0 ? sellingPoints : ['جزئیات فروش پس از بازبینی نهایی تکمیل می‌شود.'],
        isNew,
        isDemoContent,
        submitForReview,
      },
      product?.id
    );
  };

  const willResetToReview = product && (product.contentStatus === 'Published' || product.contentStatus === 'Approved');
  const nextStatusLabel = resolveStatusAfterEdit(product?.contentStatus);

  return (
    <DrawerShell
      titleId="admin-product-drawer-title"
      eyebrow={product ? `ویرایش محصول · نسخه ${product.version ?? 1}` : 'افزودن محصول جدید'}
      title={product ? product.name : 'ثبت محصول تازه (پیش‌نویس)'}
      closeLabel="بستن فرم محصول"
      maxWidthClassName="max-w-2xl"
      onClose={onClose}
      footer={
        drawerTab === 'form' ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-[11px] text-ink-muted">
              {willResetToReview
                ? 'پس از ذخیره تغییرات، محصول برای بررسی مجدد ارسال می‌شود.'
                : `نقش فعال: ${activeRole === 'admin' ? 'مدیر ارشد' : 'مدیر محتوا'} · انتشار خودکار غیرفعال است.`}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleSubmit(false)}
                className="min-h-[42px] flex-1 rounded-xl border border-border-hairline bg-surface px-4 py-2 text-xs font-bold text-ink-primary hover:bg-surface-subtle sm:flex-none whitespace-nowrap"
              >
                {willResetToReview ? 'ذخیره و ارسال برای بازبینی' : 'ذخیره پیش‌نویس'}
              </button>
              <button
                type="button"
                onClick={() => handleSubmit(true)}
                className="min-h-[42px] flex-1 rounded-xl bg-crimson-600 px-4 py-2 text-xs font-bold text-white hover:bg-crimson-700 sm:flex-none whitespace-nowrap"
              >
                ارسال برای بررسی
              </button>
            </div>
          </div>
        ) : undefined
      }
    >
      {product ? (
        <div className="mb-4 flex items-center justify-between gap-3 border-b border-border-hairline pb-3">
          <div className="inline-flex rounded-xl bg-surface-subtle p-1">
            <button
              type="button"
              onClick={() => setDrawerTab('form')}
              className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold ${
                drawerTab === 'form' ? 'bg-surface text-ink-primary shadow-xs' : 'text-ink-muted'
              }`}
            >
              اطلاعات محصول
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
          <StatusBadge status={product.contentStatus} needsResubmission={product.needsResubmission} compact />
        </div>
      ) : null}

      {drawerTab === 'history' && product ? (
        <div className="space-y-3">
          {(product.versionHistory ?? []).length === 0 ? (
            <p className="text-xs text-ink-muted">سابقه تغییری برای این محصول ثبت نشده است.</p>
          ) : (
            (product.versionHistory ?? []).map((entry) => (
              <div key={entry.id} className="rounded-2xl bg-surface-subtle p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-ink-primary">نسخه {entry.version} · {entry.author}</span>
                  <StatusBadge status={entry.statusAfter} compact />
                </div>
                <p className="mt-1.5 text-ink-secondary">{entry.summary}</p>
                <p className="mt-1 text-[11px] text-ink-muted">{entry.timestamp}</p>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {willResetToReview ? (
            <div className="rounded-2xl bg-amber-warm-50 p-3.5 text-xs leading-6 text-amber-warm-700">
              این محصول در وضعیت «{product.contentStatus === 'Published' ? 'منتشرشده' : 'تأییدشده'}» است. برای حفظ دقت محتوا، هرگونه ویرایش آن را دوباره به وضعیت «{nextStatusLabel === 'Pending Review' ? 'در انتظار بررسی' : nextStatusLabel}» برمی‌گرداند.
            </div>
          ) : null}

          {product?.reviewComment ? (
            <div className="rounded-2xl bg-crimson-50 p-3.5 text-xs leading-6 text-crimson-700">
              <strong className="font-bold">یادداشت بازبین: </strong>
              {product.reviewComment}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="prod-name" className="mb-1.5 block text-xs font-bold text-ink-primary">
                نام محصول (فارسی) *
              </label>
              <input
                id="prod-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثال: ماست یونانی کم‌چرب عسلی"
                className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3.5 text-sm text-ink-primary focus:border-crimson-600 focus:bg-surface"
              />
              {errors.name ? <p className="mt-1 text-[11px] font-medium text-crimson-600">{errors.name}</p> : null}
            </div>

            <div>
              <label htmlFor="prod-name-en" className="mb-1.5 block text-xs font-bold text-ink-primary">
                نام انگلیسی
              </label>
              <input
                id="prod-name-en"
                type="text"
                dir="ltr"
                value={nameEn}
                onChange={(e) => setNameEn(e.target.value)}
                placeholder="Low-Fat Greek Yogurt"
                className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3.5 text-sm text-ink-primary focus:border-crimson-600 focus:bg-surface"
              />
            </div>

            <div>
              <label htmlFor="prod-category" className="mb-1.5 block text-xs font-bold text-ink-primary">
                دسته‌بندی *
              </label>
              <select
                id="prod-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ProductCategoryId)}
                className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3 text-sm text-ink-primary focus:border-crimson-600 focus:bg-surface"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.titleFa} ({cat.titleEn})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="prod-brand-fa" className="mb-1.5 block text-xs font-bold text-ink-primary">
                برند (فارسی) *
              </label>
              <input
                id="prod-brand-fa"
                type="text"
                value={brandFa}
                onChange={(e) => setBrandFa(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3.5 text-sm text-ink-primary focus:border-crimson-600 focus:bg-surface"
              />
              {errors.brandFa ? <p className="mt-1 text-[11px] font-medium text-crimson-600">{errors.brandFa}</p> : null}
            </div>

            <div>
              <label htmlFor="prod-sku" className="mb-1.5 block text-xs font-bold text-ink-primary">
                کد محصول (SKU)
              </label>
              <input
                id="prod-sku"
                type="text"
                dir="ltr"
                value={skuCode}
                onChange={(e) => setSkuCode(e.target.value)}
                placeholder="KL-YG-505"
                className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3.5 text-sm text-ink-primary focus:border-crimson-600 focus:bg-surface"
              />
            </div>
          </div>

          {/* Image Upload & Preset Picker */}
          <div className="space-y-2.5 rounded-2xl border border-border-hairline bg-surface-subtle/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-ink-primary">تصویر محصول</span>
              <label className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg bg-surface px-3 text-xs font-semibold text-crimson-600 shadow-xs hover:bg-crimson-50 ${isUploadingImage ? 'opacity-60 pointer-events-none' : ''}`}>
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isUploadingImage ? `در حال بارگذاری... ${uploadProgress ?? 0}%` : 'بارگذاری تصویر'}</span>
                <input type="file" accept="image/*" disabled={isUploadingImage} onChange={(e) => void handleImageUpload(e)} className="sr-only" />
              </label>
            </div>
            {uploadProgress !== null ? (
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface">
                <div className="h-full bg-crimson-600 transition-all" style={{ width: `${uploadProgress}%` }} />
              </div>
            ) : null}
            {imageError ? <p className="text-[11px] font-medium text-crimson-600">{imageError}</p> : null}

            <div className="flex flex-wrap items-center gap-2">
              {PRESET_IMAGES.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setImage(preset.url)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    image === preset.url
                      ? 'bg-crimson-600 text-white'
                      : 'bg-surface text-ink-secondary hover:bg-[#ECE7DF]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
              {image ? (
                <button
                  type="button"
                  onClick={() => setImage('')}
                  className="rounded-lg px-2 py-1 text-[11px] font-semibold text-ink-muted hover:text-crimson-600"
                >
                  حذف تصویر
                </button>
              ) : null}
            </div>
            {image ? (
              <div className="h-28 w-44 overflow-hidden rounded-xl border border-border-hairline bg-surface">
                <img
                  src={image}
                  alt="پیش‌نمایش تصویر محصول"
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover"
                />
              </div>
            ) : null}
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="prod-short-desc" className="mb-1.5 block text-xs font-bold text-ink-primary">
                توضیح کوتاه *
              </label>
              <input
                id="prod-short-desc"
                type="text"
                value={shortDescription}
                onChange={(e) => setShortDescription(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3.5 text-sm text-ink-primary focus:border-crimson-600 focus:bg-surface"
              />
              {errors.shortDescription ? (
                <p className="mt-1 text-[11px] font-medium text-crimson-600">{errors.shortDescription}</p>
              ) : null}
            </div>

            <div>
              <label htmlFor="prod-desc" className="mb-1.5 block text-xs font-bold text-ink-primary">
                توضیحات کامل *
              </label>
              <textarea
                id="prod-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-xl border border-border-hairline bg-surface-subtle p-3.5 text-sm leading-6 text-ink-primary focus:border-crimson-600 focus:bg-surface"
              />
              {errors.description ? (
                <p className="mt-1 text-[11px] font-medium text-crimson-600">{errors.description}</p>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prod-features" className="mb-1.5 block text-xs font-bold text-ink-primary">
                  ویژگی‌های کلیدی (هر مورد در یک خط) *
                </label>
                <textarea
                  id="prod-features"
                  rows={3}
                  value={featuresText}
                  onChange={(e) => setFeaturesText(e.target.value)}
                  placeholder="بافت غلیظ&#10;مناسب صبحانه"
                  className="w-full rounded-xl border border-border-hairline bg-surface-subtle p-3 text-xs leading-6 text-ink-primary focus:border-crimson-600 focus:bg-surface"
                />
                {errors.features ? (
                  <p className="mt-1 text-[11px] font-medium text-crimson-600">{errors.features}</p>
                ) : null}
              </div>

              <div>
                <label htmlFor="prod-ingredients" className="mb-1.5 block text-xs font-bold text-ink-primary">
                  ترکیبات (هر مورد در یک خط)
                </label>
                <textarea
                  id="prod-ingredients"
                  rows={3}
                  value={ingredientsText}
                  onChange={(e) => setIngredientsText(e.target.value)}
                  placeholder="شیر تازه پاستوریزه&#10;کشت زنده ماست"
                  className="w-full rounded-xl border border-border-hairline bg-surface-subtle p-3 text-xs leading-6 text-ink-primary focus:border-crimson-600 focus:bg-surface"
                />
              </div>
            </div>

            {/* Nutritional Information Dynamic Rows */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-ink-primary">اطلاعات تغذیه‌ای</span>
                <button
                  type="button"
                  onClick={() =>
                    setNutritionRows((prev) => [...prev, { label: '', value: '', note: 'در ۱۰۰ گرم' }])
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-crimson-600 hover:text-crimson-700"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>افزودن ردیف</span>
                </button>
              </div>
              {nutritionRows.map((row, index) => (
                <div key={`nut-${index}`} className="grid grid-cols-12 gap-2">
                  <input
                    type="text"
                    value={row.label}
                    onChange={(e) =>
                      setNutritionRows((prev) =>
                        prev.map((item, i) => (i === index ? { ...item, label: e.target.value } : item))
                      )
                    }
                    placeholder="عنوان (مثلاً پروتئین)"
                    aria-label={`عنوان تغذیه ردیف ${index + 1}`}
                    className="col-span-5 min-h-[38px] rounded-xl border border-border-hairline bg-surface-subtle px-2.5 text-xs"
                  />
                  <input
                    type="text"
                    value={row.value}
                    onChange={(e) =>
                      setNutritionRows((prev) =>
                        prev.map((item, i) => (i === index ? { ...item, value: e.target.value } : item))
                      )
                    }
                    placeholder="مقدار"
                    aria-label={`مقدار تغذیه ردیف ${index + 1}`}
                    className="col-span-4 min-h-[38px] rounded-xl border border-border-hairline bg-surface-subtle px-2.5 text-xs"
                  />
                  <input
                    type="text"
                    value={row.note ?? ''}
                    onChange={(e) =>
                      setNutritionRows((prev) =>
                        prev.map((item, i) => (i === index ? { ...item, note: e.target.value } : item))
                      )
                    }
                    placeholder="توضیح"
                    aria-label={`توضیح تغذیه ردیف ${index + 1}`}
                    className="col-span-2 min-h-[38px] rounded-xl border border-border-hairline bg-surface-subtle px-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setNutritionRows((prev) => prev.filter((_, i) => i !== index))}
                    aria-label={`حذف ردیف تغذیه ${index + 1}`}
                    className="col-span-1 flex items-center justify-center rounded-xl text-ink-muted hover:bg-crimson-50 hover:text-crimson-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>

            <div>
              <label htmlFor="prod-storage" className="mb-1.5 block text-xs font-bold text-ink-primary">
                شرایط نگهداری
              </label>
              <input
                id="prod-storage"
                type="text"
                value={storageConditions}
                onChange={(e) => setStorageConditions(e.target.value)}
                placeholder="مثال: در دمای ۲ تا ۶ درجه سانتی‌گراد نگهداری شود."
                className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3.5 text-sm text-ink-primary focus:border-crimson-600 focus:bg-surface"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prod-serving" className="mb-1.5 block text-xs font-bold text-ink-primary">
                  وزن / حجم
                </label>
                <input
                  id="prod-serving"
                  type="text"
                  value={servingSize}
                  onChange={(e) => setServingSize(e.target.value)}
                  placeholder="۵۰۰ گرم"
                  className="min-h-[40px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3 text-xs"
                />
              </div>
              <div>
                <label htmlFor="prod-shelf" className="mb-1.5 block text-xs font-bold text-ink-primary">
                  ماندگاری تقریبی
                </label>
                <input
                  id="prod-shelf"
                  type="text"
                  value={shelfLife}
                  onChange={(e) => setShelfLife(e.target.value)}
                  placeholder="۲۱ روز یخچالی"
                  className="min-h-[40px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3 text-xs"
                />
              </div>
            </div>

            <div>
              <label htmlFor="prod-selling" className="mb-1.5 block text-xs font-bold text-ink-primary">
                نکات معرفی و فروش (هر مورد در یک خط)
              </label>
              <textarea
                id="prod-selling"
                rows={2}
                value={sellingPointsText}
                onChange={(e) => setSellingPointsText(e.target.value)}
                className="w-full rounded-xl border border-border-hairline bg-surface-subtle p-3 text-xs leading-6 text-ink-primary focus:border-crimson-600 focus:bg-surface"
              />
            </div>

            <div className="flex flex-wrap gap-4 pt-1">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink-primary">
                <input
                  type="checkbox"
                  checked={isNew}
                  onChange={(e) => setIsNew(e.target.checked)}
                  className="h-4 w-4 accent-crimson-600"
                />
                <span>علامت‌گذاری به‌عنوان «محصول جدید»</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink-secondary">
                <input
                  type="checkbox"
                  checked={isDemoContent}
                  onChange={(e) => setIsDemoContent(e.target.checked)}
                  className="h-4 w-4 accent-amber-warm-600"
                />
                <span>برچسب داده نمایشی (غیررسمی)</span>
              </label>
            </div>
          </div>
        </div>
      )}
    </DrawerShell>
  );
}
