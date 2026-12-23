import { describe, expect, it } from 'vitest';
import { pickKeys } from './clipboard';

const K = 'aB3'.repeat(21) + 'x', S = 'Zz9'.repeat(21) + 'q';

describe('pickKeys', () => {
  it('drops the spaces and invisible characters that come with a copy', () => {
    expect(pickKeys(` ${K.slice(0, 30)}\n${K.slice(30)}\u200B `)).toEqual([K]);
  });
  it('takes the key out of a labelled copy', () => {
    expect(pickKeys(`API Key: ${K}`)).toEqual([K]);
  });
  it('fills both fields when both keys were copied together', () => {
    expect(pickKeys(`API Key\n${K}\nSecret Key\n${S}`)).toEqual([K, S]);
  });
  it('leaves an incomplete copy as it is, so the length can be shown', () => {
    expect(pickKeys('abc 123')).toEqual(['abc123']);
    expect(pickKeys('')).toEqual(['']);
  });
});
