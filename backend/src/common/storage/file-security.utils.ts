/**
 * File Storage Security Utilities (Zero External Dependencies).
 * - Magic-byte content sniffing (prevents spoofed Content-Type & SVG/HTML XSS uploads).
 * - Safe UUID-based storage key generation.
 * - Strict path-traversal confinement check with trailing path.sep.
 * - Short-lived HMAC-SHA256 signed URL token generation & timing-safe verification.
 */

import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import * as path from 'node:path';

export type DetectedMediaKind = 'image' | 'video' | 'document' | 'spreadsheet';

export interface DetectedFileType {
  mime: string;
  extension: string;
  kind: DetectedMediaKind;
}

const ALLOWED_FOLDER_REGEX = /^[a-z0-9_-]{1,40}$/;
const SAFE_STORAGE_KEY_REGEX = /^[a-z0-9_-]+\/[a-f0-9-]{36}(?:_thumb)?\.[a-z0-9]{2,8}$/;

export function sanitizeFolderName(raw?: string): string {
  const candidate = (raw ?? 'general').trim().toLowerCase();
  if (ALLOWED_FOLDER_REGEX.test(candidate)) return candidate;
  return 'general';
}

export function sanitizeOriginalFilename(name: string): string {
  const base = path.basename(name || 'file').replace(/[\u0000-\u001f<>:"/\\|?*]+/g, '_');
  return base.slice(0, 200) || 'file';
}

export function generateSafeStorageKey(folder: string, extension: string): string {
  const cleanFolder = sanitizeFolderName(folder);
  const cleanExt = extension.replace(/^\.+/, '').toLowerCase();
  if (!/^[a-z0-9]{2,8}$/.test(cleanExt)) {
    throw new Error('پسوند فایل غیرمجاز است.');
  }
  return `${cleanFolder}/${randomUUID()}.${cleanExt}`;
}

export function generateThumbnailKey(storageKey: string): string {
  const dotIdx = storageKey.lastIndexOf('.');
  const base = dotIdx > 0 ? storageKey.slice(0, dotIdx) : storageKey;
  return `${base}_thumb.webp`;
}

export function isValidStorageKey(key: string): boolean {
  return SAFE_STORAGE_KEY_REGEX.test(key);
}

/**
 * Resolves a storage key strictly inside baseDir, throwing on path traversal attempts.
 */
export function resolveSafeStoragePath(baseDir: string, storageKey: string): string {
  if (!isValidStorageKey(storageKey)) {
    throw new Error('کلید ذخیره‌سازی نامعتبر است.');
  }
  const normalizedBase = path.resolve(baseDir);
  const resolved = path.resolve(normalizedBase, storageKey);
  if (!resolved.startsWith(normalizedBase + path.sep)) {
    throw new Error('تلاش غیرمجاز برای خروج از مسیر ذخیره‌سازی مسدود شد.');
  }
  return resolved;
}

export function sha256Buffer(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex');
}

/**
 * Inspects actual binary magic bytes (never trusts client MIME header or filename alone).
 * Explicitly rejects SVG, HTML, JS, XML, PHP, PE/ELF executables.
 */
export function detectFileSignature(
  buffer: Buffer,
  declaredName = '',
): { ok: true; fileType: DetectedFileType } | { ok: false; reason: string } {
  if (!buffer || buffer.length === 0) {
    return { ok: false, reason: 'فایل ارسالی خالی است.' };
  }

  const lowerName = declaredName.trim().toLowerCase();
  if (/\.(svg|html?|xhtml|js|mjs|cjs|php|sh|exe|dll|bat|cmd|ps1|jsp|asp|aspx)$/i.test(lowerName)) {
    return { ok: false, reason: 'بارگذاری فایل‌های اجرایی، اسکریپتی یا SVG/HTML مجاز نیست.' };
  }

  // Block text-based active markup disguised as another extension
  const headText = buffer.subarray(0, Math.min(512, buffer.length)).toString('utf8').trimStart().toLowerCase();
  if (
    headText.startsWith('<!doctype html') ||
    headText.startsWith('<html') ||
    headText.startsWith('<svg') ||
    headText.startsWith('<?xml') ||
    headText.includes('<script')
  ) {
    return { ok: false, reason: 'محتوای فعال HTML/SVG/XML شناسایی و مسدود شد.' };
  }

  // JPEG: FF D8 FF
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ok: true, fileType: { mime: 'image/jpeg', extension: 'jpg', kind: 'image' } };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ok: true, fileType: { mime: 'image/png', extension: 'png', kind: 'image' } };
  }

  // WebP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ok: true, fileType: { mime: 'image/webp', extension: 'webp', kind: 'image' } };
  }

  // GIF: GIF87a or GIF89a
  if (buffer.length >= 6) {
    const gifHeader = buffer.subarray(0, 6).toString('ascii');
    if (gifHeader === 'GIF87a' || gifHeader === 'GIF89a') {
      return { ok: true, fileType: { mime: 'image/gif', extension: 'gif', kind: 'image' } };
    }
  }

  // PDF: %PDF-
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return { ok: true, fileType: { mime: 'application/pdf', extension: 'pdf', kind: 'document' } };
  }

  // MP4: ....ftyp
  if (buffer.length >= 12 && buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    return { ok: true, fileType: { mime: 'video/mp4', extension: 'mp4', kind: 'video' } };
  }

  // WebM: 1A 45 DF A3
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    return { ok: true, fileType: { mime: 'video/webm', extension: 'webm', kind: 'video' } };
  }

  // XLSX (ZIP container): 50 4B 03 04
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04 &&
    lowerName.endsWith('.xlsx')
  ) {
    return {
      ok: true,
      fileType: {
        mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        extension: 'xlsx',
        kind: 'spreadsheet',
      },
    };
  }

  // CSV: UTF-8 plain text with .csv extension and no null bytes
  if (lowerName.endsWith('.csv') && !buffer.subarray(0, Math.min(2048, buffer.length)).includes(0x00)) {
    return { ok: true, fileType: { mime: 'text/csv', extension: 'csv', kind: 'spreadsheet' } };
  }

  return { ok: false, reason: 'نوع واقعی فایل پشتیبانی نمی‌شود یا با پسوند مطابقت ندارد.' };
}

/**
 * Signs a short-lived download token for confidential files (HMAC-SHA256).
 */
export function createSignedMediaToken(params: {
  assetId: string;
  companyId: string | null;
  expiresInSeconds: number;
  secret: string;
  variant?: 'original' | 'thumb';
}): { token: string; expiresAt: number } {
  const expiresAt = Math.floor(Date.now() / 1000) + Math.min(Math.max(params.expiresInSeconds, 30), 3600);
  const variant = params.variant ?? 'original';
  const payload = `${params.assetId}.${params.companyId ?? 'global'}.${variant}.${expiresAt}`;
  const sig = createHmac('sha256', params.secret).update(payload).digest('base64url');
  return { token: `${payload}.${sig}`, expiresAt };
}

export function verifySignedMediaToken(
  token: string,
  secret: string,
): { ok: true; assetId: string; companyId: string | null; variant: 'original' | 'thumb' } | { ok: false } {
  const parts = token.split('.');
  if (parts.length !== 5) return { ok: false };
  const [assetId, companyPart, variant, expStr, providedSig] = parts;
  if (variant !== 'original' && variant !== 'thumb') return { ok: false };
  const expiresAt = Number(expStr);
  if (!Number.isInteger(expiresAt) || expiresAt < Math.floor(Date.now() / 1000)) {
    return { ok: false };
  }
  const payload = `${assetId}.${companyPart}.${variant}.${expStr}`;
  const expectedSig = createHmac('sha256', secret).update(payload).digest('base64url');
  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { ok: false };
  }
  return {
    ok: true,
    assetId,
    companyId: companyPart === 'global' ? null : companyPart,
    variant,
  };
}
