// Real Postgres, Redis and MongoDB (see docker-compose.yml), each on a database kept
// apart from dev data. CI overrides these through the TEST_* variables.
export const testServices = {
  DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgres://tap:tap@127.0.0.1:15460/tap_test',
  REDIS_URL: process.env.TEST_REDIS_URL ?? 'redis://127.0.0.1:15461/1',
  MONGODB_URI: process.env.TEST_MONGODB_URI ?? 'mongodb://127.0.0.1:15462/tap_test',
};
