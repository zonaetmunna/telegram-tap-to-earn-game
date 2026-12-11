import { DEFAULT_GAME_CONFIG, gameConfigSchema, type GameConfig } from '@tap/shared';
import { GameConfigModel } from './game-config.model.js';

let cache: GameConfig | null = null;

/** The live GameConfig (cached). Falls back to defaults if none is seeded. */
export async function getConfig(): Promise<GameConfig> {
  if (cache) return cache;
  const doc = await GameConfigModel.findById('singleton').lean();
  const parsed = doc ? gameConfigSchema.safeParse(doc.data) : null;
  cache = parsed?.success ? parsed.data : DEFAULT_GAME_CONFIG;
  return cache;
}

export async function saveConfig(config: GameConfig): Promise<GameConfig> {
  await GameConfigModel.findByIdAndUpdate('singleton', { data: config }, { upsert: true });
  cache = config;
  return config;
}

export function clearConfigCache(): void {
  cache = null;
}
