import http from 'k6/http';
import { check, sleep, group } from 'k6';

/**
 * BARGONJ Load Test Suite (k6)
 *
 * NOTE: This script defines repeatable staging load tests ONLY.
 * Do NOT claim production capacity until executed against live VPS + PostgreSQL + Redis.
 *
 * Usage:
 *   k6 run -e BASE_URL=https://staging.example.com -e STAGE=100 tests/load/bargonj.k6.js
 *   k6 run -e BASE_URL=https://staging.example.com -e STAGE=500 tests/load/bargonj.k6.js
 *   k6 run -e BASE_URL=https://staging.example.com -e STAGE=1000 tests/load/bargonj.k6.js
 *   k6 run -e BASE_URL=https://staging.example.com -e STAGE=2500 tests/load/bargonj.k6.js
 *   k6 run -e BASE_URL=https://staging.example.com -e STAGE=5000 tests/load/bargonj.k6.js
 *
 * Optional authenticated flow:
 *   -e ACCESS_TOKEN=<staging_bearer_token>
 */

const BASE_URL = (__ENV.BASE_URL || 'http://127.0.0.1:8080').replace(/\/+$/, '');
const STAGE_VUS = parseInt(__ENV.STAGE || '100', 10);
const ACCESS_TOKEN = __ENV.ACCESS_TOKEN || '';

const ALLOWED_STAGES = new Set([100, 500, 1000, 2500, 5000]);
const TARGET_VUS = ALLOWED_STAGES.has(STAGE_VUS) ? STAGE_VUS : 100;

export const options = {
  stages: [
    { duration: '1m', target: Math.max(10, Math.round(TARGET_VUS * 0.25)) },
    { duration: '2m', target: TARGET_VUS },
    { duration: '3m', target: TARGET_VUS },
    { duration: '1m', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500', 'p(99)<1200'],
  },
  discardResponseBodies: true,
};

export default function () {
  group('health_and_frontend', () => {
    const resFrontend = http.get(`${BASE_URL}/`);
    check(resFrontend, {
      'frontend returns 200': (r) => r.status === 200,
    });

    const resHealth = http.get(`${BASE_URL}/api/v1/health`);
    check(resHealth, {
      'health returns 200': (r) => r.status === 200,
    });
  });

  if (ACCESS_TOKEN) {
    const headers = {
      Authorization: `Bearer ${ACCESS_TOKEN}`,
      Accept: 'application/json',
    };

    group('authenticated_read_paths', () => {
      const resProducts = http.get(`${BASE_URL}/api/v1/products?limit=20`, { headers });
      check(resProducts, {
        'products status ok': (r) => r.status === 200 || r.status === 401,
      });

      const resLeaderboard = http.get(`${BASE_URL}/api/v1/social/leaderboard?period=weekly`, { headers });
      check(resLeaderboard, {
        'leaderboard status ok': (r) => r.status === 200 || r.status === 401,
      });

      const resProfile = http.get(`${BASE_URL}/api/v1/learning/profile`, { headers });
      check(resProfile, {
        'learning profile status ok': (r) => r.status === 200 || r.status === 401,
      });
    });

    group('game_session_read_guard', () => {
      const resSessions = http.get(`${BASE_URL}/api/v1/games/sessions/active`, { headers });
      check(resSessions, {
        'active sessions status ok': (r) => [200, 401, 404].includes(r.status),
      });
    });
  } else {
    group('unauthenticated_guard', () => {
      const resProtected = http.get(`${BASE_URL}/api/v1/wallet`);
      check(resProtected, {
        'protected route rejects unauth with 401': (r) => r.status === 401,
      });
    });
  }

  sleep(1 + Math.random() * 2);
}
