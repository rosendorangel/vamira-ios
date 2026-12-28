/**
 * Backs up, checks or restores a whole Vamira install.
 * Usage: npm run backup --workspace server -- create|verify|restore <file>
 * Asks for the passphrase, or reads VAMIRA_BACKUP_PASSPHRASE for scheduled runs.
 */
import '../env.js';
import fs from 'node:fs';
import readline from 'node:readline';
import { Writable } from 'node:stream';
import { createContext } from '../bootstrap.js';
import { createBackup, restoreBackup, verifyBackup, type BackupSummary } from '../backup/service.js';
import { MIN_PASSPHRASE } from '../backup/format.js';

async function askHidden(question: string): Promise<string> {
  process.stdout.write(question);
  const rl = readline.createInterface({ input: process.stdin, output: new Writable({ write: (_c, _e, cb) => cb() }), terminal: true });
  return new Promise((resolve, reject) => {
    rl.on('SIGINT', () => { rl.close(); reject(new Error('Cancelled')); });
    rl.question('', (a) => { rl.close(); process.stdout.write('\n'); resolve(a); });
  });
}

async function getPassphrase(confirm: boolean) {
  const env = process.env.VAMIRA_BACKUP_PASSPHRASE;
  if (env) return env;
  if (!process.stdin.isTTY) throw new Error('Set VAMIRA_BACKUP_PASSPHRASE, or run this in a terminal to be asked for it');
  const p = await askHidden(confirm ? `Choose a backup passphrase (at least ${MIN_PASSPHRASE} characters, nothing shows as you type): ` : 'Backup passphrase: ');
  if (confirm && p.length < MIN_PASSPHRASE) throw new Error(`The backup passphrase must be at least ${MIN_PASSPHRASE} characters`);
  if (confirm && (await askHidden('Type it again: ')) !== p) throw new Error('The two passphrases are different');
  return p;
}

const describe = (s: BackupSummary) => `${s.rows.documents} documents, ${s.objects} files, ${s.rows.users} accounts (backup from ${s.createdAt})`;

async function main() {
  const [action, file] = process.argv.slice(2);
  if (!['create', 'verify', 'restore'].includes(action) || !file) throw new Error('Usage: backup create|verify|restore <file>');
  if (action === 'create' && fs.existsSync(file)) throw new Error(`${file} already exists. Choose a new name.`);
  if (action !== 'create' && !fs.existsSync(file)) throw new Error(`${file} was not found`);
  const passphrase = await getPassphrase(action === 'create');
  if (action === 'verify') { console.log(`Backup is complete and readable: ${describe(await verifyBackup(file, passphrase))}`); return; }
  const ctx = await createContext();
  try {
    if (action === 'create') {
      await createBackup(ctx, file, passphrase);
      // Read it back before calling it a backup.
      console.log(`Backed up and checked: ${describe(await verifyBackup(file, passphrase))}`);
    } else console.log(`Restored: ${describe(await restoreBackup(ctx, file, passphrase))}. Sign in with your usual email and password.`);
  } finally { await ctx.db.close(); }
}

main().catch((e) => { console.error(`[vamira] ${e.message}`); process.exitCode = 1; });
