import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { I18nService } from '../services/i18n.service';
import { I18N_PIPES } from '../services/i18n.pipes';
import { ThemeService } from '../services/theme.service';

/**
 * Shared layout for Login / Register / Reset password:
 * glass form card + (on wide screens) a showcase of floating, animated cards.
 */
@Component({
  selector: 'app-auth-shell',
  standalone: true,
  imports: [CommonModule, RouterLink, ...I18N_PIPES],
  template: `
    <div class="min-h-[100dvh] grid lg:grid-cols-2 relative">
      <!-- Language + theme -->
      <div class="absolute top-4 right-4 z-10 flex gap-2 animate-fade-up">
        <button type="button" (click)="i18n.set(i18n.isHindi() ? 'en' : 'hi')"
                class="h-10 px-3.5 rounded-full bg-white/70 backdrop-blur border border-white/80 text-sm font-semibold text-slate-700 shadow-sm active:scale-95 transition"
                [attr.aria-label]="'Change language' | t">
          <i class="fas fa-language mr-1"></i>{{ i18n.isHindi() ? 'English' : 'हिंदी' }}
        </button>
        <button type="button" (click)="toggleTheme()"
                class="h-10 w-10 grid place-items-center rounded-full bg-white/70 backdrop-blur border border-white/80 text-slate-700 shadow-sm active:scale-95 transition"
                [attr.aria-label]="'Switch light or dark mode' | t">
          <i class="fas" [ngClass]="theme.resolved() === 'dark' ? 'fa-sun' : 'fa-moon'"></i>
        </button>
      </div>
      <!-- Showcase (desktop) -->
      <aside class="hidden lg:flex relative overflow-hidden items-center justify-center p-12">
        <div class="absolute inset-6 rounded-[40px] bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 shadow-2xl shadow-indigo-500/30"></div>
        <div class="absolute inset-6 rounded-[40px] bg-[radial-gradient(circle_at_20%_10%,rgba(255,255,255,.28),transparent_45%)]"></div>

        <div class="relative w-full max-w-md text-white">
          <h2 class="text-4xl font-bold leading-tight mb-3 animate-fade-up">{{ 'Your money,' | t }}<br>{{ 'beautifully clear.' | t }}</h2>
          <p class="text-white/80 mb-10 animate-fade-up" style="animation-delay: 80ms">{{ 'Expenses, loans, EMIs and investments — in one calm place.' | t }}</p>

          <div class="relative h-80">
            <!-- balance card -->
            <div class="absolute left-0 top-0 w-72 rounded-3xl p-5 bg-white/15 backdrop-blur-xl border border-white/25 shadow-2xl animate-float">
              <p class="text-xs text-white/80">{{ 'Cash balance' | t }}</p>
              <p class="text-3xl font-bold tabular-nums">₹{{ 56132 | num }}</p>
              <div class="mt-4 flex gap-2 text-[11px]">
                <span class="rounded-full bg-white/20 px-2.5 py-1">{{ 'Invested' | t }} ₹{{ i18n.short(44600) }}</span>
                <span class="rounded-full bg-white/20 px-2.5 py-1">{{ 'Owed to you' | t }} ₹{{ i18n.short(3800) }}</span>
              </div>
            </div>
            <!-- expense chip -->
            <div class="absolute right-0 top-24 w-60 rounded-2xl p-3 bg-white text-slate-900 shadow-2xl flex items-center gap-3 animate-float" style="animation-delay: -2s">
              <span class="h-10 w-10 grid place-items-center rounded-xl bg-orange-100 text-xl">🍔</span>
              <span class="flex-1"><span class="block text-sm font-semibold">{{ 'Swiggy dinner' | t }}</span><span class="block text-xs text-slate-500">{{ 'Food' | t }} · {{ 'Today' | t }}</span></span>
              <span class="text-sm font-bold">−₹{{ 249 | num }}</span>
            </div>
            <!-- loan progress -->
            <div class="absolute left-10 bottom-0 w-64 rounded-2xl p-4 bg-slate-900/70 backdrop-blur-xl border border-white/10 shadow-2xl animate-float" style="animation-delay: -4s">
              <p class="text-xs text-white/70 mb-1">🏠 {{ 'Home loan · {p}% repaid' | t:{ p: i18n.num(38) } }}</p>
              <div class="h-2 rounded-full bg-white/15 overflow-hidden"><span class="block h-full w-[38%] rounded-full bg-gradient-to-r from-emerald-300 to-teal-200"></span></div>
              <p class="text-xs text-emerald-300 mt-2 font-semibold">{{ 'Prepay ₹{a} → save ₹{b} interest' | t:{ a: i18n.short(100000), b: i18n.short(320000) } }}</p>
            </div>
          </div>
        </div>
      </aside>

      <!-- Form side -->
      <main class="flex flex-col items-center justify-center px-5 py-10">
        <a routerLink="/" class="flex items-center gap-2.5 mb-8 animate-fade-up" [attr.aria-label]="'Money Manager' | t">
          <span class="h-11 w-11 grid place-items-center rounded-2xl bg-gradient-to-br from-blue-500 to-violet-600 text-white shadow-lg shadow-indigo-500/30">
            <i class="fas fa-indian-rupee-sign"></i>
          </span>
          <span class="text-lg font-bold tracking-tight text-slate-900">{{ 'Money Manager' | t }}</span>
        </a>

        <section class="w-full max-w-[400px] rounded-[32px] bg-white/70 backdrop-blur-2xl border border-white/80
                        shadow-[0_20px_60px_-15px_rgba(30,41,99,0.25)] p-6 sm:p-8 animate-fade-up" style="animation-delay: 60ms">
          <h1 class="text-[28px] font-bold tracking-tight text-slate-900">{{ title | t }}</h1>
          <p class="text-sm text-slate-500 mt-1 mb-6">{{ subtitle | t }}</p>
          <ng-content></ng-content>
        </section>

        <div class="mt-6 text-sm text-slate-600 animate-fade-up" style="animation-delay: 120ms">
          <ng-content select="[footer]"></ng-content>
        </div>
      </main>
    </div>
  `
})
export class AuthShellComponent {
  @Input() title = '';
  @Input() subtitle = '';

  constructor(public i18n: I18nService, public theme: ThemeService) {}

  toggleTheme(): void {
    this.theme.set(this.theme.resolved() === 'dark' ? 'light' : 'dark');
  }
}
