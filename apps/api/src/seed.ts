import 'dotenv/config';
import mongoose from 'mongoose';
import { DEFAULT_GAME_CONFIG } from '@tap/shared';
import { env } from './config/env.js';
import { AdminUser } from './modules/admin/admin-user.model.js';
import { TaskModel } from './modules/task/task.model.js';
import { hashPassword } from './common/security.js';
import { saveConfig } from './modules/game-config/game-config.service.js';

const SAMPLE_TASKS = [
  {
    title: 'Join our channel',
    type: 'link',
    target: 'https://t.me/telegram',
    reward: 5000,
    icon: '📢',
    sortOrder: 1,
  },
  {
    title: 'Invite 3 friends',
    type: 'invite',
    target: '3',
    reward: 25000,
    icon: '🤝',
    sortOrder: 2,
  },
  {
    title: 'Reach 10,000 coins',
    type: 'balance',
    target: '10000',
    reward: 5000,
    icon: '🎯',
    sortOrder: 3,
  },
];

async function seed(): Promise<void> {
  await mongoose.connect(env.MONGODB_URI);

  await saveConfig(DEFAULT_GAME_CONFIG);

  for (const t of SAMPLE_TASKS) {
    await TaskModel.findOneAndUpdate({ title: t.title }, t, { upsert: true });
  }

  const email = env.ADMIN_EMAIL;
  const password = env.ADMIN_PASSWORD;
  await AdminUser.findOneAndUpdate(
    { email },
    { email, passwordHash: hashPassword(password), name: 'Admin', role: 'superadmin' },
    { upsert: true },
  );

  console.log('seeded game config, admin and sample tasks');
  console.log(`   Admin login: ${email} / ${password}`);
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
