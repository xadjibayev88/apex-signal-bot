// Maskot va sahnalarda xato chiqsa ham ilova yiqilmasin (eski Telegram brauzerlari uchun himoya).
import { Component, type ReactNode } from 'react';

export class SafeMount extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { try { console.warn('[maskot] o‘chirildi:', e); } catch { /* yo'q */ } }
  render() { return this.state.failed ? null : this.props.children; }
}
