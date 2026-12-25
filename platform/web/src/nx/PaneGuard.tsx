// Bo'lim ochilmasa ilova oq ekran bo'lib qolmaydi: eski fayl bo'lsa o'zi yangilanadi, boshqa xatoda qayta urinish tugmasi chiqadi.
import { Component, type ReactNode } from 'react';
import { reloadIfStale } from '../engine/chunk';
import { Empty } from './Empty';

export class PaneGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { if (!reloadIfStale(e)) console.warn('[sahifa] ochilmadi:', e); }
  render() {
    if (!this.state.failed) return this.props.children;
    return <Empty art="orbit" title="Bu sahifa ochilmadi" note="Internetni tekshirib, qayta urinib ko'ring." action="Qayta urinish" onAction={() => location.reload()} />;
  }
}
