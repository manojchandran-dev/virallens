import { createHash, randomBytes } from "node:crypto";
import argon2 from "argon2";
import type { UserDto } from "@virallens/contracts";
import type { Database } from "../../shared/db.js";
import { AppError, Errors } from "../../shared/errors.js";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  createdAt: Date;
}

export const toUserDto = (u: AuthUser): UserDto => ({
  id: u.id,
  email: u.email,
  name: u.name,
  createdAt: u.createdAt.toISOString(),
});

const ARGON_OPTS = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;
const sha256 = (s: string): string => createHash("sha256").update(s).digest("hex");

export class AuthService {
  /** Hash verified when the email is unknown so login timing does not reveal account existence. */
  private dummyHash: Promise<string>;

  constructor(
    private readonly db: Database,
    private readonly sessionTtlMs: number,
  ) {
    this.dummyHash = argon2.hash("not-a-real-password", ARGON_OPTS);
  }

  async register(input: { email: string; name: string; password: string }): Promise<{ user: AuthUser; token: string }> {
    const passwordHash = await argon2.hash(input.password, ARGON_OPTS);
    try {
      const user = await this.db.system.user.create({
        data: { email: input.email, name: input.name, passwordHash },
        select: { id: true, email: true, name: true, createdAt: true },
      });
      return { user, token: await this.createSession(user.id) };
    } catch (err) {
      if ((err as { code?: string }).code === "P2002") throw Errors.conflict("EMAIL_TAKEN", "An account with this email already exists");
      throw err;
    }
  }

  async login(email: string, password: string): Promise<{ user: AuthUser; token: string }> {
    const found = await this.db.system.user.findUnique({ where: { email } });
    const ok = await argon2.verify(found?.passwordHash ?? (await this.dummyHash), password).catch(() => false);
    if (!found || !ok) throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");
    const user = { id: found.id, email: found.email, name: found.name, createdAt: found.createdAt };
    return { user, token: await this.createSession(user.id) };
  }

  async logout(token: string): Promise<void> {
    await this.db.system.session.deleteMany({ where: { tokenHash: sha256(token) } });
    this.sessionCache.clear(); // after the delete, so a racing request cannot re-cache the revoked session
  }

  /** Short-lived cache so a page load does not pay a database round trip for every request. Revocations (logout, password change) clear it. */
  private readonly sessionCache = new Map<string, { user: AuthUser; until: number }>();
  private static readonly SESSION_CACHE_MS = 15_000;

  async authenticate(token: string): Promise<AuthUser | null> {
    const key = sha256(token);
    const hit = this.sessionCache.get(key);
    if (hit && hit.until > Date.now()) return hit.user;
    this.sessionCache.delete(key);
    const user = await this.lookupSession(token);
    if (user) {
      if (this.sessionCache.size > 5_000) this.sessionCache.clear();
      this.sessionCache.set(key, { user, until: Date.now() + AuthService.SESSION_CACHE_MS });
    }
    return user;
  }

  private async lookupSession(token: string): Promise<AuthUser | null> {
    const session = await this.db.system.session.findUnique({
      where: { tokenHash: sha256(token) },
      include: { user: { select: { id: true, email: true, name: true, createdAt: true } } },
    });
    if (!session) return null;
    if (session.expiresAt.getTime() < Date.now()) {
      await this.db.system.session.delete({ where: { id: session.id } }).catch(() => undefined);
      return null;
    }
    return session.user;
  }

  /** Changes password and revokes every other session of the user. */
  async changePassword(userId: string, currentToken: string, current: string, next: string): Promise<void> {
    const user = await this.db.system.user.findUnique({ where: { id: userId } });
    if (!user || !(await argon2.verify(user.passwordHash, current).catch(() => false))) {
      throw new AppError(400, "INVALID_CURRENT_PASSWORD", "Current password is incorrect");
    }
    const passwordHash = await argon2.hash(next, ARGON_OPTS);
    await this.db.system.$transaction([
      this.db.system.user.update({ where: { id: userId }, data: { passwordHash } }),
      this.db.system.session.deleteMany({ where: { userId, NOT: { tokenHash: sha256(currentToken) } } }),
    ]);
    this.sessionCache.clear();
  }

  private async createSession(userId: string): Promise<string> {
    const token = randomBytes(32).toString("base64url");
    await this.db.system.session.create({
      data: { userId, tokenHash: sha256(token), expiresAt: new Date(Date.now() + this.sessionTtlMs) },
    });
    return token;
  }
}
