import { randomBytes } from 'node:crypto';

/**
 * Unambiguous lowercase alphanumeric alphabet (31 characters).
 * Excludes visually confusable glyphs: 0, o, O, 1, l, I.
 */
export const SLUG_ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';
export const DEFAULT_SLUG_LENGTH = 6;

const ALPHABET_LEN = SLUG_ALPHABET.length; // 31
// Largest multiple of 31 strictly below 256 to eliminate modulo bias (31 * 8 = 248).
const MAX_UNBIASED_BYTE = Math.floor(256 / ALPHABET_LEN) * ALPHABET_LEN;

export function generateSlug(length: number = DEFAULT_SLUG_LENGTH): string {
  if (!Number.isInteger(length) || length < 1) {
    throw new RangeError('Slug length must be a positive integer.');
  }

  let result = '';
  while (result.length < length) {
    const buffer = randomBytes(length * 2);
    for (let i = 0; i < buffer.length && result.length < length; i += 1) {
      const byte = buffer[i];
      if (byte < MAX_UNBIASED_BYTE) {
        result += SLUG_ALPHABET[byte % ALPHABET_LEN];
      }
    }
  }

  return result;
}
