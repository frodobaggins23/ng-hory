# 🏔️ Moje Hory

This is a hobby project I created to track my passion - hiking to mountains accross the Czech republic. It is focused on presentation of my fitness data as well as on preserving memories through attached photogalleries.

In the same time, this is my first project in Angular, created heavily with assistance of various LLMs, most notably Claude Code.

## 💻 Local development

### 1. Define environment variables

Create `src/environments/environment.development.ts` and populate it with secrets.

This file is used by dev server using file replacements. DO NOT place any secrets to src/environments/environment.ts, as this is is placeholder file used in CI pipelines.

### 2. Start local development

To start a local development server, run:

```bash
npm run start
```

App is running on http://localhost:4200 by default

## 🚀 Building app

To build the app , first make sure that you have .env file in your root with all necessary secrets for the `prebuild` script. 

Then run
```bash
npm run build
```

## 🔒 Gallery photos & encryption

There is no backend. Every climb photo is encrypted client-side (AES-GCM,
key derived from a passphrase via PBKDF2) before it ever leaves your
machine, and decrypted in the visitor's browser only after they type the
correct passphrase into the unlock control. See
[`src/app/services/gallery-crypto.service.ts`](src/app/services/gallery-crypto.service.ts)
and [`scripts/encrypt-gallery.ts`](scripts/encrypt-gallery.ts).

- `photos-raw/<imgFolder>/<file>.webp` holds the raw, unencrypted originals.
  It's gitignored and lives only on your machine - there is no second copy,
  so back it up yourself.
- The encrypted `.enc` files in `public/assets/gallery/` **are committed to
  git**, so any machine (or Vercel itself) can build and deploy the site
  without access to the raw photos or the passphrase.
- The `pre-push` git hook (`scripts/pre-push-gallery.ts`) keeps them in sync:
  on every `git push` it re-encrypts `photos-raw/` with `GALLERY_PASSPHRASE`
  from your local, gitignored `.env`. If the result differs from what's
  committed, it creates a `chore: Update encrypted gallery` commit on the
  current branch and **aborts the push** - git can't add commits to a push
  that's already running. Just run the same `git push` again.
  - Encryption is deterministic (the IV is a keyed HMAC of the photo), so
    unchanged photos produce byte-identical files and the hook only commits
    real changes.
  - On a clone without `photos-raw/` the hook does nothing. If `photos-raw/`
    exists but `GALLERY_PASSPHRASE` is missing, the push is refused.
- `npm run encrypt-gallery` does the same encryption by hand, without
  committing.
- Rotating the passphrase means re-encrypting everything (the next push
  does it), since the key is derived directly from it.

## 🥾 Adding a new activity

`npm run add-activity` walks through adding a climb end to end: parsing the
Garmin `.tcx`, compressing and renaming photos into `photos-raw/`, writing
the `Climb` entry and its GeoJSON track, and opening a draft PR.
Prerequisites:

- ImageMagick binary at `~/Apps/magick/magick` (download and install if missing).
- A local `.env` (gitignored) with:
  - `GITHUB_TOKEN` - a fine-grained GitHub PAT scoped to this repo only, with contents + pull request write access.

To use it:

1. Run `npm run add-activity`.
2. When prompted, drop the activity's `.tcx` file and its `.jpg`/`.jpeg`
   photos into `.activity-tmp/<mountain-slug>/` (slugs are each mountain's
   `imgFolder`, e.g. `jested`, `lipska_hora` - the prompt lists all of them).
3. Press Enter. The wizard parses the track, compresses and sequentially
   renames the photos into `photos-raw/<mountain-slug>/`, asks for a
   one-line description, then writes and commits the data changes, pushes
   a branch, and opens a draft PR for you to review.
   The encrypted versions of the new photos are committed to the same
   branch before pushing, so it also needs `GALLERY_PASSPHRASE` in `.env`.
4. Merge the PR and deploy. The encrypted gallery is already in git, so a
   deploy from anywhere works (`npm run deploy` locally, or a Vercel
   deployment from the repo).


## 🅰️ Angular CLI

Use Angular CLI powerful code scaffolding tools.

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

To build the project run:

```bash
ng build
```

To execute unit tests with the [Karma](https://karma-runner.github.io) test runner, use the following command:

```bash
ng test
```

Tests for the Node scripts in `scripts/` (gallery encryption and the
pre-push hook logic) use Node's built-in test runner:

```bash
npm run test:scripts
```

