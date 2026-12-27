/**
 * Pure SSRF-safe Email Delivery helper for password resets, invites, and registration decisions.
 * Dispatches to INTERNAL_EMAIL_WEBHOOK_URL (Bearer/API key) when configured.
 * Never logs raw tokens, passwords, or API keys.
 */

export interface EmailMessagePayload {
  to: string;
  subject: string;
  text: string;
  template: 'password_reset' | 'employee_invite' | 'registration_approved' | 'registration_rejected';
  metadata?: Record<string, string>;
}

export interface EmailDeliveryResult {
  delivered: boolean;
  configured: boolean;
  statusCode?: number;
  error?: string;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  '::1',
  '169.254.169.254',
  'metadata.google.internal',
]);

function isPrivateIpv4(hostname: string): boolean {
  const parts = hostname.split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = parts;
  return (
    a === 10 ||
    a === 127 ||
    a === 0 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

/** Validates webhook URL to prevent SSRF attacks in staging/production. */
export function validateEmailWebhookUrl(
  rawUrl: string | undefined,
  allowLocalInDev = false,
): { ok: true; url: string } | { ok: false; reason: string } {
  if (!rawUrl || !rawUrl.trim()) {
    return { ok: false, reason: 'INTERNAL_EMAIL_WEBHOOK_URL is not configured.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, reason: 'Invalid INTERNAL_EMAIL_WEBHOOK_URL.' };
  }

  const isHttps = parsed.protocol === 'https:';
  const isHttp = parsed.protocol === 'http:';
  if (!isHttps && !(allowLocalInDev && isHttp)) {
    return { ok: false, reason: 'Email webhook URL must use HTTPS.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (!allowLocalInDev && (BLOCKED_HOSTNAMES.has(host) || isPrivateIpv4(host))) {
    return { ok: false, reason: 'Email webhook URL points to a blocked internal/private host.' };
  }

  return { ok: true, url: parsed.toString() };
}

export async function dispatchEmailWebhook(
  payload: EmailMessagePayload,
  config: {
    webhookUrl?: string;
    apiKey?: string;
    nodeEnv?: string;
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
  },
): Promise<EmailDeliveryResult> {
  const allowLocal = config.nodeEnv === 'development' || config.nodeEnv === 'test';
  const validation = validateEmailWebhookUrl(config.webhookUrl, allowLocal);
  if (validation.ok === false) {
    return {
      delivered: false,
      configured: Boolean(config.webhookUrl && config.webhookUrl.trim()),
      error: validation.reason,
    };
  }

  const fetchFn = config.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs ?? 6000);

  try {
    const res = await fetchFn(validation.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!res.ok) {
      return {
        delivered: false,
        configured: true,
        statusCode: res.status,
        error: `Email webhook returned HTTP ${res.status}`,
      };
    }
    return { delivered: true, configured: true, statusCode: res.status };
  } catch (err) {
    return {
      delivered: false,
      configured: true,
      error: err instanceof Error ? err.message : 'Email webhook request failed',
    };
  } finally {
    clearTimeout(timer);
  }
}
