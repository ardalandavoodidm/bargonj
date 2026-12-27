/**
 * Independent Backend Media Upload & Download Client.
 * Replaces Firebase Storage with NestJS /api/v1/storage/* endpoints.
 * Uses XMLHttpRequest for accurate upload progress percentages and reads
 * the Bearer token strictly from JS memory via AuthContext/apiClient.
 */

import { FRONTEND_ENV } from '../../config/environment';
import { ApiClientError, bargonjApiClient } from './apiClient';

export type MediaVisibility = 'public_tenant' | 'confidential';
export type MediaKind = 'image' | 'video' | 'document' | 'spreadsheet';

export interface MediaAssetDto {
  id: string;
  companyId: string | null;
  ownerUserId: string | null;
  storageDriver: 'local_vps' | 's3_compatible';
  storageKey: string;
  originalName: string;
  mimeType: string;
  detectedMime: string;
  extension: string;
  kind: MediaKind;
  visibility: MediaVisibility;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  isOptimizedWebp: boolean;
  folder: string;
  referenceCount: number;
  downloadUrl: string;
  thumbnailUrl: string | null;
  createdAt: string;
}

export interface UploadMediaOptions {
  file: File;
  folder: string;
  visibility?: MediaVisibility;
  accessToken?: string | null;
  onProgress?: (percent: number) => void;
}

export function uploadMediaAsset(options: UploadMediaOptions): Promise<MediaAssetDto> {
  return new Promise((resolve, reject) => {
    const baseUrl = FRONTEND_ENV.apiBaseUrl.replace(/\/+$/, '');
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${baseUrl}/storage/upload`, true);
    xhr.withCredentials = true;

    const bearerToken =
      options.accessToken !== undefined
        ? options.accessToken
        : bargonjApiClient.getCurrentAccessToken();
    if (bearerToken) {
      xhr.setRequestHeader('Authorization', `Bearer ${bearerToken}`);
    }
    const requestId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `upl-${Date.now()}`;
    xhr.setRequestHeader('X-Request-Id', requestId);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && options.onProgress) {
        options.onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onerror = () => {
      reject(
        new ApiClientError({
          code: 'NETWORK_ERROR',
          message: 'خطا در ارسال فایل به سرور.',
          statusCode: 0,
          requestId,
        }),
      );
    };

    xhr.onload = () => {
      let parsed: unknown = null;
      try {
        parsed = JSON.parse(xhr.responseText);
      } catch {
        parsed = null;
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        const envelope = parsed as { success?: boolean; data?: MediaAssetDto } | null;
        if (envelope?.success && envelope.data) {
          options.onProgress?.(100);
          resolve(envelope.data);
          return;
        }
        reject(
          new ApiClientError({
            code: 'INVALID_RESPONSE',
            message: 'پاسخ سرور پس از آپلود معتبر نبود.',
            statusCode: xhr.status,
            requestId,
          }),
        );
        return;
      }

      const errPayload = parsed as { error?: { message?: string } } | null;
      reject(
        new ApiClientError({
          code: xhr.status === 403 ? 'FORBIDDEN' : xhr.status === 401 ? 'UNAUTHORIZED' : 'BAD_REQUEST',
          message: errPayload?.error?.message ?? 'بارگذاری فایل در سرور ناموفق بود.',
          statusCode: xhr.status,
          requestId,
        }),
      );
    };

    const formData = new FormData();
    formData.append('file', options.file);
    formData.append('folder', options.folder);
    if (options.visibility) {
      formData.append('visibility', options.visibility);
    }
    xhr.send(formData);
  });
}

export async function createSignedDownloadLink(assetId: string, expiresInSeconds = 300) {
  const res = await bargonjApiClient.post<{ url: string; expiresAt: string }>(
    `/storage/assets/${encodeURIComponent(assetId)}/signed-url`,
    { expiresInSeconds },
  );
  return res.data;
}

export async function cleanupOrphanMedia(olderThanHours = 24) {
  const res = await bargonjApiClient.post<{ deletedCount: number; scannedCount: number }>(
    '/storage/orphans/cleanup',
    { olderThanHours },
  );
  return res.data;
}
