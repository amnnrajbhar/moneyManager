import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';

/**
 * Shared layout for Login / Register / Reset password:
 * glass form card + (on wide screens) a showcase of floating, animated cards.
 */
@Component({
  selector: 'app-auth-shell',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <div class="min-h-[100dvh] grid lg:grid-cols-2">
      <!-- Showcase (desktop) -->
      <aside class="hidden lg:flex relative overflow-hidden items-center justify-center p-12">
        <div class="absolute inset-6 rounded-[40px] bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 shadow-2xl shadow-indigo-500/30"></div>
        <div class="absolute inset-6 rounded-[40px] bg-[radial-gradient(circle_at_20%_10%,rgba(255,255,255,.28),transparent_45%)]"></div>

        <div class="relative w-full max-w-md text-white">
          <h2 class="text-4xl font-bold leading-tight mb-3 animate-fade-up">Your money,<br>beautifully clear.</h2>
          <p class="text-white/80 mb-10 animate-fade-up" style="animation-delay: 80ms">Expenses, loans, EMIs and investments — in one calm place.</p>

          <div class="relative h-80">
            <!-- balance card -->
            <div class="absolute left-0 top-0 w-72 rounded-3xl p-5 bg-white/15 backdrop-blur-xl border border-white/25 shadow-2xl animate-float">
              <p class="text-xs text-white/80">Cash balance</p>
              <p class="text-3xl font-bold tabular-nums">₹56,132</p>
              <div class="mt-4 flex gap-2 text-[11px]">
                <span class="rounded-full bg-white/20 px-2.5 py-1">Invested ₹44.6K</span>
                <span class="rounded-full bg-white/20 px-2.5 py-1">Owed ₹3.8K</span>
              </div>
            </div>
            <!-- expense chip -->
            <div class="absolute right-0 top-24 w-60 rounded-2xl p-3 bg-white text-slate-900 shadow-2xl flex items-center gap-3 animate-float" style="animation-delay: -2s">
              <span class="h-10 w-10 grid place-items-center rounded-xl bg-orange-100 text-xl">🍔</span>
              <span class="flex-1"><span class="block text-sm font-semibold">Swiggy dinner</span><span class="block text-xs text-slate-500">Food · Today</span></span>
              <span class="text-sm font-bold">−₹249</span>
            </div>
            <!-- loan progress -->
            <div class="absolute left-10 bottom-0 w-64 rounded-2xl p-4 bg-slate-900/70 backdrop-blur-xl border border-white/10 shadow-2xl animate-float" style="animation-delay: -4s">
              <p class="text-xs text-white/70 mb-1">🏠 Home loan · 38% repaid</p>
              <div class="h-2 rounded-full bg-white/15 overflow-hidden"><span class="block h-full w-[38%] rounded-full bg-gradient-to-r from-emerald-300 to-teal-200"></span></div>
              <p class="text-xs text-emerald-300 mt-2 font-semibold">Prepay ₹1L → save ₹3.2L interest</p>
            </div>
          </div>
        </div>
      </aside>

      <!-- Form side -->
      <main class="flex flex-col items-center justify-center px-5 py-10">
        <a routerLink="/" class="flex items-center gap-2.5 mb-8 animate-fade-up" aria-label="Money Manager home">
          <span class="h-11 w-11 grid place-items-center rounded-2xl bg-gradient-to-br from-blue-500 to-violet-600 text-white shadow-lg shadow-indigo-500/30">
            <i class="fas fa-indian-rupee-sign"></i>
          </span>
          <span class="text-lg font-bold tracking-tight text-slate-900">Money Manager</span>
        </a>

        <section class="w-full max-w-[400px] rounded-[32px] bg-white/70 backdrop-blur-2xl border border-white/80
                        shadow-[0_20px_60px_-15px_rgba(30,41,99,0.25)] p-6 sm:p-8 animate-fade-up" style="animation-delay: 60ms">
          <h1 class="text-[28px] font-bold tracking-tight text-slate-900">{{ title }}</h1>
          <p class="text-sm text-slate-500 mt-1 mb-6">{{ subtitle }}</p>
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
}
