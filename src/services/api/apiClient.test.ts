import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ApiClientError, BargonjApiClient } from './apiClient';

test('BargonjApiClient attaches in-memory Bearer token, X-Request-Id, and validates envelope', async () => {
  let seenHeaders: HeadersInit | undefined;
  let seenUrl = '';

  const client = new BargonjApiClient({
    baseUrl: 'https://api.bargonj.test/api/v1',
    fetchImpl: async (input, init) => {
      seenUrl = String(input);
      seenHeaders = init?.headers;
      return new Response(
        JSON.stringify({
          success: true,
          data: { status: 'ok' },
          meta: { requestId: 'srv-1', timestamp: '2026-12-26T00:00:00.000Z', apiVersion: 'v1' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    },
  });

  client.setAccessToken('jwt-in-memory-token');
  const result = await client.get<{ status: string }>('/health', { query: { detail: true } });

  assert.equal(seenUrl, 'https://api.bargonj.test/api/v1/health?detail=true');
  const headerMap = seenHeaders as Record<string, string>;
  assert.equal(headerMap.Authorization, 'Bearer jwt-in-memory-token');
  assert.ok(headerMap['X-Request-Id']?.length > 0);
  assert.equal(result.data.status, 'ok');
});

test('BargonjApiClient surfaces structured ApiClientError without retrying 4xx responses', async () => {
  let callCount = 0;
  const client = new BargonjApiClient({
    baseUrl: 'https://api.bargonj.test/api/v1',
    fetchImpl: async () => {
      callCount += 1;
      return new Response(
        JSON.stringify({
          success: false,
          error: {
            code: 'FORBIDDEN',
            message: 'دسترسی غیرمجاز است.',
            requestId: 'req-forbidden',
          },
        }),
        { status: 403, headers: { 'Content-Type': 'application/json' } }
      );
    },
  });

  await assert.rejects(
    () => client.get('/users', { retries: 3 }),
    (err: unknown) => {
      assert.ok(err instanceof ApiClientError);
      assert.equal(err.code, 'FORBIDDEN');
      assert.equal(err.statusCode, 403);
      assert.equal(err.requestId, 'req-forbidden');
      return true;
    }
  );
  assert.equal(callCount, 1);
});

test('BargonjApiClient rejects malformed success envelope with INVALID_RESPONSE', async () => {
  const client = new BargonjApiClient({
    baseUrl: 'https://api.bargonj.test/api/v1',
    fetchImpl: async () =>
      new Response(JSON.stringify({ hello: 'world' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
  });

  await assert.rejects(
    () => client.get('/health', { retries: 0 }),
    (err: unknown) => {
      assert.ok(err instanceof ApiClientError);
      assert.equal(err.code, 'INVALID_RESPONSE');
      return true;
    }
  );
});
