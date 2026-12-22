import 'dotenv/config';
import { existsSync } from 'fs';
import path from 'path';
import {
  GALLERY_COMMIT_MESSAGE,
  RAW_PHOTOS_RELATIVE_DIR,
  updateEncryptedGallery,
} from './lib/gallery-sync';

// Run by .husky/pre-push from the repo root.
const REPO_ROOT = process.cwd();

async function main() {
  // Only the one machine holding the raw photos can (re)build the gallery;
  // a clone anywhere else just pushes whatever is already committed.
  if (!existsSync(path.join(REPO_ROOT, RAW_PHOTOS_RELATIVE_DIR))) {
    console.log(`No ${RAW_PHOTOS_RELATIVE_DIR}/ here - skipping encrypted gallery update.`);
    return;
  }

  const passphrase = process.env['GALLERY_PASSPHRASE'];
  if (!passphrase) {
    throw new Error(
      `${RAW_PHOTOS_RELATIVE_DIR}/ exists but GALLERY_PASSPHRASE is not set in .env - refusing to push a possibly stale encrypted gallery.`
    );
  }

  const committed = await updateEncryptedGallery(REPO_ROOT, passphrase);
  if (!committed) return;

  // git has already chosen what to send by the time pre-push runs, so the
  // new commit can't join this push. Stop it and let the next push carry it.
  console.error(
    `\nCreated commit "${GALLERY_COMMIT_MESSAGE}" on the current branch.\n` +
      'Push aborted so it can be included - run the same git push again.\n'
  );
  process.exit(1);
}

main().catch(error => {
  console.error(error.message);
  process.exit(1);
});
