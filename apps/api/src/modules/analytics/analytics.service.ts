import { Purchase } from '../store/purchase.model.js';
import { User } from '../user/user.model.js';
import { DailyActivity } from './daily-activity.model.js';

const DAY_MS = 86_400_000;

/** Record that a user was active today (idempotent per user/day). */
export async function recordActivity(telegramId: number): Promise<void> {
  const day = Math.floor(Date.now() / DAY_MS);
  try {
    await DailyActivity.updateOne(
      { telegramId, day },
      { $setOnInsert: { telegramId, day } },
      { upsert: true },
    );
  } catch {
    /* duplicate key — already recorded today */
  }
}

function fmtDay(dayKey: number): string {
  const d = new Date(dayKey * DAY_MS);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
}

/** Fixed-length daily series (fills gaps with 0) so the chart has one bar per day. */
function series(days: number, byKey: Map<number, number>): { label: string; value: number }[] {
  const today = Math.floor(Date.now() / DAY_MS);
  const out: { label: string; value: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const key = today - i;
    out.push({ label: fmtDay(key), value: byKey.get(key) ?? 0 });
  }
  return out;
}

/** % of a join-cohort that returned `offset` days later. */
async function retention(offset: number, fromDay: number, toDay: number): Promise<number> {
  const cohort = await User.aggregate<{ telegramId: number; joinDay: number }>([
    {
      $match: {
        createdAt: { $gte: new Date(fromDay * DAY_MS), $lt: new Date((toDay + 1) * DAY_MS) },
      },
    },
    {
      $project: {
        telegramId: 1,
        joinDay: { $floor: { $divide: [{ $toLong: '$createdAt' }, DAY_MS] } },
      },
    },
  ]);
  if (cohort.length === 0) return 0;

  const wantDays = [...new Set(cohort.map((c) => c.joinDay + offset))];
  const ids = cohort.map((c) => c.telegramId);
  const acts = await DailyActivity.find({ day: { $in: wantDays }, telegramId: { $in: ids } })
    .select('telegramId day')
    .lean();
  const seen = new Set(acts.map((a) => `${a.telegramId}:${a.day}`));
  const retained = cohort.filter((c) => seen.has(`${c.telegramId}:${c.joinDay + offset}`)).length;
  return Math.round((retained / cohort.length) * 100);
}

export async function getAnalytics(days = 14) {
  const today = Math.floor(Date.now() / DAY_MS);
  const since = new Date((today - days + 1) * DAY_MS);

  const [newUsersRows, revenueRows, dauRows, users, activeToday, wau, mau, purchAgg, payers] =
    await Promise.all([
      User.aggregate<{ _id: number; v: number }>([
        { $match: { createdAt: { $gte: since } } },
        {
          $group: {
            _id: { $floor: { $divide: [{ $toLong: '$createdAt' }, DAY_MS] } },
            v: { $sum: 1 },
          },
        },
      ]),
      Purchase.aggregate<{ _id: number; v: number }>([
        { $match: { createdAt: { $gte: since } } },
        {
          $group: {
            _id: { $floor: { $divide: [{ $toLong: '$createdAt' }, DAY_MS] } },
            v: { $sum: '$stars' },
          },
        },
      ]),
      DailyActivity.aggregate<{ _id: number; v: number }>([
        { $match: { day: { $gte: today - days + 1 } } },
        { $group: { _id: '$day', v: { $sum: 1 } } },
      ]),
      User.estimatedDocumentCount(),
      DailyActivity.countDocuments({ day: today }),
      DailyActivity.distinct('telegramId', { day: { $gte: today - 6 } }),
      DailyActivity.distinct('telegramId', { day: { $gte: today - 29 } }),
      Purchase.aggregate<{ stars: number }>([{ $group: { _id: null, stars: { $sum: '$stars' } } }]),
      Purchase.distinct('telegramId'),
    ]);

  const totalStars = purchAgg[0]?.stars ?? 0;
  const payerCount = payers.length;
  const [d1, d7] = await Promise.all([
    retention(1, today - 8, today - 1),
    retention(7, today - 30, today - 7),
  ]);

  return {
    newUsers: series(days, new Map(newUsersRows.map((r) => [r._id, r.v]))),
    dau: series(days, new Map(dauRows.map((r) => [r._id, r.v]))),
    revenue: series(days, new Map(revenueRows.map((r) => [r._id, r.v]))),
    activeToday,
    wau: wau.length,
    mau: mau.length,
    payers: payerCount,
    arpu: users ? Math.round((totalStars / users) * 100) / 100 : 0,
    arppu: payerCount ? Math.round((totalStars / payerCount) * 100) / 100 : 0,
    d1Retention: d1,
    d7Retention: d7,
  };
}
