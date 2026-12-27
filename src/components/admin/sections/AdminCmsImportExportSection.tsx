import { useState, type ChangeEvent } from 'react';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';
import { FRONTEND_ENV } from '../../../config/environment';
import { useAuth } from '../../../context/AuthContext';
import { bargonjApiClient } from '../../../services/api/apiClient';

interface ImportJobResponse {
  id: string;
  entityType: string;
  format: string;
  status: string;
  totalRows: number;
  successRows: number;
  errorRows: number;
  errorReport?: Array<{ rowNumber: number; field: string; message: string }>;
}

/**
 * Bulk CSV / Excel Import & Export panel backed by /api/v1/cms-transfer/*.
 */
export function AdminCmsImportExportSection() {
  const { isApiAuthMode } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [job, setJob] = useState<ImportJobResponse | null>(null);

  const handleImport = async (entity: 'products' | 'questions', e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    setJob(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const baseUrl = FRONTEND_ENV.apiBaseUrl.replace(/\/+$/, '');
      const accessToken = bargonjApiClient.getCurrentAccessToken();
      const res = await fetch(`${baseUrl}/cms-transfer/${entity}/import`, {
        method: 'POST',
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
        body: formData,
        credentials: 'same-origin',
      });
      const json = (await res.json()) as {
        success?: boolean;
        data?: ImportJobResponse;
        error?: { message?: string };
      };
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error?.message ?? 'ورود گروهی فایل ناموفق بود.');
      }
      setJob(json.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ورود گروهی فایل ناموفق بود.');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleExport = async (entity: 'products' | 'questions', format: 'csv' | 'xlsx') => {
    setError(null);
    try {
      const baseUrl = FRONTEND_ENV.apiBaseUrl.replace(/\/+$/, '');
      const accessToken = bargonjApiClient.getCurrentAccessToken();
      const res = await fetch(`${baseUrl}/cms-transfer/${entity}/export?format=${format}`, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
        credentials: 'same-origin',
      });
      if (!res.ok) throw new Error('دریافت خروجی ناموفق بود.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bargonj-${entity}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'دریافت خروجی ناموفق بود.');
    }
  };

  if (!isApiAuthMode) {
    return (
      <section className="rounded-3xl border border-border-hairline bg-surface p-6 text-sm text-ink-secondary shadow-[var(--shadow-card)]">
        ورود و خروج گروهی Excel و CSV همراه با گزارش اعتبارسنجی ردیف‌به‌ردیف در حالت متصل به سرور عملیاتی (`VITE_DATA_SOURCE=api`) فعال است.
      </section>
    );
  }

  return (
    <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] space-y-4">
      <div className="flex items-center gap-2">
        <FileSpreadsheet className="h-4.5 w-4.5 text-crimson-600" aria-hidden="true" />
        <h3 className="text-base font-bold text-ink-primary">ورود و خروج گروهی محتوا (Excel و CSV)</h3>
      </div>

      {error ? (
        <div className="rounded-2xl border border-crimson-200 bg-crimson-50 p-3 text-xs font-semibold text-crimson-700">
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        {(['products', 'questions'] as const).map((entity) => (
          <div key={entity} className="rounded-2xl bg-surface-subtle p-4 space-y-3">
            <div className="text-sm font-bold text-ink-primary">
              {entity === 'products' ? 'محصولات' : 'بانک سؤالات'}
            </div>
            <div className="flex flex-wrap gap-2">
              <label className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl bg-crimson-600 px-3 text-xs font-bold text-white hover:bg-crimson-700 ${busy ? 'opacity-60 pointer-events-none' : ''}`}>
                <Upload className="h-3.5 w-3.5" />
                <span>ورود CSV / XLSX</span>
                <input
                  type="file"
                  accept=".csv,.xlsx"
                  disabled={busy}
                  onChange={(e) => void handleImport(entity, e)}
                  className="sr-only"
                />
              </label>
              <button
                type="button"
                onClick={() => void handleExport(entity, 'csv')}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-border-hairline bg-surface px-3 text-xs font-semibold"
              >
                <Download className="h-3.5 w-3.5" /> CSV
              </button>
              <button
                type="button"
                onClick={() => void handleExport(entity, 'xlsx')}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-border-hairline bg-surface px-3 text-xs font-semibold"
              >
                <Download className="h-3.5 w-3.5" /> Excel
              </button>
            </div>
          </div>
        ))}
      </div>

      {job ? (
        <div className="rounded-2xl border border-border-hairline p-4 text-xs space-y-2">
          <div className="font-bold text-ink-primary">
            گزارش عملیات: کل {job.totalRows} · موفق {job.successRows} · خطا {job.errorRows}
          </div>
          {(job.errorReport ?? []).length > 0 ? (
            <ul className="max-h-48 space-y-1 overflow-y-auto text-crimson-700">
              {(job.errorReport ?? []).map((err, idx) => (
                <li key={`${err.rowNumber}-${idx}`}>
                  ردیف {err.rowNumber} ({err.field}): {err.message}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
