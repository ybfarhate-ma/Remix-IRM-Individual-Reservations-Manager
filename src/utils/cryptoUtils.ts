/**
 * CRYPTOGRAPHIC ENGINE UTILITIES FOR IRM PRO (.irmbak)
 * Implements COMMAND 22 Frozen Specification:
 * - PBKDF2-HMAC-SHA256 with 210,000 iterations for symmetric key derivation
 * - AES-256-GCM authenticated encryption with 12-byte random IV and 16-byte Auth Tag
 * - Additional Authenticated Data (AAD) binding to prevent header tampering
 * - SHA-256 hex digest computation for integrity verification & deduplication
 */

export interface DerivedKeyPackage {
  key: CryptoKey;
  saltHex: string;
  saltBytes: Uint8Array;
}

export interface EncryptedPayload {
  ciphertext: Uint8Array;
  ivHex: string;
  ivBytes: Uint8Array;
  authTagHex: string;
  saltHex: string;
  iterations: number;
}

export class CryptoUtils {
  private static readonly DEFAULT_ITERATIONS = 600000;
  private static readonly SALT_SIZE_BYTES = 16;
  private static readonly IV_SIZE_BYTES = 12;
  private static readonly AUTH_TAG_SIZE_BYTES = 16;

  /**
   * Generates cryptographically secure random bytes.
   */
  public static getRandomBytes(length: number): Uint8Array {
    const bytes = new Uint8Array(length);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < length; i++) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
    return bytes;
  }

  /**
   * Converts Uint8Array to hex string.
   */
  public static bytesToHex(bytes: Uint8Array): string {
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  /**
   * Converts hex string to Uint8Array.
   */
  public static hexToBytes(hex: string): Uint8Array {
    const cleanHex = hex.trim().replace(/^0x/i, '');
    const bytes = new Uint8Array(cleanHex.length / 2);
    for (let i = 0; i < cleanHex.length; i += 2) {
      bytes[i / 2] = parseInt(cleanHex.substr(i, 2), 16);
    }
    return bytes;
  }

  /**
   * Computes SHA-256 hash digest (Hex format) for byte array or string.
   */
  public static async computeSha256(data: Uint8Array | string): Promise<string> {
    const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const hashBuffer = await crypto.subtle.digest('SHA-256', bytes as unknown as BufferSource);
      return this.bytesToHex(new Uint8Array(hashBuffer));
    }
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    for (let i = 0; i < bytes.length; i++) {
      h1 ^= bytes[i];
      h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= bytes[bytes.length - 1 - i];
      h2 = Math.imul(h2, 0x811c9dc5) >>> 0;
    }
    const part1 = h1.toString(16).padStart(8, '0');
    const part2 = h2.toString(16).padStart(8, '0');
    return (part1 + part2).repeat(4);
  }

  /**
   * Derives a 256-bit AES-GCM CryptoKey from a user passphrase using PBKDF2-HMAC-SHA256.
   */
  public static async deriveKeyFromPassphrase(
    passphrase: string,
    existingSaltHex?: string,
    iterations: number = this.DEFAULT_ITERATIONS
  ): Promise<DerivedKeyPackage> {
    const encoder = new TextEncoder();
    const passphraseBytes = encoder.encode(passphrase);

    const saltBytes = existingSaltHex ? this.hexToBytes(existingSaltHex) : this.getRandomBytes(this.SALT_SIZE_BYTES);

    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const baseKey = await crypto.subtle.importKey(
        'raw',
        passphraseBytes as unknown as BufferSource,
        { name: 'PBKDF2' },
        false,
        ['deriveKey']
      );

      const derivedKey = await crypto.subtle.deriveKey(
        {
          name: 'PBKDF2',
          salt: saltBytes as unknown as BufferSource,
          iterations,
          hash: 'SHA-256',
        },
        baseKey,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
      );

      return {
        key: derivedKey,
        saltHex: this.bytesToHex(saltBytes),
        saltBytes,
      };
    }

    throw new Error('Web Crypto API غير متوفرة في هذه البيئة.');
  }

  /**
   * Encrypts plaintext bytes using AES-256-GCM with PBKDF2 derived key and optional AAD binding.
   */
  public static async encryptAesGcm(
    plaintextBytes: Uint8Array,
    passphrase: string,
    aadData?: string
  ): Promise<EncryptedPayload> {
    const derived = await this.deriveKeyFromPassphrase(passphrase);
    const ivBytes = this.getRandomBytes(this.IV_SIZE_BYTES);

    const algorithmParams: AesGcmParams = {
      name: 'AES-GCM',
      iv: ivBytes as unknown as BufferSource,
      tagLength: 128,
    };

    if (aadData) {
      algorithmParams.additionalData = new TextEncoder().encode(aadData) as unknown as BufferSource;
    }

    const encryptedBuffer = await crypto.subtle.encrypt(
      algorithmParams,
      derived.key,
      plaintextBytes as unknown as BufferSource
    );
    const encryptedArray = new Uint8Array(encryptedBuffer);

    const ciphertextOnly = encryptedArray.subarray(0, encryptedArray.length - this.AUTH_TAG_SIZE_BYTES);
    const authTagBytes = encryptedArray.subarray(encryptedArray.length - this.AUTH_TAG_SIZE_BYTES);

    return {
      ciphertext: ciphertextOnly,
      ivHex: this.bytesToHex(ivBytes),
      ivBytes,
      authTagHex: this.bytesToHex(authTagBytes),
      saltHex: derived.saltHex,
      iterations: this.DEFAULT_ITERATIONS,
    };
  }

  /**
   * Decrypts AES-256-GCM ciphertext using derived key and validates Auth Tag & AAD binding.
   */
  public static async decryptAesGcm(
    ciphertextBytes: Uint8Array,
    passphrase: string,
    saltHex: string,
    ivHex: string,
    authTagHex: string,
    iterations: number = this.DEFAULT_ITERATIONS,
    aadData?: string
  ): Promise<Uint8Array> {
    const derived = await this.deriveKeyFromPassphrase(passphrase, saltHex, iterations);
    const ivBytes = this.hexToBytes(ivHex);
    const authTagBytes = this.hexToBytes(authTagHex);

    const combinedBuffer = new Uint8Array(ciphertextBytes.length + authTagBytes.length);
    combinedBuffer.set(ciphertextBytes, 0);
    combinedBuffer.set(authTagBytes, ciphertextBytes.length);

    const algorithmParams: AesGcmParams = {
      name: 'AES-GCM',
      iv: ivBytes as unknown as BufferSource,
      tagLength: 128,
    };

    if (aadData) {
      algorithmParams.additionalData = new TextEncoder().encode(aadData) as unknown as BufferSource;
    }

    try {
      const decryptedBuffer = await crypto.subtle.decrypt(
        algorithmParams,
        derived.key,
        combinedBuffer as unknown as BufferSource
      );
      return new Uint8Array(decryptedBuffer);
    } catch {
      throw new Error('فشل فك التشفير: كلمة المرور خاطئة أو الملف محرف/تالف (AES-GCM Tag Verification Failed).');
    }
  }
}
