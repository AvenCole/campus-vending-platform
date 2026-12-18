import {
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { SESSION_COOKIE } from "./constants.js";

/**
 * 本机 Node.js 使用 scrypt + 随机盐；Cloudflare Workers 免费版 CPU 限额较低，
 * 在 Worker 里改用加盐 SHA-256 以适配免费版 CPU 限额。
 */
export function hashPassword(password) {
  if (globalThis.__SUYE_FAST_HASH__) {
    const salt = globalThis.__SUYE_SEEDING__ ? "suye-demo" : randomHex(8);
    const hash = createHash("sha256").update(`${salt}:${password}`).digest("hex");
    return `sha256:${salt}:${hash}`;
  }
  const salt = randomHex(16);
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  if (typeof stored !== "string") return false;
  if (stored.startsWith("sha256:")) {
    const [, salt, hash] = stored.split(":");
    if (!salt || !hash) return false;
    return createHash("sha256").update(`${salt}:${password}`).digest("hex") === hash;
  }
  if (!stored.includes(":")) return false;
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  try {
    const expected = Buffer.from(hash, "hex");
    const actual = scryptSync(password, salt, 64);
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export function sha256(value) {
  return createHash("sha256").update(String(value)).digest("hex");
}

export function randomHex(bytes) {
  return randomBytes(bytes).toString("hex");
}

export function randomDigits(length = 6) {
  const array = new Uint32Array(length);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(array);
  } else {
    for (let i = 0; i < length; i += 1) array[i] = Math.floor(Math.random() * 0xffffffff);
  }
  return Array.from(array, (n) => String(n % 10)).join("");
}

export function parseCookies(header = "") {
  const result = {};
  for (const part of String(header || "").split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(value);
    } catch {
      result[key] = value;
    }
  }
  return result;
}

export function buildSessionCookie(token, { secure = false, maxAgeSec = 7 * 24 * 60 * 60 } = {}) {
  return `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSec}${secure ? "; Secure" : ""}`;
}

export function buildClearSessionCookie({ secure = false } = {}) {
  return `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure ? "; Secure" : ""}`;
}
