// Katta pul raqami: shishadan, butun qismi yirik, tiyini kichik.
import { memo } from 'react';
import { GlassNum } from '../../ui/GlassNum';

export const Money = memo(function Money({ value, sign = false, quick = false, className = '' }: { value: number; sign?: boolean; quick?: boolean; className?: string }) {
  const cents100 = Math.round(Math.abs(value) * 100);
  const pre = value < 0 ? '−$' : sign && value > 0 ? '+$' : '$';
  return <GlassNum text={pre + Math.floor(cents100 / 100).toLocaleString('en-US')} small={`.${String(cents100 % 100).padStart(2, '0')}`} quick={quick} className={`ao-money ${className}`} />;
});
