import { execFileSync } from 'child_process';
import { copyFile, mkdir, readdir, readFile, rm, writeFile } from 'fs/promises';
import path from 'path';
import { GALLERY_CANARY_PLAINTEXT } from '../../src/app/gallery-crypto.constants';
import { deriveGalleryKeys, encryptBytes, type GalleryKeys } from './gallery-crypto';

export const GALLERY_COMMIT_MESSAGE = 'chore: Update encrypted gallery';
export const RAW_PHOTOS_RELATIVE_DIR = 'photos-raw';
export const GALLERY_RELATIVE_DIR = 'public/assets/gallery';

// Shown to visitors who haven't unlocked the gallery yet, so it has to stay
// plain/unencrypted rather than going through encryptBytes like everything
// else here.
const LOCKED_PLACEHOLDER_FILENAME = 'locked-gallery.webp';

function git(repoRoot: string, args: string[]): string {
  return execFileSync('git', args, { cwd: repoRoot, encoding: 'utf-8' }).trim();
}

/**
 * Encrypts every photo in rawDir/<folder>/ into outputDir/<folder>/<file>.enc.
 * Returns the number of photos encrypted.
 */
export async function encryptGallery({
  keys,
  rawDir,
  outputDir,
}: {
  keys: GalleryKeys;
  rawDir: string;
  outputDir: string;
}): Promise<number> {
  // Wipe and recreate the output dir so renamed/removed raw photos don't
  // leave stale .enc files behind.
  await rm(outputDir, { recursive: true, force: true });
  await mkdir(outputDir, { recursive: true });

  const canary = await encryptBytes(keys, new TextEncoder().encode(GALLERY_CANARY_PLAINTEXT));
  await writeFile(path.join(outputDir, 'canary.enc'), canary);

  try {
    await copyFile(
      path.join(rawDir, LOCKED_PLACEHOLDER_FILENAME),
      path.join(outputDir, LOCKED_PLACEHOLDER_FILENAME)
    );
  } catch {
    console.warn(
      `Warning: ${LOCKED_PLACEHOLDER_FILENAME} not found in ${rawDir} - locked visitors will see a broken image.`
    );
  }

  const folders = await readdir(rawDir, { withFileTypes: true });
  let fileCount = 0;

  for (const folder of folders) {
    if (!folder.isDirectory()) continue;

    const folderPath = path.join(rawDir, folder.name);
    const outputFolderPath = path.join(outputDir, folder.name);
    await mkdir(outputFolderPath, { recursive: true });

    const files = await readdir(folderPath, { withFileTypes: true });
    for (const file of files) {
      if (!file.isFile()) continue;

      const plaintext = await readFile(path.join(folderPath, file.name));
      const encrypted = await encryptBytes(keys, plaintext);
      await writeFile(path.join(outputFolderPath, `${file.name}.enc`), encrypted);
      fileCount++;
    }
  }

  return fileCount;
}

/**
 * Commits whatever changed under galleryPath, and nothing else: any other
 * staged or unstaged work in the repo stays exactly as it was.
 * Returns true if a commit was created.
 */
export function commitGalleryIfChanged(repoRoot: string, galleryPath: string): boolean {
  const status = git(repoRoot, ['status', '--porcelain', '--', galleryPath]);
  if (!status) return false;

  git(repoRoot, ['add', '--all', '--', galleryPath]);
  try {
    // With a pathspec, git commit only records those paths (--only), so files
    // the user staged elsewhere aren't swept into this commit.
    git(repoRoot, ['commit', '-m', GALLERY_COMMIT_MESSAGE, '--', galleryPath]);
  } catch (error) {
    // Don't leave a half-done gallery update sitting in the index.
    git(repoRoot, ['reset', '--quiet', '--', galleryPath]);
    throw new Error(
      `Could not commit the encrypted gallery (it is unstaged again): ${(error as Error).message}`
    );
  }
  return true;
}

/**
 * Re-encrypts photos-raw/ into public/assets/gallery/ and commits the result
 * if it differs from what git already has. Returns true if a commit was made.
 */
export async function updateEncryptedGallery(
  repoRoot: string,
  passphrase: string
): Promise<boolean> {
  const keys = await deriveGalleryKeys(passphrase);
  const fileCount = await encryptGallery({
    keys,
    rawDir: path.join(repoRoot, RAW_PHOTOS_RELATIVE_DIR),
    outputDir: path.join(repoRoot, GALLERY_RELATIVE_DIR),
  });
  console.log(`Encrypted ${fileCount} photo(s) into ${GALLERY_RELATIVE_DIR}`);

  return commitGalleryIfChanged(repoRoot, GALLERY_RELATIVE_DIR);
}
