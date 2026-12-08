import { Component, EventEmitter, HostListener, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { EmiLoanService } from '../services/emi-loan.service';
import { EmiLoan, EmiLoanType, LOAN_TYPES, emiFor, addMonths, formatTenure, monthsElapsed, round2 } from '../services/emi-calc';
import { todayLocalISO } from '../services/money-calc';
import { I18nService } from '../services/i18n.service';
import { I18N_PIPES } from '../services/i18n.pipes';

/** Add-a-loan sheet that doubles as a live EMI calculator. */
@Component({
  selector: 'app-emi-loan-form',
  standalone: true,
  imports: [CommonModule, FormsModule, ...I18N_PIPES],
  template: `
    <div class="fixed inset-0 z-[100] flex items-end sm:items-center justify-center" role="presentation">
      <div class="absolute inset-0 bg-slate-950/30 backdrop-blur-[6px] transition-opacity duration-300"
           [class.opacity-0]="closing" [class.animate-fade-in]="!closing" (click)="close()"></div>

      <form class="relative w-full sm:max-w-[480px] max-h-[94dvh] overflow-y-auto overscroll-contain
                   rounded-t-[32px] sm:rounded-[32px] bg-white/85 backdrop-blur-2xl backdrop-saturate-200
                   border border-white/70 shadow-[0_-12px_50px_rgba(15,23,42,0.25)]
                   px-4 pt-2 pb-[calc(16px+env(safe-area-inset-bottom))] transition-all duration-200"
            [ngClass]="closing ? 'translate-y-full sm:translate-y-8 sm:opacity-0' : 'sheet-enter'"
            (click)="$event.stopPropagation()" (ngSubmit)="save()" role="dialog" aria-modal="true" [attr.aria-label]="'Add a loan' | t">

        <div class="flex justify-center pb-3 sm:hidden"><span class="h-1.5 w-10 rounded-full bg-slate-400/40"></span></div>
        <div class="flex items-center justify-between mb-4 sm:mt-2">
          <button type="button" (click)="close()" [attr.aria-label]="'Close' | t"
                  class="h-9 w-9 grid place-items-center rounded-full bg-slate-500/10 text-slate-600 hover:bg-slate-500/20 active:scale-90 transition">
            <i class="fas fa-xmark"></i>
          </button>
          <h2 class="text-[17px] font-semibold text-slate-900">{{ 'Add a loan' | t }}</h2>
          <span class="w-9"></span>
        </div>

        <!-- Live result -->
        <div class="relative overflow-hidden rounded-3xl p-5 text-white mb-5 transition-[background] duration-500"
             [style.background]="typeMeta.gradient">
          <div class="absolute -right-10 -top-12 h-40 w-40 rounded-full bg-white/15"></div>
          <p class="text-sm font-medium opacity-90">{{ 'Monthly EMI' | t }}</p>
          <p class="text-[40px] font-bold leading-tight tabular-nums tracking-tight">
            ₹{{ fmt(emi) }}
          </p>
          <div class="grid grid-cols-3 gap-2 mt-3 text-xs">
            <div class="rounded-2xl bg-white/15 p-2.5"><p class="opacity-80">{{ 'Interest' | t }}</p><p class="font-semibold text-sm tabular-nums">₹{{ short(totalInterest) }}</p></div>
            <div class="rounded-2xl bg-white/15 p-2.5"><p class="opacity-80">{{ 'Total pay' | t }}</p><p class="font-semibold text-sm tabular-nums">₹{{ short(totalPayable) }}</p></div>
            <div class="rounded-2xl bg-white/15 p-2.5"><p class="opacity-80">{{ 'Ends' | t }}</p><p class="font-semibold text-sm">{{ endLabel }}</p></div>
          </div>
          <!-- principal vs interest -->
          <div class="mt-4 h-2 rounded-full bg-white/25 overflow-hidden flex" aria-hidden="true">
            <span class="h-full bg-white transition-all duration-500 ease-smooth" [style.width.%]="principalShare"></span>
          </div>
          <div class="flex justify-between text-[11px] mt-1 opacity-90">
            <span>{{ 'Principal' | t }} {{ principalShare | num:0 }}%</span><span>{{ 'Interest' | t }} {{ 100 - principalShare | num:0 }}%</span>
          </div>
        </div>

        <!-- Type -->
        <div class="-mx-4 px-4 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden mb-4">
          <button *ngFor="let t of types" type="button" (click)="type = t.id"
                  class="shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-full text-sm font-semibold transition-all duration-300 ease-spring active:scale-95"
                  [ngClass]="type === t.id ? 'text-white shadow-md scale-105' : 'bg-white/80 text-slate-600'"
                  [style.background]="type === t.id ? t.gradient : null" [attr.aria-pressed]="type === t.id">
            <span>{{ t.emoji }}</span>{{ t.label | t }}
          </button>
        </div>

        <div class="grid grid-cols-2 gap-2 mb-4">
          <input name="name" [(ngModel)]="name" [placeholder]="'Name (e.g. Flat in Pune)' | t" autocomplete="off" class="ios-input col-span-2" />
          <input name="lender" [(ngModel)]="lender" [placeholder]="'Bank (optional)' | t" autocomplete="off" class="ios-input col-span-2" />
        </div>

        <!-- Amount -->
        <label class="block mb-4">
          <span class="flex justify-between text-sm font-semibold text-slate-700 mb-1.5">
            {{ 'Loan amount' | t }} <span class="text-slate-500 font-medium">₹{{ words(principal) }}</span>
          </span>
          <div class="relative">
            <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-semibold">₹</span>
            <input name="principal" type="number" inputmode="decimal" min="1" [(ngModel)]="principal" class="ios-input !pl-8 text-lg font-semibold" />
          </div>
          <div class="flex gap-1.5 mt-2 overflow-x-auto [scrollbar-width:none]">
            <button *ngFor="let q of amountPresets" type="button" (click)="principal = q.value"
                    class="shrink-0 px-3 py-1 rounded-full text-xs font-semibold bg-slate-500/10 text-slate-600 hover:bg-slate-500/20 active:scale-95 transition">{{ i18n.short(q.value) }}</button>
          </div>
        </label>

        <!-- Rate -->
        <label class="block mb-4">
          <span class="flex justify-between text-sm font-semibold text-slate-700 mb-1.5">
            {{ 'Interest rate' | t }} <span class="tabular-nums" [style.color]="accent">{{ '{r}% p.a.' | t:{ r: i18n.num(rate, 2) } }}</span>
          </span>
          <input name="rateRange" type="range" min="0" max="24" step="0.05" [(ngModel)]="rate" class="ios-range" [style.--fill]="(rate / 24) * 100 + '%'" [style.--accent]="accent" />
        </label>

        <!-- Tenure -->
        <label class="block mb-4">
          <span class="flex justify-between text-sm font-semibold text-slate-700 mb-1.5">
            {{ 'Tenure' | t }} <span class="tabular-nums" [style.color]="accent">{{ tenureLabel }}</span>
          </span>
          <input name="tenureRange" type="range" min="1" max="360" step="1" [(ngModel)]="tenureMonths" class="ios-range" [style.--fill]="(tenureMonths / 360) * 100 + '%'" [style.--accent]="accent" />
          <div class="flex gap-1.5 mt-2">
            <button *ngFor="let y of [1, 3, 5, 10, 15, 20, 25, 30]" type="button" (click)="tenureMonths = y * 12"
                    class="flex-1 py-1 rounded-full text-xs font-semibold transition active:scale-95"
                    [ngClass]="tenureMonths === y * 12 ? 'text-white' : 'bg-slate-500/10 text-slate-600'"
                    [style.background]="tenureMonths === y * 12 ? accent : null">{{ '{y}y' | t:{ y: i18n.num(y, 0) } }}</button>
          </div>
        </label>

        <!-- Dates -->
        <div class="grid grid-cols-2 gap-2 mb-2">
          <label class="block">
            <span class="block text-sm font-semibold text-slate-700 mb-1.5">{{ 'First EMI date' | t }}</span>
            <input name="startDate" type="date" [(ngModel)]="startDate" (ngModelChange)="autoFillPaid()" class="ios-input" />
          </label>
          <label class="block">
            <span class="block text-sm font-semibold text-slate-700 mb-1.5">{{ 'EMIs already paid' | t }}</span>
            <input name="paid" type="number" min="0" [max]="tenureMonths - 1" [(ngModel)]="emisPaidBefore" class="ios-input" />
          </label>
        </div>
        <p class="text-xs text-slate-500 mb-4">
          <i class="fas fa-circle-info mr-1"></i>{{ "For an older loan, EMIs already paid are filled in from the first EMI date. They aren't added as expenses." | t }}
        </p>

        <p *ngIf="error" class="text-sm font-medium text-red-600 text-center mb-3 animate-fade-up" role="alert">{{ error }}</p>

        <button type="submit" [disabled]="saving"
                class="relative w-full h-14 overflow-hidden rounded-2xl text-white text-[17px] font-semibold active:scale-[0.98] transition-all"
                [style.background]="valid ? typeMeta.gradient : '#cbd5e1'">
          <span *ngIf="valid && !saving" class="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-white/30 blur-md animate-shine"></span>
          <span class="relative">{{ (saving ? 'Saving…' : 'Start tracking') | t }}</span>
        </button>
      </form>
    </div>
  `
})
export class EmiLoanFormComponent {
  @Output() closed = new EventEmitter<EmiLoan | null>();

  readonly types = LOAN_TYPES;
  readonly amountPresets = [
    { label: '1L', value: 100000 }, { label: '5L', value: 500000 }, { label: '10L', value: 1000000 },
    { label: '25L', value: 2500000 }, { label: '50L', value: 5000000 }, { label: '1Cr', value: 10000000 }
  ];

  type: EmiLoanType = 'home';
  name = '';
  lender = '';
  principal: number | null = 2500000;
  rate = 8.5;
  tenureMonths = 240;
  startDate = todayLocalISO();
  emisPaidBefore = 0;

  saving = false;
  closing = false;
  error = '';

  constructor(private service: EmiLoanService, public i18n: I18nService) {}

  @HostListener('document:keydown.escape')
  onEscape(): void { this.close(); }

  get typeMeta() { return LOAN_TYPES.find(t => t.id === this.type)!; }
  get accent(): string { return { home: '#0a84ff', car: '#ff6b35', personal: '#8e5cf6', education: '#1fa76a', gold: '#e6a100', other: '#636366' }[this.type]; }

  get emi(): number { return emiFor(Number(this.principal) || 0, Number(this.rate) || 0, Number(this.tenureMonths) || 0); }
  get totalPayable(): number { return round2(this.emi * (Number(this.tenureMonths) || 0)); }
  get totalInterest(): number { return round2(Math.max(0, this.totalPayable - (Number(this.principal) || 0))); }
  get principalShare(): number { return this.totalPayable > 0 ? Math.round(((Number(this.principal) || 0) / this.totalPayable) * 100) : 100; }
  get tenureLabel(): string {
    const months = Number(this.tenureMonths) || 0;
    const y = Math.floor(months / 12), m = months % 12;
    if (y && m) return this.i18n.t('{y}y {m}m', { y: this.i18n.num(y, 0), m: this.i18n.num(m, 0) });
    if (y) return this.i18n.t('{y} yrs', { y: this.i18n.num(y, 0) });
    return this.i18n.t('{m} mo', { m: this.i18n.num(m, 0) });
  }

  get endLabel(): string {
    if (!this.startDate || !this.tenureMonths) return '—';
    return this.i18n.date(addMonths(this.startDate + 'T00:00:00Z', Number(this.tenureMonths) - 1), 'my');
  }

  get valid(): boolean {
    return (Number(this.principal) || 0) > 0 && this.tenureMonths >= 1 && !!this.startDate && this.emisPaidBefore < this.tenureMonths;
  }

  fmt(n: number): string { return this.i18n.num(Math.round(n), 0); }
  short(n: number): string { return this.i18n.short(n); }

  words(n: number | null): string {
    const v = Number(n) || 0;
    if (v >= 1e7) return this.i18n.t('{n} crore', { n: this.i18n.num(round2(v / 1e7)) });
    if (v >= 1e5) return this.i18n.t('{n} lakh', { n: this.i18n.num(round2(v / 1e5)) });
    return this.fmt(v);
  }

  autoFillPaid(): void {
    if (!this.startDate) return;
    this.emisPaidBefore = Math.min(Math.max(0, this.tenureMonths - 1), monthsElapsed(this.startDate + 'T00:00:00Z'));
  }

  close(result: EmiLoan | null = null): void {
    if (this.closing) return;
    this.closing = true;
    setTimeout(() => this.closed.emit(result), 200);
  }

  save(): void {
    if (this.saving) return;
    if (!this.valid) { this.error = this.i18n.t('Check the amount, tenure and first EMI date'); return; }
    this.error = '';
    this.saving = true;
    this.service.create({
      name: this.name.trim() || this.i18n.t('{type} loan', { type: this.i18n.t(this.typeMeta.label) }),
      type: this.type,
      lender: this.lender.trim(),
      principal: round2(Number(this.principal)),
      annualRate: Number(this.rate),
      tenureMonths: Number(this.tenureMonths),
      startDate: this.startDate,
      emisPaidBefore: Number(this.emisPaidBefore) || 0
    }).subscribe({
      next: loan => this.close(loan),
      error: err => {
        this.saving = false;
        this.error = err.error?.message || this.i18n.t('Could not save the loan');
      }
    });
  }
}
