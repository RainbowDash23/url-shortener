import { describe, expect, it } from 'vitest';
import { ValidationError } from '@/lib/errors';
import { parsePositiveIntId, validateCreateLinkInput } from '@/lib/validation';

describe('validateCreateLinkInput', () => {
  it('accepts valid https and http URLs including query params, hashes, and localhost', () => {
    expect(
      validateCreateLinkInput({
        targetUrl: '  https://example.com/docs/api?page=2#section-1  ',
      }),
    ).toEqual({
      targetUrl: 'https://example.com/docs/api?page=2#section-1',
      customSlug: undefined,
    });

    expect(
      validateCreateLinkInput({
        targetUrl: 'http://localhost:8080/dashboard',
        customSlug: '   ',
      }),
    ).toEqual({
      targetUrl: 'http://localhost:8080/dashboard',
      customSlug: undefined,
    });
  });

  it('rejects dangerous or unsupported protocols', () => {
    for (const url of [
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'ftp://files.example.com/archive.zip',
      'file:///etc/passwd',
    ]) {
      expect(() => validateCreateLinkInput({ targetUrl: url })).toThrow(ValidationError);
    }
  });

  it('rejects empty, malformed, or bare-word URLs', () => {
    for (const url of ['', '   ', 'not-a-url', 'https://', 'https://intranet']) {
      expect(() => validateCreateLinkInput({ targetUrl: url })).toThrow(ValidationError);
    }
  });

  it('accepts valid custom slugs with letters, digits, and internal hyphens', () => {
    expect(
      validateCreateLinkInput({
        targetUrl: 'https://example.com',
        customSlug: '  mi-proyecto-2026  ',
      }),
    ).toEqual({
      targetUrl: 'https://example.com',
      customSlug: 'mi-proyecto-2026',
    });
  });

  it('rejects invalid custom slugs (too short, spaces, slashes, edge hyphens)', () => {
    for (const slug of ['a', '-leading', 'trailing-', 'double--dash', 'has space', 'a/b', 'x'.repeat(41)]) {
      expect(() =>
        validateCreateLinkInput({
          targetUrl: 'https://example.com',
          customSlug: slug,
        }),
      ).toThrow(ValidationError);
    }
  });

  it('rejects reserved route slugs case-insensitively', () => {
    for (const slug of ['api', 'API', '_next', 'events', 'health']) {
      expect(() =>
        validateCreateLinkInput({
          targetUrl: 'https://example.com',
          customSlug: slug,
        }),
      ).toThrow(ValidationError);
    }
  });
});

describe('parsePositiveIntId', () => {
  it('parses valid positive integer strings', () => {
    expect(parsePositiveIntId('42')).toBe(42);
  });

  it('rejects zero, negative, non-numeric, and float strings', () => {
    for (const raw of ['0', '-5', 'abc', '1.5', '12abc', '']) {
      expect(() => parsePositiveIntId(raw)).toThrow(ValidationError);
    }
  });
});
