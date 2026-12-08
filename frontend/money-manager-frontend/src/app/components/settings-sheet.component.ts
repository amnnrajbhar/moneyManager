import { Component, EventEmitter, HostListener, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ThemeService, ThemeMode } from '../services/theme.service';
import { I18nService, Lang } from '../services/i18n.service';
import { I18N_PIPES } from '../services/i18n.pipes';

/** Appearance + language (+ account) in one sheet. */
@Component({
  selector: 'app-settings-sheet',
  standalone: true,
  imports: [CommonModule, ...I18N_PIPES],
  template: `
    <div class="fixed inset-0 z-[100] flex items-end sm:items-center justify-center" role="presentation">
      <div class="absolute inset-0 bg-slate-950/30 backdrop-blur-[6px] transition-opacity duration-300"
           [class.opacity-0]="closing" [class.animate-fade-in]="!closing" (click)="close()"></div>

      <section class="relative w-full sm:max-w-[440px] max-h-[92dvh] overflow-y-auto rounded-t-[32px] sm:rounded-[32px]
                      bg-white/85 backdrop-blur-2xl backdrop-saturate-200 border border-white/70
                      shadow-[0_-12px_50px_rgba(15,23,42,0.25)] px-5 pt-2 pb-[calc(20px+env(safe-area-inset-bottom))] transition-all duration-200"
               [ngClass]="closing ? 'translate-y-full sm:translate-y-8 sm:opacity-0' : 'sheet-enter'"
               role="dialog" aria-modal="true" [attr.aria-label]="'Settings' | t">
        <div class="flex justify-center pb-3 sm:hidden"><span class="h-1.5 w-10 rounded-full bg-slate-400/40"></span></div>
        <div class="flex items-center justify-between mb-5 sm:mt-2">
          <h2 class="text-2xl font-bold tracking-tight text-slate-900">{{ 'Settings' | t }}</h2>
          <button (click)="close()" [attr.aria-label]="'Close' | t"
                  class="h-9 w-9 grid place-items-center rounded-full bg-slate-500/10 text-slate-600 hover:bg-slate-500/20 active:scale-90 transition">
            <i class="fas fa-xmark"></i>
          </button>
        </div>

        <!-- Appearance -->
        <p class="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">{{ 'Appearance' | t }}</p>
        <div class="grid grid-cols-3 gap-2.5 mb-6">
          <button *ngFor="let m of modes" (click)="theme.set(m.id)" [attr.aria-pressed]="theme.mode() === m.id"
                  class="flex flex-col items-center gap-2 rounded-2xl p-2.5 transition-all duration-300 ease-spring active:scale-95"
                  [ngClass]="theme.mode() === m.id ? 'bg-white shadow-lg ring-2 ring-blue-500 scale-[1.03]' : 'bg-white/60'">
            <!-- mini preview -->
            <span class="relative h-16 w-full rounded-xl overflow-hidden ring-1 ring-black/5" aria-hidden="true">
              <span class="absolute inset-0" [ngClass]="m.id === 'dark' ? 'bg-[#12141c]' : 'bg-[#eef1f8]'"></span>
              <span *ngIf="m.id === 'auto'" class="absolute inset-y-0 right-0 w-1/2 bg-[#12141c]"></span>
              <span class="absolute left-2 right-2 top-2 h-5 rounded-md bg-gradient-to-r from-blue-500 to-violet-500"></span>
              <span class="absolute left-2 top-9 h-2 w-8 rounded" [ngClass]="m.id === 'dark' ? 'bg-white/30' : 'bg-slate-400/50'"></span>
              <span class="absolute left-2 top-12 h-2 w-5 rounded" [ngClass]="m.id === 'dark' ? 'bg-white/20' : 'bg-slate-400/30'"></span>
            </span>
            <span class="text-sm font-semibold text-slate-900"><i class="fas mr-1 text-xs" [ngClass]="m.icon"></i>{{ m.label | t }}</span>
          </button>
        </div>

        <!-- Language -->
        <p class="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">{{ 'Language' | t }}</p>
        <div class="grid grid-cols-2 gap-2.5 mb-6">
          <button *ngFor="let l of langs" (click)="i18n.set(l.id)" [attr.aria-pressed]="i18n.lang() === l.id"
                  class="text-left rounded-2xl p-3.5 transition-all duration-300 ease-spring active:scale-95"
                  [ngClass]="i18n.lang() === l.id ? 'bg-white shadow-lg ring-2 ring-blue-500 scale-[1.03]' : 'bg-white/60'">
            <span class="block text-2xl mb-1">{{ l.flag }}</span>
            <span class="block font-semibold text-slate-900" [attr.lang]="l.id">{{ l.name }}</span>
            <span class="block text-xs text-slate-500" [attr.lang]="l.id">{{ l.sample }}</span>
          </button>
        </div>

        <!-- Account -->
        <ng-container *ngIf="email">
          <p class="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">{{ 'Account' | t }}</p>
          <div class="rounded-2xl bg-white/60 divide-y divide-slate-200/70 overflow-hidden">
            <div class="flex items-center gap-3 px-4 py-3">
              <span class="h-9 w-9 grid place-items-center rounded-full bg-gradient-to-br from-blue-500 to-violet-600 text-white text-sm font-bold">{{ email[0].toUpperCase() }}</span>
              <span class="text-sm text-slate-700 truncate">{{ email }}</span>
            </div>
            <button (click)="logout.emit()" class="w-full flex items-center gap-3 px-4 py-3 text-left text-red-600 hover:bg-red-500/5 transition">
              <i class="fas fa-arrow-right-from-bracket w-9 text-center"></i><span class="font-medium">{{ 'Log out' | t }}</span>
            </button>
          </div>
        </ng-container>
      </section>
    </div>
  `
})
export class SettingsSheetComponent {
  @Output() closed = new EventEmitter<void>();
  @Output() logout = new EventEmitter<void>();

  closing = false;
  email = '';

  readonly modes: { id: ThemeMode; label: string; icon: string }[] = [
    { id: 'auto', label: 'Auto', icon: 'fa-circle-half-stroke' },
    { id: 'light', label: 'Light', icon: 'fa-sun' },
    { id: 'dark', label: 'Dark', icon: 'fa-moon' }
  ];

  readonly langs: { id: Lang; name: string; sample: string; flag: string }[] = [
    { id: 'en', name: 'English', sample: 'Cash balance ₹1,25,000', flag: '🇬🇧' },
    { id: 'hi', name: 'हिंदी', sample: 'नकद शेष ₹१,२५,०००', flag: '🇮🇳' }
  ];

  constructor(public theme: ThemeService, public i18n: I18nService) {
    try { this.email = JSON.parse(localStorage.getItem('user') || '{}').email || ''; } catch { this.email = ''; }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void { this.close(); }

  close(): void {
    if (this.closing) return;
    this.closing = true;
    setTimeout(() => this.closed.emit(), 200);
  }
}
