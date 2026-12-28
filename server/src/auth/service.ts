import crypto from 'node:crypto';
import * as OTPAuth from 'otpauth';
import type { Db } from '../db/index.js';
import { hashPassword, verifyPassword } from './passwords.js';
import { uuid, sha256, HttpError } from '../lib/util.js';
import { encryptString, decryptString, subkey } from '../storage/crypto.js';
import { createDefaultWorkspaces } from '../lib/workspaces.js';

export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14;

export interface SessionUser { id: string; email: string; name: string; mfaEnabled: boolean; sessionId: string; mfaPending: boolean }

export class AuthService {
  private totpKey: Buffer;
  private failures = new Map<string, { count: number; until: number }>();
  constructor(private db: Db, masterKey: Buffer) { this.totpKey = subkey(masterKey, 'totp'); }

  async register(email: string, password: string, name: string) {
    email = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, 'Enter a valid email address');
    if (password.length < 10) throw new HttpError(400, 'Password must be at least 10 characters');
    const existing = await this.db.query('SELECT 1 FROM users WHERE email=$1', [email]);
    if (existing.rows.length) throw new HttpError(409, 'An account with this email already exists');
    const id = uuid();
    const hash = await hashPassword(password);
    await this.db.tx(async (t) => {
      await t.query('INSERT INTO users (id,email,name,password_hash) VALUES ($1,$2,$3,$4)', [id, email, name.trim() || email, hash]);
      await createDefaultWorkspaces(t, id);
    });
    return id;
  }

  private throttleKey(email: string, ip: string) { return `${email}|${ip}`; }

  async login(email: string, password: string, ip: string, userAgent: string) {
    email = email.trim().toLowerCase();
    const k = this.throttleKey(email, ip);
    const f = this.failures.get(k);
    if (f && f.until > Date.now()) throw new HttpError(429, 'Too many attempts. Try again in a few minutes.');
    const { rows } = await this.db.query<{ id: string; password_hash: string; mfa_enabled: boolean }>(
      'SELECT id, password_hash, mfa_enabled FROM users WHERE email=$1', [email]);
    const ok = rows[0] ? await verifyPassword(password, rows[0].password_hash) : (await verifyPassword(password, 'scrypt$16384$8$1$AAAA$AAAA'), false);
    if (!ok) {
      const count = (f?.count ?? 0) + 1;
      this.failures.set(k, { count, until: count >= 5 ? Date.now() + 5 * 60_000 : 0 });
      throw new HttpError(401, 'Email or password is incorrect');
    }
    this.failures.delete(k);
    return this.createSession(rows[0].id, rows[0].mfa_enabled, ip, userAgent);
  }

  /** Re-checks the password before something that can't be undone. Shares the sign-in limit on wrong guesses. */
  async confirmPassword(userId: string, password: string, ip: string) {
    const { rows } = await this.db.query<{ email: string; password_hash: string }>('SELECT email, password_hash FROM users WHERE id=$1', [userId]);
    if (!rows[0]) throw new HttpError(401, 'Sign in first');
    const k = this.throttleKey(rows[0].email, ip);
    const f = this.failures.get(k);
    if (f && f.until > Date.now()) throw new HttpError(429, 'Too many attempts. Try again in a few minutes.');
    if (!(await verifyPassword(password, rows[0].password_hash))) {
      const count = (f?.count ?? 0) + 1;
      this.failures.set(k, { count, until: count >= 5 ? Date.now() + 5 * 60_000 : 0 });
      throw new HttpError(403, 'That password is incorrect');
    }
    this.failures.delete(k);
  }

  async createSession(userId: string, mfaPending: boolean, ip: string, userAgent: string) {
    const token = crypto.randomBytes(32).toString('base64url');
    await this.db.query(
      'INSERT INTO sessions (id,user_id,mfa_pending,ip,user_agent,expires_at) VALUES ($1,$2,$3,$4,$5,$6)',
      [sha256(token), userId, mfaPending, ip, userAgent.slice(0, 200), new Date(Date.now() + SESSION_TTL_MS)]);
    return { token, mfaRequired: mfaPending };
  }

  async resolve(token: string | undefined): Promise<SessionUser | null> {
    if (!token) return null;
    const id = sha256(token);
    const { rows } = await this.db.query<any>(
      `SELECT s.id as sid, s.mfa_pending, s.expires_at, u.id, u.email, u.name, u.mfa_enabled
       FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id=$1`, [id]);
    const r = rows[0];
    if (!r || new Date(r.expires_at).getTime() < Date.now()) return null;
    await this.db.query('UPDATE sessions SET last_seen_at=now() WHERE id=$1', [id]);
    return { id: r.id, email: r.email, name: r.name, mfaEnabled: r.mfa_enabled, sessionId: r.sid, mfaPending: r.mfa_pending };
  }

  async logout(sessionId: string) { await this.db.query('DELETE FROM sessions WHERE id=$1', [sessionId]); }

  async listSessions(userId: string) {
    return (await this.db.query('SELECT id, ip, user_agent, created_at, last_seen_at FROM sessions WHERE user_id=$1 AND mfa_pending=false ORDER BY last_seen_at DESC', [userId])).rows;
  }

  // ---- TOTP multi-factor authentication ----
  private totp(secret: string, email: string) {
    return new OTPAuth.TOTP({ issuer: 'Vamira', label: email, algorithm: 'SHA1', digits: 6, period: 30, secret: OTPAuth.Secret.fromBase32(secret) });
  }

  async beginMfaEnrollment(userId: string, email: string) {
    const secret = new OTPAuth.Secret({ size: 20 }).base32;
    await this.db.query('UPDATE users SET totp_secret_enc=$1, mfa_enabled=false WHERE id=$2', [encryptString(this.totpKey, secret), userId]);
    return { secret, otpauthUrl: this.totp(secret, email).toString() };
  }

  private async checkCode(userId: string, code: string) {
    const { rows } = await this.db.query<any>('SELECT email, totp_secret_enc FROM users WHERE id=$1', [userId]);
    if (!rows[0]?.totp_secret_enc) return false;
    const secret = decryptString(this.totpKey, rows[0].totp_secret_enc);
    return this.totp(secret, rows[0].email).validate({ token: code.replace(/\s/g, ''), window: 1 }) !== null;
  }

  async confirmMfaEnrollment(userId: string, code: string) {
    if (!(await this.checkCode(userId, code))) throw new HttpError(400, 'That code did not match. Try the current code from your authenticator.');
    await this.db.query('UPDATE users SET mfa_enabled=true WHERE id=$1', [userId]);
  }

  async completeMfaLogin(sessionId: string, userId: string, code: string) {
    if (!(await this.checkCode(userId, code))) throw new HttpError(401, 'Invalid verification code');
    await this.db.query('UPDATE sessions SET mfa_pending=false WHERE id=$1', [sessionId]);
  }

  /** Exposed for tests only: generate the current TOTP code for a user. */
  async currentCodeForTests(userId: string) {
    const { rows } = await this.db.query<any>('SELECT email, totp_secret_enc FROM users WHERE id=$1', [userId]);
    return this.totp(decryptString(this.totpKey, rows[0].totp_secret_enc), rows[0].email).generate();
  }
}
