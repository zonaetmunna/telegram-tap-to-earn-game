import { describe, expect, it } from 'vitest';
import { signInitData, verifyInitData } from '../src/common/init-data.js';

const BOT_TOKEN = '123456:TEST-token-for-unit-tests';
const NOW = 1_760_000_000;

/** Build initData the way Telegram does: url-encoded fields plus a `hash` over them. */
function makeInitData(fields: Record<string, string>, token = BOT_TOKEN): string {
  const params = new URLSearchParams(fields);
  params.set('hash', signInitData(params, token));
  return params.toString();
}

const user = JSON.stringify({ id: 42, first_name: 'Ada', username: 'ada' });
const fields = { auth_date: String(NOW - 60), query_id: 'AAE1', user, start_param: 'ref_7' };

describe('verifyInitData', () => {
  it('accepts initData signed with the bot token', () => {
    const result = verifyInitData(makeInitData(fields), BOT_TOKEN, NOW);
    expect(result).toEqual({
      user: { id: 42, first_name: 'Ada', username: 'ada' },
      startParam: 'ref_7',
    });
  });

  it('rejects initData whose user was changed after signing', () => {
    const params = new URLSearchParams(makeInitData(fields));
    params.set('user', JSON.stringify({ id: 1, first_name: 'Mallory' }));
    expect(verifyInitData(params.toString(), BOT_TOKEN, NOW)).toBeNull();
  });

  it('rejects a tampered hash', () => {
    const params = new URLSearchParams(makeInitData(fields));
    const hash = params.get('hash')!;
    params.set('hash', (hash[0] === 'a' ? 'b' : 'a') + hash.slice(1));
    expect(verifyInitData(params.toString(), BOT_TOKEN, NOW)).toBeNull();
  });

  it('rejects initData signed for a different bot', () => {
    expect(verifyInitData(makeInitData(fields, '999:other-bot'), BOT_TOKEN, NOW)).toBeNull();
  });

  it('rejects initData without a hash or user', () => {
    expect(verifyInitData(new URLSearchParams(fields).toString(), BOT_TOKEN, NOW)).toBeNull();
    expect(verifyInitData(makeInitData({ auth_date: String(NOW) }), BOT_TOKEN, NOW)).toBeNull();
  });

  it('rejects initData older than a day', () => {
    const old = makeInitData({ ...fields, auth_date: String(NOW - 86_401) });
    expect(verifyInitData(old, BOT_TOKEN, NOW)).toBeNull();
  });
});
