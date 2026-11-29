import { timingSafeEqual } from "node:crypto";

function safeEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) {
    timingSafeEqual(left, left);
    return false;
  }
  return timingSafeEqual(left, right);
}

export function verifyPassword(candidate: string): boolean {
  const expected = process.env.AUTH_PASSWORD;
  if (!expected) {
    throw new Error("AUTH_PASSWORD must be set");
  }
  return safeEqual(candidate, expected);
}
