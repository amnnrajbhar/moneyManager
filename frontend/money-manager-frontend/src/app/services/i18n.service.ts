import { Injectable, signal, computed } from '@angular/core';
import { HI } from './i18n-hi';

export type Lang = 'en' | 'hi';
const KEY = 'mm.lang';

/**
 * Language + number/date formatting.
 * Text: English source string is the key; HI maps it to Hindi (falls back to English).
 * Numbers: Indian grouping; Hindi mode uses Devanagari digits (१२३).
 */
@Injectable({ providedIn: 'root' })
export class I18nService {
  readonly lang = signal<Lang>(this.load());
  readonly isHindi = computed(() => this.lang() === 'hi');

  /** Locale used by Intl for numbers and dates. */
  private get locale(): string {
    return this.lang() === 'hi' ? 'hi-IN-u-nu-deva' : 'en-IN';
  }

  constructor() {
    this.apply(this.lang());
  }

  set(lang: Lang): void {
    this.lang.set(lang);
    try { localStorage.setItem(KEY, lang); } catch { /* storage blocked: still works for this visit */ }
    this.apply(lang);
  }

  private load(): Lang {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved === 'hi' || saved === 'en') return saved;
    } catch { /* ignore */ }
    return 'en';
  }

  private apply(lang: Lang): void {
    document.documentElement.lang = lang === 'hi' ? 'hi' : 'en';
  }

  // ---------- Text ----------

  /** Translate an English string; {name} placeholders are filled from params. */
  t(text: string, params?: Record<string, string | number | null | undefined>): string {
    let out = this.lang() === 'hi' ? (HI[text] ?? text) : text;
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        out = out.split(`{${k}}`).join(v === null || v === undefined ? '' : String(v));
      }
    }
    return out;
  }

  /** Pick singular/plural English source, then translate. */
  plural(count: number, one: string, many: string, params: Record<string, string | number> = {}): string {
    return this.t(count === 1 ? one : many, { n: this.num(count, 0), ...params });
  }

  // ---------- Numbers ----------

  num(n: number, maxDecimals = 2): string {
    return new Intl.NumberFormat(this.locale, { maximumFractionDigits: maxDecimals }).format(Number(n) || 0);
  }

  /** Converts ASCII digits inside any string (e.g. "24/221", "8.5%") to the current script. */
  digits(text: string | number): string {
    const s = String(text);
    if (this.lang() !== 'hi') return s;
    return s.replace(/[0-9]/g, d => '०१२३४५६७८९'[Number(d)]);
  }

  /** Compact Indian amount: 45.5K, 12.3L, 1.2Cr (Hindi: हज़ार / लाख / करोड़). */
  short(n: number): string {
    const a = Math.abs(n);
    const hi = this.lang() === 'hi';
    const fmt = (v: number) => this.num(Math.round(v * 100) / 100, 2);
    if (a >= 1e7) return fmt(n / 1e7) + (hi ? ' करोड़' : 'Cr');
    if (a >= 1e5) return fmt(n / 1e5) + (hi ? ' लाख' : 'L');
    if (a >= 1e4) return fmt(n / 1e3) + (hi ? ' हज़ार' : 'K');
    return this.num(n, 2);
  }

  // ---------- Dates ----------

  /**
   * Formats a date. `utc` is for calendar dates stored at UTC midnight (transactions, EMIs).
   * Styles: 'dm' 8 Dec · 'dmy' 8 Dec 2026 · 'my' Dec 2026 · 'm' December · 'wdm' Tue, 8 Dec · 'full' Tuesday, 8 December
   */
  date(value: Date | string | number | null | undefined, style: 'dm' | 'dmy' | 'my' | 'm' | 'my-long' | 'wdm' | 'full' = 'dmy', utc = true): string {
    if (value === null || value === undefined || value === '') return '';
    const d = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    const opts: Intl.DateTimeFormatOptions = {
      dm: { day: 'numeric', month: 'short' },
      dmy: { day: 'numeric', month: 'short', year: 'numeric' },
      my: { month: 'short', year: 'numeric' },
      'my-long': { month: 'long', year: 'numeric' },
      m: { month: 'long' },
      wdm: { weekday: 'short', day: 'numeric', month: 'short' },
      full: { weekday: 'long', day: 'numeric', month: 'long' }
    }[style] as Intl.DateTimeFormatOptions;
    return d.toLocaleDateString(this.locale, utc ? { ...opts, timeZone: 'UTC' } : opts);
  }
}
