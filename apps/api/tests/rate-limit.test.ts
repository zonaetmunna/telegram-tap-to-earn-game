import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { rateLimit } from '../src/common/middleware/rate-limit.js';

function appWithLimit(max: number) {
  const app = express();
  app.get('/', rateLimit('test', max, 60_000), (_req, res) => {
    res.json({ ok: true });
  });
  return app;
}

describe('request rate limit', () => {
  it('blocks requests past the limit within the window', async () => {
    const app = appWithLimit(5);
    const statuses: number[] = [];
    for (let i = 0; i < 8; i++) statuses.push((await request(app).get('/')).status);
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429, 429, 429]);
  });

  it('shares the count between API instances', async () => {
    const [a, b] = [appWithLimit(3), appWithLimit(3)];
    await request(a).get('/');
    await request(b).get('/');
    await request(a).get('/');
    expect((await request(b).get('/')).status).toBe(429);
  });
});
