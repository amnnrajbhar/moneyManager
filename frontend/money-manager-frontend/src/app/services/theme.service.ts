import { Injectable, signal } from '@angular/core';

export type ThemeMode = 'auto' | 'light' | 'dark';
const KEY = 'mm.theme';

/**
 * Light / dark / follow-system. Sets <html data-theme="light|dark">; the
 * stylesheet does the rest. index.html applies the saved choice before
 * Angular starts, so there is no white flash.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly mode = signal<ThemeMode>(this.load());
  readonly resolved = signal<'light' | 'dark'>('light');

  private media = typeof matchMedia !== 'undefined' ? matchMedia('(prefers-color-scheme: dark)') : null;

  constructor() {
    this.media?.addEventListener?.('change', () => this.apply());
    this.apply();
  }

  set(mode: ThemeMode): void {
    this.mode.set(mode);
    try { localStorage.setItem(KEY, mode); } catch { /* ignore */ }
    this.apply();
  }

  private load(): ThemeMode {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved === 'light' || saved === 'dark' || saved === 'auto') return saved;
    } catch { /* ignore */ }
    return 'auto';
  }

  private apply(): void {
    const dark = this.mode() === 'dark' || (this.mode() === 'auto' && !!this.media?.matches);
    const value = dark ? 'dark' : 'light';
    this.resolved.set(value);
    document.documentElement.setAttribute('data-theme', value);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0b0d14' : '#eef1f8');
  }
}
