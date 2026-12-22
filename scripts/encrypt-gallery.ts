import 'dotenv/config';
import path from 'path';
import { deriveGalleryKeys } from './lib/gallery-crypto';
import { encryptGallery, GALLERY_RELATIVE_DIR, RAW_PHOTOS_RELATIVE_DIR } from './lib/gallery-sync';

// Assumes invocation from the repo root, same as the rest of the npm scripts.
const REPO_ROOT = process.cwd();

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing required environment variable: ${name}. Set it in your local .env file.`
    );
  }
  return value;
}

// Only writes the files; committing them is left to you (or to the pre-push
// hook, see scripts/pre-push-gallery.ts).
async function main() {
  const keys = await deriveGalleryKeys(requireEnv('GALLERY_PASSPHRASE'));
  const fileCount = await encryptGallery({
    keys,
    rawDir: path.join(REPO_ROOT, RAW_PHOTOS_RELATIVE_DIR),
    outputDir: path.join(REPO_ROOT, GALLERY_RELATIVE_DIR),
  });

  console.log(`Encrypted ${fileCount} photo(s) into ${GALLERY_RELATIVE_DIR}`);
}

main().catch(error => {
  console.error(error.message);
  process.exit(1);
});
