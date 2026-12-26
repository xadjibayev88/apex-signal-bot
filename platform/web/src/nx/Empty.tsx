// Bo'sh holat: shisha buyum, sarlavha, qisqa izoh va (bo'lsa) keyingi qadam tugmasi. Hamma sahifada bir xil.
import type { ReactNode } from 'react';
import { Ic } from '../components/Icons';
import { Art3D, type ArtKind } from './Art3D';

export function Empty({ art, title, note, action, onAction, children }: { art: ArtKind; title: string; note?: string; action?: string; onAction?: () => void; children?: ReactNode }) {
  return (
    <div className="nx-void">
      <span className="nx-void-art" aria-hidden="true"><Art3D kind={art} size={116} /></span>
      <b>{title}</b>
      {note && <p>{note}</p>}
      {children}
      {action && <button type="button" className="nx-soft" onClick={onAction}><span>{action}</span><Ic name="arrow" size={17} /></button>}
    </div>
  );
}
