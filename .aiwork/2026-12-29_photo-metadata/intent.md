---
status: accepted
references:
  - "Potential improvements, item 1 (original photos expose GPS): ../2026-12-28_potential-improvements/spec.md"
  - "MCP server and upload URLs: ../2026-12-24_mcp-server/plan.md"
---

# Photo metadata: import, info panel, person pages, search

## What I want

- **Work with the metadata that exists.** Improving its quality in fotoin is a separate effort, maybe later, with no commitment.
- **A workflow for uploading metadata.** The normal upload keeps taking only what EXIF has. A separate endpoint and MCP tool add the richer data from fotoin to the photos of an album.
- **Info on demand.** Nothing extra shows by default. An info button opens basic EXIF, file name, description, place, GPS, date, people on the photo, etc.
- **Person pages.**
- **Search and filters,** hidden by default and opened with a button.
- **Descriptions may be public.** The content isn't really public: URLs are hard to guess, robots are told to stay out, and no public link should point to any project, category, album or photo.

Not now: a map, better source data.

## Situation (checked 2026-12-29)

**Source.** The fotoin database has 819 calendar photos from 2012-2026, all JPEG:

| Data                | Photos                                                     |
| ------------------- | ---------------------------------------------------------- |
| Date                | 819, of which 94 are known only to the year, 14 to the month |
| At least one named person | 815 (25 people in total)                              |
| Czech description   | 453: 2012-2018 complete, 74 of 440 in 2019-2026            |
| Place               | 230, all from GPS                                          |
| Camera              | 635                                                        |

- The 74 descriptions from 2019-2026 name nobody ("Žena mluví do telefonu"). For 69 of them, fotoin now knows at least one person.
- Tags: 511, none reviewed. The most common are generic ("žena", "úsměv").
- People have a single name, mostly a nickname. 1,311 of the 1,431 named faces were assigned automatically.
- Approximate dates are marked only by a tag in the file (`Datum přibližné (rok)` or `(měsíc)`), not in the fotoin database. The year-only ones are all stored as 1 July, 12:00.
- All files fit the upload limits (longest side 3922 of 4032 px, biggest 8.4 of 10 MB), so the app stores them unchanged if they are sent as they are.

**App.**

- Media stores date, GPS, file name and dimensions. There is no place for descriptions, people, places, tags, camera or date precision.
- Public pages show none of this per photo. The album API returns the file name and date, but not GPS.
- Uploading a file again answers `already-exists` and updates nothing, so metadata needs its own path.
- New uploads get an ID made from the album and the file's bytes. Older ones have random IDs. fotoin identifies a photo by the SHA-256 of its bytes.
- The local test album "2025" has the 55 calendar photos of that year. All match by file name, none by bytes, and none has a date or GPS in the app.

**Privacy.**

- Checked in production: `robots.txt` disallows everything, and the home page, `/m/` and API responses carry `X-Robots-Tag: noindex, nofollow`. The home page links to no content. Slugs have 122 random bits.
- An album page links up to its category and project. So whoever gets one album link can reach everything in that project.

## Decisions (2026-12-29)

The reasons and the options not chosen are in `questions.html`.

### Import

1. **Photos:** the calendars are not in production. I upload all years fresh myself, using MCP, one album per year in one project. The feature starts from albums that already have their photos.
2. **Matching:** by content, then by file name if exactly one photo in the album has it. The import lists what it couldn't match and never guesses.
3. **Repeated import:** replaces the imported metadata of the photos it contains. Other photos stay as they are.
4. **Editing in the app:** not in the first version. Corrections happen in fotoin and are imported again.
5. **Format:** the endpoint and the MCP tool take a general format (description, people, place, tags, date and its precision). A local script converts the fotoin data.

### Content

6. **Descriptions that name nobody:** imported as they are.
7. **Tags:** imported for search only, not shown.
8. **Approximate dates:** shown as "asi 2014" or "asi září 2014". The imported date wins over EXIF. The calendar albums are sorted by name.

### People

9. **Scope:** a person belongs to one project.
10. **Person pages:** opened from a name in the info panel and from a "Lidé" list on the project page. No sign-in, an unguessable URL, photos grouped by year.
11. **Names:** nicknames exactly as in fotoin.

### Search and visibility

12. **Search:** the whole project from the project page, the current album from an album page. Opened by a button. Covers text, people, place and year, and ignores diacritics.
13. **GPS:** exact coordinates are visible to everyone with the link. So the original download can keep its GPS too, which goes against item 1 of the potential improvements.
14. **Links:** one album link may open the whole project, as today.

## For the spec

- The `upload-album` skill allows re-encoding big camera JPEGs. Such photos no longer match by content, only by file name.
