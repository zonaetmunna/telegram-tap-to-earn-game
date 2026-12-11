import crypto from 'node:crypto';

export interface TgUser {
  id: number;
  username?: string;
  first_name?: string;
  last_name?: string;
  photo_url?: string;
}

export interface VerifiedInitData {
  user: TgUser;
  startParam?: string;
}

// Telegram signs initData once when the Mini App opens; refuse anything older than a day.
const MAX_AGE_SEC = 86_400;

function dataCheckString(params: URLSearchParams): string {
  return [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
}

/** Hex HMAC Telegram expects in the `hash` field for these params (without `hash`). */
export function signInitData(params: URLSearchParams, botToken: string): string {
  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  return crypto.createHmac('sha256', secretKey).update(dataCheckString(params)).digest('hex');
}

/** Verify Mini App initData per the Telegram WebApp spec. Returns null if it is unsigned,
 *  tampered with, signed for another bot, expired, or has no user. */
export function verifyInitData(
  initData: string,
  botToken: string,
  nowSec = Math.floor(Date.now() / 1000),
): VerifiedInitData | null {
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return null;
  params.delete('hash');

  const expected = Buffer.from(signInitData(params, botToken), 'hex');
  const given = Buffer.from(hash, 'hex');
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;

  const authDate = Number(params.get('auth_date'));
  if (!Number.isFinite(authDate) || nowSec - authDate > MAX_AGE_SEC) return null;

  const userJson = params.get('user');
  if (!userJson) return null;
  try {
    const user = JSON.parse(userJson) as TgUser;
    if (typeof user.id !== 'number') return null;
    return { user, startParam: params.get('start_param') ?? undefined };
  } catch {
    return null;
  }
}
