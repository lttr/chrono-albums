import type { PhotoMetadata } from "~~/shared/types/metadata"

export interface AlbumPhoto {
  id: string
  originalName: string | null
  contentHash: string | null
}

interface Match {
  entry: PhotoMetadata
  photoIds: string[]
  by: "content" | "name"
}

/**
 * Find the photos of the entries, first by content, then by a file name that
 * only one of the other photos has. Entries for the same photo are conflicts.
 */
export function matchMetadata(photos: AlbumPhoto[], entries: PhotoMetadata[]) {
  const byHash = Map.groupBy(photos, (photo) => photo.contentHash)
  const found = entries.map((entry) => ({
    entry,
    photoIds: (entry.sha256 ? (byHash.get(entry.sha256) ?? []) : []).map(
      (photo) => photo.id,
    ),
  }))

  const matchedByContent = new Set(found.flatMap(({ photoIds }) => photoIds))
  const byName = Map.groupBy(
    photos.filter((photo) => !matchedByContent.has(photo.id)),
    (photo) => photo.originalName,
  )
  const candidates = found.map(({ entry, photoIds }): Match => {
    if (photoIds.length > 0) {
      return { entry, photoIds, by: "content" }
    }
    const named = entry.fileName ? (byName.get(entry.fileName) ?? []) : []
    return {
      entry,
      photoIds: named.length === 1 ? [named[0]!.id] : [],
      by: "name",
    }
  })

  const claims = Map.groupBy(
    candidates.flatMap(({ photoIds }) => photoIds),
    (id) => id,
  )
  const isConflict = (match: Match) =>
    match.photoIds.some((id) => claims.get(id)!.length > 1)
  return {
    matches: candidates.filter(
      (match) => match.photoIds.length > 0 && !isConflict(match),
    ),
    conflicts: candidates.filter(isConflict).map(({ entry }) => entry),
    unmatched: candidates
      .filter(({ photoIds }) => photoIds.length === 0)
      .map(({ entry }) => entry),
  }
}
