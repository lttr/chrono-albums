# Data Model

## Content

```
┌─────────────┐
│   Project   │
│─────────────│
│ id          │
│ name        │
│ slug        │
│ createdAt   │
└──────┬──────┘
       │
       │ 1:N
       ▼
┌─────────────┐         ┌─────────────┐
│  Category   │◄────────│    Album    │
│─────────────│  N:1    │─────────────│
│ id          │ (opt)   │ id          │
│ name        │         │ title       │
│ slug        │         │ slug        │
│ projectId ──┼─────────│ projectId ──┼──► Project (1:N)
└──────┬──────┘         │ categoryId  │
       │                │ year, month │
       │ 1:N            └──────┬──────┘
       ▼                       │
   (albums)                    │ 1:N
                               ▼
                        ┌─────────────┐
                        │    Media    │
                        │─────────────│
                        │ id, slug    │
                        │ albumId     │
                        │ fileName    │
                        │ kind        │  ← "image" | "video"
                        │ mimeType    │
                        │ width/height│
                        │ dateTaken   │
                        │ GPS coords  │  ← lat, lon, alt
                        │ lqip        │  ← base64 blur placeholder
                        │ *Path       │  ← thumbnail, full, original
                        │ (video)     │  ← posterPath, webPath, duration
                        │ processing  │  ← 0=ready, 1=transcoding, -1=failed
                        └──────┬──────┘
                               │
                               │ 1:N (video only)
                               ▼
                        ┌─────────────┐
                        │     Job     │
                        │─────────────│
                        │ id          │
                        │ mediaId     │
                        │ type        │  ← "video_transcode"
                        │ status      │  ← pending/processing/completed/failed
                        │ source/target│
                        │ attempts    │
                        └─────────────┘
```

## Photo metadata

```
┌─────────────┐          ┌─────────────┐          ┌─────────────┐
│    Media    │          │ MediaPerson │          │   Person    │
│─────────────│          │─────────────│          │─────────────│
│ id          │◄─────────│ mediaId     │          │ id          │
│ contentHash │          │ personId ───┼─────────►│ name        │
│ exif (JSON) │          │ position    │          │ slug        │
└──────┬──────┘          └─────────────┘          │ projectId ──┼──► Project (1:N)
       │ 1:0..1                                   └─────────────┘
       ▼
┌───────────────┐
│   MediaInfo   │
│───────────────│
│ mediaId       │
│ description   │
│ place, region,│
│ country       │
│ dateTaken     │
│ datePrecision │  ← exact | month | year
│ tags          │
│ searchText    │  ← lower case, no diacritics
└───────────────┘
```

- **Media** has what the server reads from the file: `contentHash` (SHA-256 of the original) and `exif` (camera and exposure).
- **MediaInfo** has only imported data. An import replaces all of it for the photos it names.
- **Effective date**: the imported date, or the date from the file without one. Lists, person pages and search use it (`server/utils/effectiveDate.ts`).
- **Person** belongs to one project and its name is unique there. A photo moved to another project is linked to the people of that project. People without photos stay in the table, but have no public page.

## Auth & Access

```
┌─────────────┐          ┌───────────────────┐          ┌─────────────┐
│    User     │          │ ProjectMembership │          │   Project   │
│─────────────│          │───────────────────│          │─────────────│
│ id          │◄─────────│ userId            │          │ id          │
│ name        │          │ projectId ────────┼─────────►│ name        │
│ email       │          │ role              │          │ ...         │
│ image       │          └───────────────────┘          └─────────────┘
└──────┬──────┘
       │                   role: "owner" | "member"
       │ 1:N
       ▼
┌─────────────┐          ┌─────────────┐
│   Session   │          │   Account   │
│─────────────│          │─────────────│
│ id          │          │ id          │
│ userId      │          │ userId      │
│ token       │          │ providerId  │  ← "google"
│ expiresAt   │          │ accountId   │
│ ipAddress   │          │ tokens...   │
│ userAgent   │          └─────────────┘
└─────────────┘
```

## Relationships

- **Project** is top-level container
- **Category** groups albums within a project (optional)
- **Album** has year/month + belongs to project (directly) and optionally a category
- **Media** stores files with metadata (EXIF, GPS, dimensions, variant paths)
- **Job** tracks async processing tasks (video transcoding)
- **User** authenticates via Google OAuth
- **Session** tracks active logins with device info
- **Account** links OAuth providers to users
- **ProjectMembership** links users to projects with a role
- **ProjectInvitation** holds the email and project of an invited person until their first sign-in
