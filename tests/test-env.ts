/** Environment used by the test suite (applied to test workers and the global setup). */
export const testEnv = {
  NODE_ENV: 'test',
  DATABASE_URL:
    process.env.TEST_DATABASE_URL ??
    'postgresql://ecommerce:ecommerce@localhost:5433/ecommerce_test',
  JWT_ACCESS_SECRET: 'test-secret-that-is-long-enough-for-hs256-signing',
  APP_URL: 'http://localhost:5173',
  EMAIL_FROM: 'Shop <no-reply@example.com>',
  SMTP_HOST: 'localhost',
  LOG_LEVEL: 'silent',
  CORS_ORIGINS: 'http://localhost:5173',
  RATE_LIMIT_MAX: '10000',
  AUTH_RATE_LIMIT_MAX: '10000',
};
