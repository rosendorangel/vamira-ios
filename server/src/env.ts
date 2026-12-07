/** Loads the repo-root .env (or server/.env) for local runs. Real environment variables always win. */
import fs from 'node:fs';
import path from 'node:path';

for (const file of [path.resolve(process.cwd(), '.env'), path.resolve(process.cwd(), '../.env')]) {
  if (fs.existsSync(file)) {
    process.loadEnvFile(file);
    break;
  }
}
