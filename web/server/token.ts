import { createHmac, timingSafeEqual } from 'node:crypto';

/** Who a WebGUI token was signed for, once its signature and expiry check out. */
export interface TokenOwner {
  uuid: string;
  expiresAt: number;
}

/**
 * Checks a `webgui_token` the way the guide describes: `<payload>.<signature>`, both base64url,
 * the payload `1|<uuid>|<expiresAtEpochSeconds>` and the signature HMAC-SHA256 of it with the
 * secret from the plugin's `server.json`.
 */
export function verifyToken(token: string | null | undefined, secret: Buffer, now = Date.now()): TokenOwner | null {
  if (!token) return null;
  const dot = token.indexOf('.');
  if (dot <= 0 || dot === token.length - 1) return null;
  let payload: Buffer;
  let signature: Buffer;
  try {
    payload = Buffer.from(token.slice(0, dot), 'base64url');
    signature = Buffer.from(token.slice(dot + 1), 'base64url');
  } catch {
    return null;
  }
  const expected = createHmac('sha256', secret).update(payload).digest();
  if (signature.length !== expected.length || !timingSafeEqual(signature, expected)) return null;
  const [version, uuid, expires] = payload.toString('utf8').split('|');
  const expiresAt = Number(expires);
  if (version !== '1' || !uuid || !Number.isFinite(expiresAt)) return null;
  if (expiresAt * 1000 < now) return null;
  return { uuid, expiresAt };
}
