import "server-only";
import { createHash, randomBytes } from "node:crypto";

/** A random, URL-safe token for invite and confirmation links. */
export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Only the hash of a token is stored, so a database leak doesn't leak working links. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
