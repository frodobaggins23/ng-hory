import { webcrypto } from 'crypto';
import { GALLERY_CRYPTO } from '../../src/app/gallery-crypto.constants';

const { subtle } = webcrypto;
// Node's webcrypto types differ slightly from the DOM ones the global name
// resolves to, so pin the Node variant.
type CryptoKey = webcrypto.CryptoKey;

// Domain-separates the IV key from the AES key, so the same key bytes are
// never used for both HMAC and AES-GCM.
const IV_KEY_LABEL = 'ng-hory-gallery-iv-key';

export interface GalleryKeys {
  aesKey: CryptoKey;
  ivKey: CryptoKey;
}

async function deriveAesKey(passphrase: string): Promise<CryptoKey> {
  const baseKey = await subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: GALLERY_CRYPTO.salt,
      iterations: GALLERY_CRYPTO.iterations,
      hash: GALLERY_CRYPTO.hash,
    },
    baseKey,
    { name: 'AES-GCM', length: GALLERY_CRYPTO.keyLength },
    true,
    ['encrypt']
  );
}

async function deriveIvKey(aesKey: CryptoKey): Promise<CryptoKey> {
  const aesKeyBytes = await subtle.exportKey('raw', aesKey);
  const labelKey = await subtle.importKey(
    'raw',
    aesKeyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const ivKeyBytes = await subtle.sign('HMAC', labelKey, new TextEncoder().encode(IV_KEY_LABEL));

  return subtle.importKey('raw', ivKeyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
}

export async function deriveGalleryKeys(passphrase: string): Promise<GalleryKeys> {
  const aesKey = await deriveAesKey(passphrase);
  const ivKey = await deriveIvKey(aesKey);
  return { aesKey, ivKey };
}

/**
 * Encrypts deterministically: the IV is a keyed HMAC of the plaintext, so the
 * same file always encrypts to the same bytes and git only sees real changes.
 * Two different plaintexts can't share an IV short of an HMAC collision, which
 * keeps AES-GCM safe; the only leak is that identical files look identical.
 */
export async function encryptBytes(
  keys: GalleryKeys,
  plaintext: Uint8Array<ArrayBuffer>
): Promise<Buffer> {
  const mac = await subtle.sign('HMAC', keys.ivKey, plaintext);
  const iv = new Uint8Array(mac).slice(0, GALLERY_CRYPTO.ivLength);
  const ciphertext = await subtle.encrypt({ name: 'AES-GCM', iv }, keys.aesKey, plaintext);
  return Buffer.concat([Buffer.from(iv), Buffer.from(ciphertext)]);
}
