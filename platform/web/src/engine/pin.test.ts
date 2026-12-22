import { describe, expect, it } from 'vitest';
import { pinProblem } from './pin';

describe('pinProblem', () => {
  it('oson yoki noto‘g‘ri PINni rad etadi', () => {
    for (const p of ['1234', '111111', '123456', '654321', '121212', '123123', '12345a']) expect(pinProblem(p), p).not.toBeNull();
  });
  it('oddiy PINni qabul qiladi', () => {
    for (const p of ['482915', '739164', '112233']) expect(pinProblem(p), p).toBeNull();
  });
});
