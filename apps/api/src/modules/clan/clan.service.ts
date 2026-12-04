import { randomUUID } from 'node:crypto';
import { getBalances } from '@tap/ledger';
import { CLAN_CREATE_COST, type ClanDetail, type ClanSummary } from '@tap/shared';
import { ledger, userAccount } from '../../infra/ledger.js';
import { User, type UserDoc } from '../user/user.model.js';
import { spend } from '../wallet/wallet.service.js';
import { Clan } from './clan.model.js';

export type ClanResult<T> = { ok: true; data: T } | { ok: false; error: string };

interface ClanTotal {
  _id: string;
  members: number;
  totalEarned: number;
}

/** Membership comes from Mongo, earnings from the ledger. */
async function clanTotals(): Promise<ClanTotal[]> {
  const groups = await User.aggregate<{ _id: string; telegramIds: number[] }>([
    { $match: { clanId: { $ne: null } } },
    { $group: { _id: '$clanId', telegramIds: { $push: '$telegramId' } } },
  ]);
  const balances = await getBalances(
    ledger,
    groups.flatMap((g) => g.telegramIds.map(userAccount)),
  );
  return groups
    .map((g) => ({
      _id: g._id,
      members: g.telegramIds.length,
      totalEarned: g.telegramIds.reduce(
        (sum, id) => sum + (balances.get(userAccount(id))?.totalEarned ?? 0),
        0,
      ),
    }))
    .sort((a, b) => b.totalEarned - a.totalEarned);
}

export async function leaderboard(limit = 50): Promise<ClanSummary[]> {
  const totals = await clanTotals();
  const clans = await Clan.find({ _id: { $in: totals.map((t) => t._id) } }).lean();
  const byId = new Map(clans.map((c) => [String(c._id), c]));
  return totals.slice(0, limit).map((t, i) => {
    const c = byId.get(t._id);
    return {
      id: t._id,
      name: c?.name ?? 'Squad',
      emoji: c?.emoji ?? '🛡️',
      memberCount: t.members,
      totalEarned: t.totalEarned,
      rank: i + 1,
    };
  });
}

async function detail(user: UserDoc): Promise<ClanDetail> {
  const clanId = String(user.clanId);
  const clan = await Clan.findById(clanId).lean();
  const board = await leaderboard(1000);
  const entry = board.find((c) => c.id === clanId);
  const memberDocs = await User.find({ clanId }).select('telegramId username firstName').lean();
  const balances = await getBalances(ledger, memberDocs.map((m) => userAccount(m.telegramId)));
  const members = memberDocs
    .map((m) => ({
      telegramId: m.telegramId,
      name: m.firstName ?? m.username ?? 'Player',
      totalEarned: balances.get(userAccount(m.telegramId))?.totalEarned ?? 0,
    }))
    .sort((a, b) => b.totalEarned - a.totalEarned)
    .slice(0, 50);
  return {
    id: clanId,
    name: clan?.name ?? 'Squad',
    emoji: clan?.emoji ?? '🛡️',
    memberCount: entry?.memberCount ?? members.length,
    totalEarned: entry?.totalEarned ?? 0,
    rank: entry?.rank ?? 0,
    members,
    isOwner: clan?.ownerTelegramId === user.telegramId,
  };
}

export async function myClan(user: UserDoc): Promise<ClanDetail | null> {
  if (!user.clanId) return null;
  return detail(user);
}

export async function createClan(
  user: UserDoc,
  name: string,
  emoji: string,
): Promise<ClanResult<ClanDetail>> {
  if (user.clanId) return { ok: false, error: 'Leave your current squad first' };
  const trimmed = (name ?? '').trim().slice(0, 20);
  if (trimmed.length < 3) return { ok: false, error: 'Name must be 3–20 characters' };
  const paid = await spend(user.telegramId, CLAN_CREATE_COST, 'clan:create', `clan:${randomUUID()}`);
  if (!paid) {
    return { ok: false, error: `Need ${CLAN_CREATE_COST.toLocaleString()} coins to create a squad` };
  }
  const clan = await Clan.create({
    name: trimmed,
    emoji: emoji || '🛡️',
    ownerTelegramId: user.telegramId,
  });
  user.clanId = String(clan._id);
  await user.save();
  return { ok: true, data: await detail(user) };
}

export async function joinClan(user: UserDoc, clanId: string): Promise<ClanResult<ClanDetail>> {
  const clan = await Clan.findById(clanId);
  if (!clan) return { ok: false, error: 'Squad not found' };
  await leaveClan(user); // leave current first
  user.clanId = String(clan._id);
  await user.save();
  return { ok: true, data: await detail(user) };
}

export async function leaveClan(user: UserDoc): Promise<void> {
  const clanId = user.clanId;
  if (!clanId) return;
  user.clanId = null;
  await user.save();
  const remaining = await User.countDocuments({ clanId });
  if (remaining === 0) await Clan.findByIdAndDelete(clanId);
}
