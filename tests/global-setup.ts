import { execSync } from 'node:child_process';
import { testEnv } from './test-env.js';

/** Applies migrations to the test database once before the suite runs. */
export default function setup() {
  execSync('npx prisma migrate deploy', { stdio: 'inherit', env: { ...process.env, ...testEnv } });
}
