// Savdo rejimi belgisi: real savdo o'chiq bo'lsa bosh sahifada doim turadi, foydalanuvchi virtual va haqiqiy pulni adashtirmasin.
import { useAccount } from '../state/account';
import { Ic } from '../components/Icons';

export function ModeStrip() {
  const { me, known } = useAccount();
  if (!known || me.mode !== 'virtual') return null;
  return (
    <p className="nx-mode" role="note">
      <Ic name="shield" size={17} />
      <span><b>Virtual rejim</b> <small>Real savdo o'chiq, birjaga buyurtma yuborilmaydi.</small></span>
    </p>
  );
}
