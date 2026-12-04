import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';

const userSchema = new Schema(
  {
    telegramId: { type: Number, required: true, unique: true, index: true },
    username: String,
    firstName: String,
    lastName: String,
    photoUrl: String,

    // Coins live in the Postgres ledger and energy in Redis; see wallet and tap modules.
    claimable: { type: Number, default: 0 }, // reserved for the B3 on-chain claim

    levels: {
      multitap: { type: Number, default: 0 },
      energyLimit: { type: Number, default: 0 },
      recharge: { type: Number, default: 0 },
      autoFarm: { type: Number, default: 0 },
    },
    autoFarmLastAt: { type: Date, default: Date.now },

    referredBy: { type: Number, default: null },
    referralCount: { type: Number, default: 0 },

    dailyStreak: { type: Number, default: 0 },
    lastDailyAt: { type: Date, default: null },
    claimedTasks: { type: [String], default: [] },
    adUsage: {
      dayKey: { type: Number, default: 0 },
      energy: { type: Number, default: 0 },
      coins: { type: Number, default: 0 },
      lastAt: { type: Date, default: null },
    },

    notificationsEnabled: { type: Boolean, default: true },
    notifiedEnergyAt: { type: Date, default: null }, // cleared on tap; set when we DM "energy full"
    notifiedDailyKey: { type: Number, default: 0 }, // day we last DM'd "daily ready"
    lastSpinKey: { type: Number, default: 0 }, // day of last free spin

    signupIp: { type: String, default: '' },
    flagged: { type: Boolean, default: false },
    flagReasons: { type: [String], default: [] },

    clanId: { type: String, default: null },

    // Battle pass (per-season progress)
    bpSeasonId: { type: Number, default: 0 },
    bpBaseEarned: { type: Number, default: 0 }, // totalEarned snapshot at season join
    bpPremium: { type: Boolean, default: false },
    bpClaimedFree: { type: [Number], default: [] },
    bpClaimedPremium: { type: [Number], default: [] },

    // $TAP token (B3 on-chain claim)
    walletAddress: { type: String, default: null },
    tapClaimed: { type: Number, default: 0 }, // $TAP already claimed on-chain

    isBanned: { type: Boolean, default: false },
    lastSeenAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

export type UserSchemaType = InferSchemaType<typeof userSchema>;
export type UserDoc = HydratedDocument<UserSchemaType>;
export const User = model('User', userSchema);
