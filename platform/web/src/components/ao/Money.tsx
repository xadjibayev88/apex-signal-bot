// Katta pul raqami (Aurora): butun qismi g'altakdek aylanadi, tiyin qismi kichik va xira.
import { memo } from 'react';
import { RollNumber } from '../fx60/RollNumber';

export const Money = memo(function Money({ value, sign = false, className = '' }: { value: number; sign?: boolean; className?: string }) {
  const abs = Math.abs(value);
  const cents100 = Math.round(abs * 100);
  const whole = Math.floor(cents100 / 100);
  const cents = cents100 % 100;
  const pre = value < 0 ? '−$' : sign && value > 0 ? '+$' : '$';
  return (
    <span className={`ao-money ${className}`} role="img" aria-label={`${value < 0 ? '−' : ''}$${abs.toFixed(2)}`}>
      <span className="ao-money-int" aria-hidden="true"><RollNumber value={whole} decimals={0} prefix={pre} group="," /></span>
      <span className="ao-money-dec" aria-hidden="true">.{String(cents).padStart(2, '0')}</span>
    </span>
  );
});
