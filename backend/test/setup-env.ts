// Runs before each e2e test file. E2E_DB_FILE selects an isolated SQLite file so parallel agents never share a DB.
import { TOKEN } from '../scripts/fake-turso';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  process.env.E2E_ONLINE_URL ??
  'file:' + (process.env.E2E_DB_FILE ?? './test/e2e.db');
if (process.env.E2E_ONLINE_URL) process.env.DATABASE_TOKEN = TOKEN;
process.env.APP_ORIGIN = 'http://localhost:5173';
process.env.DEV_LOGIN_ENABLED = 'true';
process.env.DEV_LOGIN_CODE = 'test-code-123';
process.env.GOOGLE_CLIENT_ID = 'test-client.apps.googleusercontent.com';
// A test file does more in a minute than a person. edge.e2e-spec.ts sets low limits and tests them.
process.env.REQUESTS_PER_MINUTE = '100000';
process.env.WRITES_PER_MINUTE = '100000';
process.env.ANONYMOUS_WRITES_PER_MINUTE = '100000';
