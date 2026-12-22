# Coin Shop — Deployment & Maintenance Guide

This is the guide for the coin shop on **christavakoli.com** (the "For Sale"
section). It explains what each file does, how to publish changes, and how to
do the everyday jobs: add photos, mark a coin sold, change a price.

You do **not** need to be a developer. Almost everything day-to-day happens in
one file (`coins-data.js`) or by dropping photo files into one folder
(`coins/`). If anything here looks risky, ask Muse to do it through GitHub
instead — every change is recorded in Git history and can be undone
(see [Rollback](#rollback-undoing-a-change)).

---

## The big picture

The site is a plain static website hosted on **GitHub Pages**. There is no
database and no server to maintain. The shop works like this:

- `forsale.html` shows the grid of coins (3 per row): photo, name, price.
- Clicking a coin opens `coin.html?id=<coin-id>`, a single detail-page
  template that fills itself in with that coin's photos and details.
- All the coin information (names, prices, mintages, quantities, etc.) lives
  in **one data file**, `coins-data.js`. Both pages read from it, so a price
  only ever needs editing in one place.
- Photos live in the `coins/` folder and are matched to coins **by filename**.
  No code changes are needed to add photos.
- Buyers contact **cetinquiries@gmail.com** for inquiries; payment is by
  **e-transfer or crypto, or at local pickup** (stated on both shop pages).
- Once a day, an automatic job (a GitHub Action) checks the silver price and
  updates the melt-based coin prices if silver has moved enough. You don't
  have to do anything for this.

The shop deliberately reuses the site's existing look: same header and top
tabs (Home / Market / For Sale / Blog / Tools), same dark animated background
(`background.js`), same card styling (`style.css`). Shop-specific styling is
kept separate in `coin-shop.css` so the rest of the site is untouched.

---

## File map

Everything below sits in the root of the website repository, next to
`index.html`, `market.html`, `blog.html`, etc.

| File / folder | What it is | Do you edit it? |
|---|---|---|
| `forsale.html` | The shop grid page. Reads `coins-data.js` and builds the 3-per-row grid (photo, name, price), with search / filter / sort. | Rarely — only if you want to change the page heading or intro text. |
| `coin.html` | The detail page template. Opened as `coin.html?id=<coin-id>`; shows that coin's photos and full details (issuer, year, mintmark, composition, weight, diameter, mintage, reference, quantity). | Rarely — only for layout changes. |
| `coins-data.js` | **The coin catalogue.** One entry per coin listing: id, name, year, price (CAD), quantity available, mintage, composition, weight, etc., plus the silver spot price the melt-based prices were calculated from. | **Yes — this is the main file you (or Muse) edit** for prices, quantities, and sold coins. |
| `coin-shop.css` | Extra styling used only by the shop pages (grid cards, detail layout, placeholders, badges). Loaded *in addition to* the site-wide `style.css`. | Only for visual tweaks. |
| `style.css` | The site-wide stylesheet (existing). Shared by every page. | Leave alone unless changing the whole site's look. |
| `background.js` | The animated maze background (existing). | Leave alone. |
| `coins/` | **Photo folder.** One set of images per coin, named by the coin's id: `<coin-id>-1.jpg`, `<coin-id>-2.jpg`, … | **Yes — drop photo files in here.** |
| `scripts/` | `update-prices.mjs` (run by the daily silver update) and `validate.py` (checks data totals/links). There is **no generator script** in the repo — regenerating from the spreadsheet is done by Muse. | No. |
| `.github/workflows/` | The daily silver-price update job (a GitHub Action). Runs on GitHub's servers on a schedule. | No — set up once; see below. |
| `logowebsite1.png` | Site logo (existing). | No. |
| `404.html` | Branded not-found page linking back to the shop/home. | No. |
| `sitemap.xml` / `robots.txt` | Search-engine index (site pages + every coin detail URL) and crawler rules pointing to it. | No — regenerated when listings change in bulk. |
| `og-coins.svg` / `og-coins.png` | Social-share preview image source / PNG export. Pages currently fall back to the logo until the PNG is uploaded. | No. |
| `coins/README-photos.md` | Photo manifest: exact `-1`…`-8.jpg` filename for every listing. | No — look up filenames here. |
| `coins/placeholder.svg` | Generic "photo coming soon" artwork (pages use a styled placeholder with the coin name). | No. |
| `COIN-SHOP-README.md` | This guide (kept separate so the repo's own `README.md` is untouched). | No. |

> **Golden rule:** if you only remember one thing — *prices and quantities
> live in `coins-data.js`, photos live in `coins/`, and everything else is
> plumbing.*

---

## Publishing changes (getting them live)

The live site updates automatically whenever changes land in the GitHub
repository's publishing branch (usually `main`). GitHub Pages rebuilds the
site within a minute or two. There are two ways to get changes in:

### Option A — Let Muse do it through GitHub (recommended)

1. **Connect GitHub.** In Muse, use the GitHub connector's connect link and
   sign in with your own GitHub account. You never give Muse your password
   or a token — you authorize it under your own login.
2. **Select the repository.** After connecting, GitHub asks which
   repositories Muse may access. Choose **only the christavakoli.com website
   repository**. Muse cannot see or touch your other repos.
3. **Ask for the change in chat** ("mark the 1967 goose dollar sold",
   "raise the Morgan dollar to $70", "add these photos"). Muse prepares the
   edit and shows it to you.
4. **Approve the write.** Every change Muse makes to the repo asks for your
   approval first. Nothing is published until you approve.
5. Wait a minute or two, then refresh christavakoli.com to see it live
   (a hard refresh — Ctrl/Cmd + Shift + R — if your browser cached the old
   page).

### Option B — Manual upload on github.com

1. Go to the repository on github.com and open the file you want to change
   (or use **Add file → Upload files** for photos).
2. For a text file like `coins-data.js`, click the pencil icon, make the
   edit, then **Commit changes** with a short message saying what you did
   (e.g. "Mark 1967 goose dollar sold").
3. For photos, open the `coins/` folder, **Add file → Upload files**, drag
   the images in, and commit.
4. GitHub Pages republishes automatically in a minute or two.

Either way, every publish is a **commit** — a permanent, dated snapshot.
That is what makes rollback (below) possible.

---

## Adding photos

Photos are matched to coins purely by filename. Each coin in
`coins-data.js` has an `id` (a short slug like `canada-1-dollar-elizabeth-ii-2nd-portrait-confederation-1967`).
Its photos are:

```
coins/canada-1-dollar-elizabeth-ii-2nd-portrait-confederation-1967-1.jpg   ← main photo (grid + detail page)
coins/canada-1-dollar-elizabeth-ii-2nd-portrait-confederation-1967-2.jpg   ← second photo (detail page)
coins/canada-1-dollar-elizabeth-ii-2nd-portrait-confederation-1967-3.jpg   ← third photo, up to -8.jpg
```

Rules of thumb:

- **Naming:** `<coin-id>-1.jpg`, `-2.jpg`, `-3.jpg`, … in order. Suggested
  order: `1` = obverse (front), `2` = reverse (back), `3`+ = edge, close-ups,
  packaging, certificate.
- **Gaps are shown, not hidden:** number consecutively from 1 anyway
  (2–8 photos per coin). The detail page probes all 8 slots and displays
  whichever exist — `…-1.jpg` and `…-3.jpg` with no `-2` still shows both —
  but sequential numbering keeps the gallery order predictable.
- **Where to find a coin's id:** open the coin on the live site — the id is
  in the address bar after `coin.html?id=`. It is also the `id` field of the
  coin's entry in `coins-data.js`.
- **Format:** `.jpg` is expected. Keep files reasonably sized (roughly
  1200px on the long side is plenty) so pages load fast on phones.
- **No photo yet?** That's fine. Coins without a `-1.jpg` show a styled
  placeholder with the coin's name. The moment you add the file, the real
  photo appears — no code edit needed.
- **Replacing a photo:** upload a new file with the exact same name and
  overwrite. Browsers may cache the old image for a while; a hard refresh
  shows the new one.

To add photos, either hand them to Muse in chat (it will name and upload
them for your approval) or upload them yourself into `coins/` on github.com
(Option B above).

---

## Marking a coin sold

Edit that coin's entry in `coins-data.js`. Each entry looks roughly like:

```js
{"id": "canada-1-dollar-elizabeth-ii-2nd-portrait-confederation-1967",
 "name": "1 Dollar - Elizabeth II (2nd portrait, Confederation) 1967",
 "issuer": "Canada", "year": 1967, "price": 52.0, "qty": 3, …}
```

Field names are exactly `price` (CAD) and `qty` — entries are one per line;
edit the numbers in place and keep the commas/quotes as they are.

- **One of several sold:** reduce `qty` by the number sold
  (e.g. `"qty": 3` → `"qty": 2`). The card shows how many are available.
- **All sold:** set `"qty": 0`. The coin **stays listed** with a **Sold**
  badge on the grid and "Sold" on its detail page, is excluded from
  related-coins suggestions, and no longer counts in the available total. Keeping the entry with quantity 0 is the tidy option:
  the detail page still works if someone has the link, and restocking later
  is just bumping the number back up.
- **Removing a listing entirely:** delete the coin's whole entry from
  `coins-data.js` (from its opening `{` to the matching `},`). The card and
  detail page disappear. You can leave its photos in `coins/` harmlessly, or
  delete them too. Prefer `"qty": 0` unless you're sure you'll never
  list that coin again — deleting and re-adding means re-typing all its
  details.
- **Coins you decided to keep** (the not-for-sale list) simply aren't in
  `coins-data.js` at all, or sit at `"qty": 0`. If you change your mind,
  ask Muse to add the entry from the priced spreadsheet.

After editing, publish (Option A or B above) and check the live page.

---

## Editing a price manually

1. Open `coins-data.js` and find the coin's entry (search for its name or id).
2. Change its `price` field (e.g. `"price": 52.0` → `"price": 58.0`). Prices are
   in **Canadian dollars** — the number is what the site displays.
3. Publish the change.

Notes:

- The grid and the detail page both read this one number, so they can never
  disagree.
- **Melt-based coins** (common coins priced at silver melt + 25%) may be
  overwritten by the daily silver update (next section) if silver moves.
  If you hand-set a price on a melt-based coin and want it to *stay*, tell
  Muse — the coin can be switched to a fixed "market reference" price that
  the daily job leaves alone (with melt + 25% kept only as a floor).
- **Market-reference coins** (low-mintage / scarcer pieces priced from eBay
  sold data) are not moved by the daily job, except that the job will never
  let them fall below melt + 25% if silver rises a lot.

---

## The daily silver update (automatic)

A GitHub Action in `.github/workflows/` runs once a day on GitHub's servers.
You don't need to start it, watch it, or keep your computer on.

What it does:

1. Fetches the current silver spot price in Canadian dollars per troy ounce.
2. Compares it with the spot price stored in `coins-data.js` (the one the
   current melt-based prices were calculated from).
3. **1% threshold:** if silver has moved **less than 1%**, it does nothing —
   no commit, no price changes. This avoids the repository filling up with
   meaningless daily commits for a few cents of movement.
4. If silver has moved **1% or more**, it recalculates every melt-based
   coin's price (melt value + 25%, rounded the same way as the spreadsheet),
   checks the melt + 25% floor under market-reference coins, updates the
   stored spot price in `coins-data.js`, and commits the change with a
   message noting the old and new spot price. GitHub Pages then republishes
   the site automatically.

Things to know:

- The job only ever edits `coins-data.js`. It cannot change photos, layout,
  quantities, or which coins are listed.
- Every automatic update is an ordinary commit in the repo history, so you
  can see exactly what changed and roll it back like any other change.
- If the silver price source is unreachable one day, the job simply fails
  that run and tries again the next day; the site keeps yesterday's prices.
  Nothing breaks.
- To pause it (e.g. while you're away and don't want prices moving), ask
  Muse to disable the workflow, or on github.com go to **Actions → the
  silver update workflow → ⋯ → Disable workflow**. Re-enable the same way.
- Want a different threshold or run time? That's a one-line change in the
  workflow file — ask Muse.

---

## Regenerating the catalogue from the priced spreadsheet

`coins-data.js` was generated from the priced workbook
(`Him_export_priced.xlsx`), which holds the full collection with mintages,
melt values, market references, quantities for sale, and the keeping /
not-for-sale flags.

Regenerate when the spreadsheet changes in bulk — e.g. after a re-pricing
pass, adding a batch of new coins, or changing which coins are for sale:

1. Update the spreadsheet (or ask Muse to), keeping the same column layout.
2. Ask Muse to regenerate from the updated spreadsheet (there is no
   generator script in `scripts/` to run yourself). Muse rebuilds
   `coins-data.js` from the for-sale rows
   (quantity for sale greater than zero), preserving coin ids so existing
   photo filenames keep matching.
3. **Check the diff before approving.** Regeneration overwrites
   `coins-data.js`, so any hand edits made only in `coins-data.js` (a manual
   price tweak, a quantity reduced after a sale) would be lost unless they
   are also reflected in the spreadsheet. Muse should show you what changed;
   if a sold coin reappears, that's the sign its quantity wasn't updated in
   the spreadsheet.
4. Approve, publish, and spot-check a few coins on the live site.

For one-off changes (one sale, one price), editing `coins-data.js` directly
is simpler. Regeneration is for bulk changes.

---

## Rollback (undoing a change)

Every publish — yours, Muse's, or the daily silver job's — is a commit in
Git history, so any change can be undone without losing anything else.

**Easiest:** tell Muse what went wrong ("undo yesterday's price update",
"the goose dollar shouldn't be marked sold"). It will find the commit,
revert it, and show you the fix for approval.

**Manual, on github.com:**

1. Open the repository and click **Commits** (or the clock/history icon) to
   see the list of changes, newest first. Each entry says what changed and
   when; automatic silver updates say so in their message.
2. Click a commit to see exactly which lines changed. This alone often
   answers "what happened to that price?".
3. To undo a single bad commit, ask Muse to revert it, or use GitHub's
   **Revert** button where available (on the commit page / pull request).
   Reverting creates a *new* commit that undoes the old one — history stays
   intact and the undo itself can be undone.
4. To restore a single file (e.g. `coins-data.js`) to an earlier version:
   open the file, click **History**, open the version you want, and copy its
   contents back into the current file (or ask Muse to do it).

Avoid "force push" / rewriting history — it's unnecessary here and is the
one way to actually lose work. Reverts are always enough.

---

## Quick troubleshooting

| Symptom | Likely cause & fix |
|---|---|
| Photo not showing | Filename doesn't match `<coin-id>-1.jpg` exactly (check spelling, hyphens, lowercase, `.jpg`), Confirm the id from the coin's page URL. |
| Old price/photo still showing | Browser cache — hard refresh (Ctrl/Cmd + Shift + R). Also give GitHub Pages a minute or two after publishing. |
| Coin missing from grid | Its entry was removed from `coins-data.js`, or a search/filter on the page is hiding it — clear the filter. |
| Detail page blank / "not found" | The `id` in the URL doesn't match any entry in `coins-data.js` (typo, or the coin was deleted). |
| Prices didn't move today | Silver moved less than the 1% threshold, or the daily job's price source was down. Check the repo's **Actions** tab for the last run. |
| A hand-set price changed overnight | The coin is melt-based, so the daily job recalculated it. Ask Muse to switch it to a fixed market-reference price. |
| Something looks broken after an edit | A missing comma or bracket in `coins-data.js` is the usual culprit. Roll back the last commit (above), then redo the edit — or hand it to Muse. |

---

## Who does what

- **You:** decide what's for sale, take photos, answer cetinquiries@gmail.com inquiries, confirm sales (e-transfer / crypto / local pickup), approve
  Muse's changes.
- **Muse (via GitHub):** builds and edits pages and data, names and uploads
  photos, reprices, marks coins sold, rolls back mistakes — always with your
  approval before publishing.
- **GitHub Pages:** hosts the site and republishes automatically after every
  commit.
- **GitHub Action:** checks silver daily and updates melt-based prices when
  silver moves 1% or more.
