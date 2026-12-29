import { createHash } from "node:crypto";

// Firebase has already validated the token. Keep the existing primary owner and
// accept only explicit, verified Google accounts as additional identities.
// Backups are optional. A malformed list must never broaden access.
export function ownerAccess(primary, backups = "") {
  const owner = String(primary || "").trim().toLowerCase();
  const valid = /^v1:[0-9a-f]{32}(?::[0-9a-f]{64}){1,2}$/.test(backups);
  const [, salt, ...allowed] = valid ? backups.split(":") : [];
  const configured = Boolean(owner && valid && new Set(allowed).size === allowed.length);
  return {
    configured,
    accepts(token) {
      if (!owner || token?.email_verified !== true || typeof token.email !== "string") return false;
      const email = token.email.toLowerCase();
      if (email === owner) return true;
      if (!configured || token.firebase?.sign_in_provider !== "google.com") return false;
      if (!/^[^@\s]+@[^@\s]+$/.test(email)) return false;
      // Do not remove dots or plus tags, or allow a whole domain.
      const digest = createHash("sha256").update(salt + ":" + email).digest("hex");
      return allowed.includes(digest);
    },
  };
}
