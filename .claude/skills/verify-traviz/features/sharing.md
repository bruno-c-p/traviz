# Sharing

A signed-in user makes a public, read-only link to a frozen copy of their marks from the account menu. Anyone with the link, signed in or not, sees the visited count, a chip per state, a spinning preview globe painted with the copy and the marked countries grouped by state, then continent. The same copy renders as a 1200 by 630 PNG, used as the Open Graph card and the `Download image` file. Marks made after the link do not change it. There is no way to list or delete links yet.

## Sub-features

- `share-create` is the `Share` section of the `Account` dialog. `Create link` (it reads `Creating link…` while it waits) shows the `Share link` text box with the URL, and `Copy`, `Open` and `Image` beside it. The button then reads `Create a new link`, and each press stores another row. While a mark is still saving it sends nothing and shows `Your marks are still saving. Try again in a moment.` A failure shows an alert under the button and keeps the previous link.
- `share-page` is `/share?id=<22 characters>`. The `h1` reads `<n>` and `countries visited.` (`country` for one), with `Shared map · <date>` above it, the chips `Visited <n>`, `Want to go <n>` and `Not interested <n>`, the links `Make your own map` (to `/welcome`) and `Download image`, and a `Countries` section. It answers with `cache-control: public, max-age=300` and `og:image` and `twitter:image` meta pointing at the PNG with `twitter:card` `summary_large_image`.
- `share-missing` is the same route with an unknown or malformed id: status 404, `This map isn’t here.` and `Make your own map`.
- `share-image` is `/share/image?id=`: `image/png`, 1200 by 630, `cache-control: public, max-age=31536000, immutable`. `&download=1` adds `content-disposition: attachment`. An unknown id answers 404 text.

## How to get to it (user POV)

- Signed in, choose the `Account and theme` button, then `Create link` under `Share`.
- Anyone opens the copied link. Signed in or out, the page renders the same.

## Driving it with playwright-core

Preconditions:

- Baseline from the README. Make marks first through `/list` (see [country-list.md](country-list.md)), and clear them at the end.

- **Create.** Open the account menu, wait for `[data-account-email]` to have text, then click `dialog.getByRole("button", { name: "Create link" })` and `settle`. `dialog.getByRole("textbox", { name: "Share link" })` holds `<origin>/share?id=<id>`. Read the `shares` table of `.data/dev.db` with `bun:sqlite` (`SELECT id, user_id, marks FROM shares`): one new row, whose `marks` is the user's marks as `CODE=state&...`.
- **Frozen.** Mark another country after creating the link. The share page does not list it.
- **View.** Open the link with `openPage` and no `signIn`, at 375, 768 and 1440 px. Check the `h1`, the `#countries` text, that `[data-globe] canvas` exists and the status 200.
- **Image.** Fetch the `og:image` URL with `page.request.get`. Bytes 16 to 23 of the body are the width 1200 and height 630 as big-endian integers.
- **Missing.** `/share?id=AAAAAAAAAAAAAAAAAAAAAA` answers 404. The browser logs one `Failed to load resource` console error for it, which is expected.

## Gotchas

- `/share` reads `id` from the query string, because `ROUTES` allows no dynamic segments.
- The absolute `og:image` URL comes from the request's `Host` and `x-forwarded-proto`, so it names the port the verify server runs on.
- The card's text uses a font subset of printable ASCII, so a date or label outside it would not render. Country names appear only on the page, not in the card.
- `bun run check` deletes nothing in `shares`. Rows made by a journey stay in `.data/dev.db`; delete them with `bun:sqlite` if a later run needs an empty table.
