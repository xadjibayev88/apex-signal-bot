import { describe, expect, it } from 'vitest';
import { readNext } from './next';

const O = 'https://apex.example';
const q = (v: string) => readNext(`?next=${encodeURIComponent(v)}`, O);

describe('readNext', () => {
  it('returns the page that was asked for while locked', () => {
    expect(q('/admin/dashboard?only=apex')).toBe('/admin/dashboard?only=apex');
  });
  it('never leaves this site', () => {
    for (const v of ['https://evil.example/', '//evil.example/x', '/\\evil.example', 'javascript:alert(1)', '/\t/evil.example']) expect(q(v)).toBeNull();
  });
  it('ignores the app itself, sign-out and API addresses', () => {
    for (const v of ['/', '/?a=1', '/logout', '/api/keys']) expect(q(v)).toBeNull();
    expect(readNext('', O)).toBeNull();
  });
});
