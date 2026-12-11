import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { User } from '../src/modules/user/user.model.js';
import { flushAll } from '../src/modules/tap/tap-flush.service.js';

const app = createApp();

async function login(id: number, firstName: string): Promise<string> {
  const res = await request(app)
    .post('/auth/telegram')
    .send({ devUser: { id, first_name: firstName } });
  expect(res.status).toBe(200);
  return res.body.token as string;
}

describe('API smoke test', () => {
  it('reports health', async () => {
    const res = await request(app).get('/health');
    expect(res.body).toMatchObject({ ok: true, db: 'up' });
  });

  it('rejects unsigned initData', async () => {
    const res = await request(app).post('/auth/telegram').send({ initData: 'user=%7B%7D&hash=00' });
    expect(res.status).toBe(401);
  });

  it('logs in, taps, settles coins and ranks the player', async () => {
    const token = await login(42, 'Dev');
    const auth = { Authorization: `Bearer ${token}` };

    const tap = await request(app)
      .post('/game/tap')
      .set(auth)
      .send({ batchId: randomUUID(), taps: 20 });
    expect(tap.body).toMatchObject({ applied: 20 });

    // Pending taps already show up in the balance before the flush.
    const before = await request(app).get('/game/state').set(auth);
    expect(before.body.user.balance).toBe(20);

    await flushAll();
    const board = await request(app).get('/leaderboard?scope=global').set(auth);
    expect(board.body.me).toMatchObject({ rank: 1, totalEarned: 20, name: 'Dev' });
  });

  it('creates a new player once when the app logs in twice at the same time', async () => {
    await login(50, 'Referrer');
    const body = { devUser: { id: 51, first_name: 'New' }, startParam: 'ref_50' };
    const results = await Promise.all(
      Array.from({ length: 4 }, () => request(app).post('/auth/telegram').send(body)),
    );
    expect(results.map((r) => r.status)).toEqual([200, 200, 200, 200]);

    expect(await User.countDocuments({ telegramId: 51 })).toBe(1);
    expect((await User.findOne({ telegramId: 50 }))?.referralCount).toBe(1);
  });

  it('answers 429 when tap requests flood in', async () => {
    const auth = { Authorization: `Bearer ${await login(43, 'Spam')}` };
    const statuses = await Promise.all(
      Array.from({ length: 30 }, () =>
        request(app).post('/game/tap').set(auth).send({ batchId: randomUUID(), taps: 1 }),
      ),
    ).then((all) => all.map((r) => r.status));
    expect(statuses.filter((s) => s === 429).length).toBeGreaterThanOrEqual(10);
  });

  it('refuses an upgrade the player cannot afford', async () => {
    const auth = { Authorization: `Bearer ${await login(44, 'Broke')}` };
    const res = await request(app).post('/game/upgrade').set(auth).send({ key: 'multitap' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Not enough coins');
  });
});
