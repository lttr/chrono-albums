import { createHmac } from "node:crypto"
import { z } from "zod"
import { isSameSecret } from "~~/server/utils/secrets"

const ClaimsSchema = z.object({
  albumId: z.string(),
  userId: z.string(),
  /** Milliseconds since the epoch */
  expiresAt: z.number(),
})

export type UploadClaims = z.infer<typeof ClaimsSchema>

/** Token that lets its holder add photos to one album as the user. */
export function createUploadToken(claims: UploadClaims, secret: string) {
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url")
  return `${payload}.${sign(payload, secret)}`
}

/** Claims of a token this server signed, expired or not; else `undefined`. */
export function readUploadToken(token: string, secret: string) {
  const [payload, signature, ...rest] = token.split(".")
  if (!payload || !signature || rest.length > 0) {
    return undefined
  }
  if (!isSameSecret(signature, sign(payload, secret))) {
    return undefined
  }
  return ClaimsSchema.parse(
    JSON.parse(Buffer.from(payload, "base64url").toString()),
  )
}

function sign(payload: string, secret: string) {
  if (!secret) {
    throw new Error("Upload tokens need a secret")
  }
  // The prefix keeps these signatures apart from other uses of the secret
  return createHmac("sha256", secret)
    .update(`photo-upload:${payload}`)
    .digest("base64url")
}
