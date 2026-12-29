/** Stop at the limit: the length of the body can be undeclared. */
export async function* limited(
  body: AsyncIterable<Uint8Array>,
  limit: number,
  tooLarge: (limit: number) => Error,
) {
  let size = 0
  for await (const chunk of body) {
    size += chunk.length
    if (size > limit) {
      throw tooLarge(limit)
    }
    yield chunk
  }
}

export async function readAll(content: AsyncIterable<Uint8Array>) {
  const chunks: Uint8Array[] = []
  for await (const chunk of content) {
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}
