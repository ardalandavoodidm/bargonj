import { useCallback, useEffect, useState, type ChangeEvent } from 'react';
import { HardDrive, Lock, RefreshCw, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { ApiClientError, bargonjApiClient } from '../../../services/api/apiClient';
import {
  cleanupOrphanMedia,
  uploadMediaAsset,
  type MediaAssetDto,
  type MediaVisibility,
} from '../../../services/api/storageUploadClient';

/**
 * Independent Media Library backed by /api/v1/storage/* (replaces Firebase Storage).
 * Includes real upload progress bar, confidential flag, unused filter, and orphan cleanup.
 */
export function AdminMediaSection() {
  const { isApiAuthMode } = useAuth();
  const [assets, setAssets] = useState<MediaAssetDto[]>([]);
  const [search, setSearch] = useState('');
  const [unusedOnly, setUnusedOnly] = useState(false);
  const [visibility, setVisibility] = useState<MediaVisibility>('public_tenant');
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadAssets = useCallback(async () => {
    if (!isApiAuthMode) return;
    setLoading(true);
    setError(null);
    try {
      const res = await bargonjApiClient.get<MediaAssetDto[]>('/storage/assets', {
        query: {
          page: 1,
          pageSize: 24,
          search: search.trim() || undefined,
          unusedOnly: unusedOnly ? 'true' : undefined,
        },
      });
      setAssets(res.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'دریافت کتابخانه فایل‌ها ناموفق بود.');
    } finally {
      setLoading(false);
    }
  }, [isApiAuthMode, search, unusedOnly]);

  useEffect(() => {
    void loadAssets();
  }, [loadAssets]);

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setMessage(null);
    setUploadProgress(0);
    try {
      const uploaded = await uploadMediaAsset({
        file,
        folder: 'cms-media',
        visibility,
        onProgress: setUploadProgress,
      });
      setMessage(
        `فایل «${uploaded.originalName}» ذخیره شد${uploaded.isOptimizedWebp ? ' و به WebP بهینه شد.' : '.'}`,
      );
      await loadAssets();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'آپلود فایل ناموفق بود.');
    } finally {
      setUploadProgress(null);
      e.target.value = '';
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    setMessage(null);
    try {
      await bargonjApiClient.delete(`/storage/assets/${encodeURIComponent(id)}`);
      setMessage('فایل از فضای ذخیره‌سازی سرور حذف شد.');
      await loadAssets();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'حذف فایل ناموفق بود.');
    }
  };

  const handleCleanupOrphans = async () => {
    setError(null);
    setMessage(null);
    try {
      const res = await cleanupOrphanMedia(24);
      setMessage(`${res.deletedCount} فایل بلااستفاده پاک‌سازی شد.`);
      await loadAssets();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'پاک‌سازی فایل‌های بلااستفاده ناموفق بود.');
    }
  };

  if (!isApiAuthMode) {
    return (
      <section className="rounded-3xl border border-border-hairline bg-surface p-6 text-sm text-ink-secondary shadow-[var(--shadow-card)]">
        کتابخانه فایل مستقل (VPS / Object Storage خودمیزبان با تبدیل WebP، Thumbnail و دانلود محرمانه امضاشده) در حالت متصل به سرور عملیاتی (`VITE_DATA_SOURCE=api`) فعال است.
      </section>
    );
  }

  return (
    <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <HardDrive className="h-4.5 w-4.5 text-crimson-600" aria-hidden="true" />
          <h3 className="text-base font-bold text-ink-primary">
            مدیریت فایل‌ها و رسانه مستقل (جایگزین Firebase Storage)
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={visibility}
            onChange={(e) => setVisibility(e.target.value as MediaVisibility)}
            className="min-h-[36px] rounded-xl border border-border-hairline bg-surface px-2.5 text-xs"
          >
            <option value="public_tenant">دسترسی سازمانی</option>
            <option value="confidential">محرمانه (لینک امضاشده)</option>
          </select>
          <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl bg-crimson-600 px-3 text-xs font-bold text-white hover:bg-crimson-700">
            <Upload className="h-3.5 w-3.5" />
            <span>آپلود فایل</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,application/pdf,.csv,.xlsx"
              onChange={(e) => void handleUpload(e)}
              className="sr-only"
            />
          </label>
          <button
            type="button"
            onClick={() => void handleCleanupOrphans()}
            className="min-h-[36px] rounded-xl border border-border-hairline px-3 text-xs font-semibold text-ink-secondary hover:bg-surface-subtle"
          >
            پاک‌سازی فایل‌های بلااستفاده
          </button>
        </div>
      </div>

      {uploadProgress !== null ? (
        <div className="space-y-1">
          <div className="flex justify-between text-[11px] font-semibold text-ink-secondary">
            <span>در حال بارگذاری و بررسی امنیتی فایل...</span>
            <span className="tabular-nums">{uploadProgress}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-surface-subtle">
            <div
              className="h-full bg-crimson-600 transition-all"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="rounded-2xl border border-crimson-200 bg-crimson-50 p-3 text-xs font-semibold text-crimson-700">
          {error}
        </div>
      ) : null}
      {message ? (
        <div className="rounded-2xl border border-success-200 bg-success-50 p-3 text-xs font-semibold text-success-700">
          {message}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="جست‌وجو در نام فایل..."
          className="min-h-[36px] flex-1 rounded-xl border border-border-hairline bg-surface px-3 text-xs"
        />
        <label className="inline-flex items-center gap-1.5 text-xs text-ink-secondary">
          <input type="checkbox" checked={unusedOnly} onChange={(e) => setUnusedOnly(e.target.checked)} />
          <span>فقط فایل‌های بلااستفاده</span>
        </label>
        <button
          type="button"
          onClick={() => void loadAssets()}
          disabled={loading}
          className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-surface-subtle px-3 text-xs font-semibold"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>تازه‌سازی</span>
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {assets.map((asset) => (
          <div key={asset.id} className="rounded-2xl border border-border-hairline p-3 text-xs space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-bold text-ink-primary">{asset.originalName}</span>
              {asset.visibility === 'confidential' ? (
                <Lock className="h-3.5 w-3.5 shrink-0 text-amber-warm-700" aria-label="محرمانه" />
              ) : null}
            </div>
            <div className="flex flex-wrap gap-1.5 text-[10px] text-ink-muted">
              <span className="rounded-md bg-surface-subtle px-1.5 py-0.5">{asset.mimeType}</span>
              <span className="tabular-nums rounded-md bg-surface-subtle px-1.5 py-0.5">
                {Math.max(1, Math.round(asset.sizeBytes / 1024))} KB
              </span>
              {asset.isOptimizedWebp ? (
                <span className="rounded-md bg-success-50 px-1.5 py-0.5 text-success-700 font-semibold">WebP</span>
              ) : null}
            </div>
            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-ink-muted">ارجاع فعال: {asset.referenceCount}</span>
              <button
                type="button"
                disabled={asset.referenceCount > 0}
                onClick={() => void handleDelete(asset.id)}
                className="inline-flex items-center gap-1 rounded-lg bg-crimson-50 px-2 py-1 text-[11px] font-bold text-crimson-700 disabled:opacity-40"
              >
                <Trash2 className="h-3 w-3" />
                حذف
              </button>
            </div>
          </div>
        ))}
        {assets.length === 0 && !loading ? (
          <div className="col-span-full py-8 text-center text-xs text-ink-muted">
            فایلی در فضای ذخیره‌سازی یافت نشد.
          </div>
        ) : null}
      </div>
    </section>
  );
}
