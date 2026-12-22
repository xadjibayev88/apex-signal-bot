import { describe, expect, it } from 'vitest';
import { pinProblem } from './pin';

describe('pinProblem', () => {
  it('oson yoki noto‘g‘ri PINni rad etadi', () => {
    for (const p of ['123', '482915', '1111', '1234', '4321', '1212', '1122', '2580', '1990', '123a']) expect(pinProblem(p), p).not.toBeNull();
  });
  it('oddiy PINni qabul qiladi', () => {
    for (const p of ['4829', '7391', '1857']) expect(pinProblem(p), p).toBeNull();
  });
});
