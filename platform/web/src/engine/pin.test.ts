import { describe, expect, it } from 'vitest';
import { pinProblem } from './pin';

describe('pinProblem', () => {
  it('4 raqam bo‘lmasa rad etadi', () => {
    for (const p of ['', '123', '482915', '123a']) expect(pinProblem(p), p).not.toBeNull();
  });
  it('oson kodni ham qabul qiladi', () => {
    for (const p of ['1111', '1234', '1990', '4829']) expect(pinProblem(p), p).toBeNull();
  });
});
