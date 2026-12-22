import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { before, describe, it } from 'node:test';
import { GALLERY_CRYPTO } from '../../src/app/gallery-crypto.constants';
import { deriveGalleryKeys, encryptBytes, type GalleryKeys } from './gallery-crypto';

const { subtle } = webcrypto;
const PASSPHRASE = 'test-passphrase';

// Mirrors GalleryCryptoService.deriveKey + decryptBuffer, so the test proves
// the browser can still read what the script writes.
async function decryptLikeBrowser(passphrase: string, encrypted: Uint8Array): Promise<string> {
  const baseKey = await subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  const key = await subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: GALLERY_CRYPTO.salt,
      iterations: GALLERY_CRYPTO.iterations,
      hash: GALLERY_CRYPTO.hash,
    },
    baseKey,
    { name: 'AES-GCM', length: GALLERY_CRYPTO.keyLength },
    false,
    ['decrypt']
  );
  const iv = encrypted.slice(0, GALLERY_CRYPTO.ivLength);
  const ciphertext = encrypted.slice(GALLERY_CRYPTO.ivLength);
  const plaintext = await subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
  return new TextDecoder().decode(plaintext);
}

describe('gallery-crypto', () => {
  let keys: GalleryKeys;

  before(async () => {
    keys = await deriveGalleryKeys(PASSPHRASE);
  });

  it('produces identical output for identical plaintext', async () => {
    const plaintext = new TextEncoder().encode('same photo');

    const first = await encryptBytes(keys, plaintext);
    const second = await encryptBytes(keys, plaintext);

    assert.deepEqual(first, second);
  });

  it('uses a different IV for different plaintext', async () => {
    const first = await encryptBytes(keys, new TextEncoder().encode('photo A'));
    const second = await encryptBytes(keys, new TextEncoder().encode('photo B'));

    assert.notDeepEqual(
      first.subarray(0, GALLERY_CRYPTO.ivLength),
      second.subarray(0, GALLERY_CRYPTO.ivLength)
    );
  });

  it('stays decryptable the way the browser decrypts', async () => {
    const encrypted = await encryptBytes(keys, new TextEncoder().encode('hello gallery'));

    assert.equal(await decryptLikeBrowser(PASSPHRASE, encrypted), 'hello gallery');
  });
});
