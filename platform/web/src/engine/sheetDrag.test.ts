import { describe, expect, it } from 'vitest';
import { outMs } from './sheetDrag';

describe('oynani tortib yopish', () => {
  it('tez tortilsa tez, sekin tortilsa ham cho\'zilib ketmaydi', () => {
    expect(outMs(600, 4)).toBe(150);
    expect(outMs(600, 0)).toBe(280);
    expect(outMs(300, 1.2)).toBe(200);
  });
});
