// Loaded into the tested server. Answers for Google's token endpoint, with the
// authorization code as the email of the user.
const realFetch = globalThis.fetch

const encode = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString("base64url")

globalThis.fetch = async (input, init) => {
  const request = new Request(input, init)
  if (request.url !== "https://oauth2.googleapis.com/token") {
    return realFetch(input, init)
  }
  const email = new URLSearchParams(await request.text()).get("code") ?? ""
  const claims = {
    sub: `google-${email}`,
    email,
    email_verified: !email.startsWith("unverified"),
    name: email,
  }
  return Response.json({
    access_token: "e2e",
    token_type: "Bearer",
    expires_in: 3600,
    id_token: `${encode({ alg: "none" })}.${encode(claims)}.e2e`,
  })
}
