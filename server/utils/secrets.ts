import { createHash, timingSafeEqual } from "node:crypto"

/** Compare two secrets without leaking through timing where they differ. */
export function isSameSecret(a: string, b: string) {
  // Hashes have the equal length that timingSafeEqual needs
  const [hashA, hashB] = [a, b].map((value) =>
    createHash("sha256").update(value).digest(),
  )
  return timingSafeEqual(hashA!, hashB!)
}
