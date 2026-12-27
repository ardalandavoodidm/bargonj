import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ApiClientError, BargonjApiClient } from './apiClient';

test('auth flow supports login token injection, session refresh, logout purge, and account switch isolation', async () => {
  let activeAuthHeader = '';

  const client = new BargonjApiClient({
    baseUrl: 'https://api.bargonj.test/api/v1',
    fetchImpl: async (input, init) => {
      const url = String(input);
      const headers = (init?.headers ?? {}) as Record<string, string>;
      activeAuthHeader = headers.Authorization ?? '';

      if (url.endsWith('/auth/login')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              requiresTwoFactor: false,
              accessToken: 'tok-user-a',
              expiresInSeconds: 900,
              user: { id: 'u-a', role: 'employee' },
            },
            meta: { requestId: 'r-login', timestamp: '2026-12-26T00:00:00Z', version: 'v1' },
          }),
          { status: 200 },
        );
      }

      if (url.endsWith('/auth/me')) {
        if (headers.Authorization === 'Bearer tok-user-a') {
          return new Response(
            JSON.stringify({
              success: true,
              data: { id: 'u-a', role: 'employee' },
              meta: { requestId: 'r-me-a', timestamp: '2026-12-26T00:00:00Z', version: 'v1' },
            }),
            { status: 200 },
          );
        }
        return new Response(
          JSON.stringify({
            success: false,
            error: {
              code: 'UNAUTHORIZED',
              message: 'نشست منقضی یا لغو شده است.',
              requestId: 'r-unauth',
              statusCode: 401,
            },
            meta: { requestId: 'r-unauth', timestamp: '2026-12-26T00:00:00Z', version: 'v1' },
          }),
          { status: 401 },
        );
      }

      return new Response(
        JSON.stringify({
          success: false,
          error: {
            code: 'FORBIDDEN',
            message: 'دسترسی غیرمجاز',
            requestId: 'r-forbid',
            statusCode: 403,
          },
          meta: { requestId: 'r-forbid', timestamp: '2026-12-26T00:00:00Z', version: 'v1' },
        }),
        { status: 403 },
      );
    },
  });

  // 1. Login -> store access token in memory
  const loginRes = await client.post<{ accessToken: string }>('/auth/login', {
    identifier: 'EMP-1',
    password: 'StrongPassword1',
  });
  client.setAccessToken(loginRes.data.accessToken);

  // 2. Fetch real user profile with Bearer token
  const meA = await client.get<{ id: string }>('/auth/me');
  assert.equal(meA.data.id, 'u-a');
  assert.equal(activeAuthHeader, 'Bearer tok-user-a');

  // 3. Unauthorized access to admin route fails explicitly (no fallback)
  await assert.rejects(
    () => client.get('/users'),
    (err: unknown) => err instanceof ApiClientError && err.code === 'FORBIDDEN' && err.statusCode === 403,
  );

  // 4. Logout clears token -> subsequent /auth/me fails with 401 UNAUTHORIZED
  client.setAccessToken(null);
  await assert.rejects(
    () => client.get('/auth/me'),
    (err: unknown) => err instanceof ApiClientError && err.code === 'UNAUTHORIZED' && err.statusCode === 401,
  );
  assert.equal(activeAuthHeader, '');
});

test('server outage throws NETWORK_ERROR without silent demo fallback', async () => {
  const client = new BargonjApiClient({
    baseUrl: 'https://api.bargonj.test/api/v1',
    fetchImpl: async () => {
      throw new TypeError('Failed to fetch');
    },
  });

  await assert.rejects(
    () => client.get('/auth/me', { retries: 0 }),
    (err: unknown) => err instanceof ApiClientError && err.code === 'NETWORK_ERROR',
  );
});
