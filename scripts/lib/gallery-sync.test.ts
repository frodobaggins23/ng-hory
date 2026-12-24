import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, before, beforeEach, describe, it } from 'node:test';
import { deriveGalleryKeys, type GalleryKeys } from './gallery-crypto';
import { commitGalleryIfChanged, encryptGallery, GALLERY_COMMIT_MESSAGE } from './gallery-sync';

async function listFilesRecursive(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  return entries
    .filter(entry => entry.isFile())
    .map(entry => path.relative(dir, path.join(entry.parentPath, entry.name)))
    .sort();
}

describe('encryptGallery', () => {
  let keys: GalleryKeys;
  let workDir: string;
  let rawDir: string;
  let outputDir: string;

  before(async () => {
    keys = await deriveGalleryKeys('test-passphrase');
  });

  beforeEach(async () => {
    workDir = await mkdtemp(path.join(tmpdir(), 'gallery-encrypt-'));
    rawDir = path.join(workDir, 'photos-raw');
    outputDir = path.join(workDir, 'gallery');
    await mkdir(path.join(rawDir, 'jested'), { recursive: true });
    await writeFile(path.join(rawDir, 'jested', '01.webp'), 'photo one');
    await writeFile(path.join(rawDir, 'locked-gallery.webp'), 'placeholder');
  });

  afterEach(async () => {
    await rm(workDir, { recursive: true, force: true });
  });

  it('writes an encrypted file per photo, the canary and the plain placeholder', async () => {
    await encryptGallery({ keys, rawDir, outputDir });

    assert.deepEqual(await listFilesRecursive(outputDir), [
      'canary.enc',
      path.join('jested', '01.webp.enc'),
      'locked-gallery.webp',
    ]);
    assert.equal(
      await readFile(path.join(outputDir, 'locked-gallery.webp'), 'utf-8'),
      'placeholder'
    );
  });

  it('removes encrypted files whose raw photo is gone', async () => {
    await encryptGallery({ keys, rawDir, outputDir });
    await rm(path.join(rawDir, 'jested', '01.webp'));

    await encryptGallery({ keys, rawDir, outputDir });

    assert.ok(!(await listFilesRecursive(outputDir)).includes(path.join('jested', '01.webp.enc')));
  });

  it('writes byte-identical output when re-run on unchanged photos', async () => {
    await encryptGallery({ keys, rawDir, outputDir });
    const first = await readFile(path.join(outputDir, 'jested', '01.webp.enc'));

    await encryptGallery({ keys, rawDir, outputDir });
    const second = await readFile(path.join(outputDir, 'jested', '01.webp.enc'));

    assert.deepEqual(first, second);
  });
});

describe('commitGalleryIfChanged', () => {
  const GALLERY = 'public/assets/gallery';
  let repoDir: string;

  function git(...args: string[]): string {
    return execFileSync('git', args, { cwd: repoDir, encoding: 'utf-8' }).trim();
  }

  beforeEach(async () => {
    repoDir = await mkdtemp(path.join(tmpdir(), 'gallery-git-'));
    git('init', '--quiet');
    git('config', 'user.name', 'Test');
    git('config', 'user.email', 'test@example.com');
    git('config', 'commit.gpgsign', 'false');
    await mkdir(path.join(repoDir, GALLERY), { recursive: true });
    await writeFile(path.join(repoDir, GALLERY, 'a.enc'), 'a');
    await writeFile(path.join(repoDir, 'README.md'), 'readme');
    git('add', '.');
    git('commit', '--quiet', '-m', 'initial');
  });

  afterEach(async () => {
    await rm(repoDir, { recursive: true, force: true });
  });

  it('does nothing when the gallery is unchanged', () => {
    const committed = commitGalleryIfChanged(repoDir, GALLERY);

    assert.equal(committed, false);
    assert.equal(git('rev-list', '--count', 'HEAD'), '1');
  });

  it('commits added, modified and deleted gallery files', async () => {
    await writeFile(path.join(repoDir, GALLERY, 'b.enc'), 'b');
    await rm(path.join(repoDir, GALLERY, 'a.enc'));

    const committed = commitGalleryIfChanged(repoDir, GALLERY);

    assert.equal(committed, true);
    assert.equal(git('log', '-1', '--format=%s'), GALLERY_COMMIT_MESSAGE);
    assert.equal(git('ls-files', GALLERY), `${GALLERY}/b.enc`);
    assert.equal(git('status', '--porcelain'), '');
  });

  it('leaves unrelated staged and unstaged changes out of the commit', async () => {
    await writeFile(path.join(repoDir, GALLERY, 'a.enc'), 'a changed');
    await writeFile(path.join(repoDir, 'README.md'), 'readme changed');
    await writeFile(path.join(repoDir, 'staged.txt'), 'staged');
    git('add', 'staged.txt');

    commitGalleryIfChanged(repoDir, GALLERY);

    assert.equal(git('show', '--name-only', '--format=', 'HEAD'), `${GALLERY}/a.enc`);
    assert.equal(git('status', '--porcelain'), 'M README.md\nA  staged.txt');
  });

  it('unstages the gallery again when the commit itself fails', async () => {
    const hookPath = path.join(repoDir, '.git', 'hooks', 'pre-commit');
    await writeFile(hookPath, '#!/bin/sh\nexit 1\n', { mode: 0o755 });
    await writeFile(path.join(repoDir, GALLERY, 'b.enc'), 'b');

    assert.throws(() => commitGalleryIfChanged(repoDir, GALLERY), /Could not commit/);

    assert.equal(git('diff', '--cached', '--name-only'), '');
    assert.equal(git('status', '--porcelain'), `?? ${GALLERY}/b.enc`);
  });
});
