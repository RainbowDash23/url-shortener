import { describe, expect, it } from 'vitest';
import { DEFAULT_SLUG_LENGTH, SLUG_ALPHABET, generateSlug } from '@/lib/slug';

describe('generateSlug', () => {
  it('generates a 6-character slug by default', () => {
    const slug = generateSlug();
    expect(slug).toHaveLength(DEFAULT_SLUG_LENGTH);
    expect(slug).toHaveLength(6);
  });

  it('supports custom lengths', () => {
    expect(generateSlug(10)).toHaveLength(10);
  });

  it('excludes ambiguous characters (0, o, O, 1, l, I) across 1000 samples', () => {
    const ambiguous = /[0oO1lI]/;
    const allowed = new Set(SLUG_ALPHABET.split(''));

    for (let i = 0; i < 1000; i += 1) {
      const slug = generateSlug();
      expect(ambiguous.test(slug)).toBe(false);
      for (const ch of slug) {
        expect(allowed.has(ch)).toBe(true);
      }
    }
  });

  it('produces high-entropy distinct slugs', () => {
    const samples = new Set(Array.from({ length: 500 }, () => generateSlug()));
    expect(samples.size).toBeGreaterThan(495);
  });

  it('throws when length is not a positive integer', () => {
    expect(() => generateSlug(0)).toThrow();
    expect(() => generateSlug(-3)).toThrow();
  });
});
