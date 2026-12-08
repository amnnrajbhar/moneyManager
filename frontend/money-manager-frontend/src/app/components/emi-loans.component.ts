import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { EmiLoanService } from '../services/emi-loan.service';
import { ToastService } from '../services/toast.service';
import { QuickAddService } from '../services/quick-add.service';
import { SeoService } from '../services/seo.service';
import {
  EmiLoan, EmiEntry, LoanSummary, PrepayMode, PrepayOutcome, YearRow,
  summarizeLoan, previewPrepayment, futureSchedule, yearly, loanTypeMeta, formatTenure, addMonths, replay, round2
} from '../services/emi-calc';
import { todayLocalISO } from '../services/money-calc';
import { EmiLoanFormComponent } from './emi-loan-form.component';
import { CountUpDirective } from './count-up.directive';

interface LoanView { loan: EmiLoan; s: LoanSummary; }

@Component({
  selector: 'app-emi-loans',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, EmiLoanFormComponent, CountUpDirective],
  template: `
    <main class="page page-narrow">
      <header class="flex items-end justify-between mb-5 animate-fade-up">
        <div>
          <a routerLink="/dashboard" class="text-sm font-medium text-blue-600"><i class="fas fa-chevron-left text-xs mr-1"></i>Home</a>
          <h1 class="large-title">EMI Loans</h1>
        </div>
        <button class="h-10 px-4 rounded-full text-white text-sm font-semibold shadow-lg shadow-blue-500/30 active:scale-95 transition
                       bg-gradient-to-br from-blue-500 to-indigo-600" (click)="showForm = true">
          <i class="fas fa-plus mr-1"></i> Add loan
        </button>
      </header>

      <!-- Loading -->
      <div *ngIf="loading" class="space-y-3">
        <div *ngFor="let i of [1,2]" class="h-36 rounded-3xl bg-white/50 animate-pulse"></div>
      </div>

      <!-- Empty -->
      <section *ngIf="!loading && views.length === 0" class="glass p-8 text-center animate-fade-up">
        <div class="text-6xl mb-3 animate-float">🏦</div>
        <h2 class="text-xl font-bold mb-1">Track your home, car or personal loan</h2>
        <p class="caption mb-5">See your EMI, interest, end date — and exactly how much a prepayment saves.</p>
        <button class="btn btn-primary" (click)="showForm = true"><i class="fas fa-calculator"></i> Calculate &amp; add a loan</button>
      </section>

      <ng-container *ngIf="!loading && views.length > 0">
        <!-- Overview -->
        <section class="grid grid-cols-3 gap-2 mb-5 animate-fade-up" style="animation-delay: 60ms">
          <div class="glass p-3.5 !rounded-[22px]">
            <p class="caption">Outstanding</p>
            <p class="money font-bold text-[17px] truncate">₹{{ short(totalOutstanding) }}</p>
          </div>
          <div class="glass p-3.5 !rounded-[22px]">
            <p class="caption">Monthly EMIs</p>
            <p class="money font-bold text-[17px] truncate">₹<span [countUp]="totalEmi" [countUpDecimals]="0"></span></p>
          </div>
          <div class="glass p-3.5 !rounded-[22px]">
            <p class="caption">Interest left</p>
            <p class="money font-bold text-[17px] text-neg truncate">₹{{ short(totalInterestLeft) }}</p>
          </div>
        </section>

        <!-- Loan cards -->
        <div class="space-y-3">
          <article *ngFor="let v of views; let i = index; trackBy: trackById" class="animate-fade-up" [style.animationDelay.ms]="100 + i * 60">
            <!-- Card -->
            <button class="w-full text-left relative overflow-hidden rounded-[28px] p-5 text-white transition-all duration-500 ease-spring
                           active:scale-[0.98] hover:shadow-2xl" [style.background]="meta(v).gradient"
                    [style.boxShadow]="'0 16px 34px -12px rgba(30,40,120,.45)'" (click)="toggle(v.loan._id!)" [attr.aria-expanded]="selectedId === v.loan._id">
              <div class="absolute -right-12 -top-16 h-48 w-48 rounded-full bg-white/10"></div>
              <div class="absolute right-6 bottom-[-40px] h-28 w-28 rounded-full bg-white/10"></div>
              <div class="relative flex items-start justify-between gap-3">
                <div class="min-w-0">
                  <p class="text-sm font-medium opacity-90 truncate">{{ meta(v).emoji }} {{ v.loan.name }}<span *ngIf="v.loan.lender" class="opacity-75"> · {{ v.loan.lender }}</span></p>
                  <p class="text-[30px] font-bold leading-tight tabular-nums tracking-tight">₹{{ fmt(v.s.state.balance) }}</p>
                  <p class="text-xs opacity-85">outstanding of ₹{{ short(v.loan.principal) }} · {{ v.loan.annualRate }}%</p>
                </div>
                <!-- progress ring -->
                <div class="relative h-16 w-16 shrink-0">
                  <svg viewBox="0 0 36 36" class="h-16 w-16 -rotate-90">
                    <circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(255,255,255,.25)" stroke-width="3.5" />
                    <circle cx="18" cy="18" r="15.5" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round"
                            [attr.stroke-dasharray]="97.4" [attr.stroke-dashoffset]="97.4 - (97.4 * v.s.repaidPercent) / 100"
                            class="transition-[stroke-dashoffset] duration-1000 ease-smooth" />
                  </svg>
                  <span class="absolute inset-0 grid place-items-center text-xs font-bold">{{ Math.round(v.s.repaidPercent) }}%</span>
                </div>
              </div>

              <div class="relative grid grid-cols-3 gap-2 mt-4">
                <div class="rounded-2xl bg-white/15 backdrop-blur p-2.5">
                  <p class="text-[11px] opacity-80">EMI</p>
                  <p class="text-sm font-semibold tabular-nums">₹{{ fmt(v.s.state.emi) }}</p>
                </div>
                <div class="rounded-2xl bg-white/15 backdrop-blur p-2.5">
                  <p class="text-[11px] opacity-80">Paid</p>
                  <p class="text-sm font-semibold tabular-nums">{{ v.s.state.emisPaid }}/{{ v.s.totalMonths }}</p>
                </div>
                <div class="rounded-2xl bg-white/15 backdrop-blur p-2.5">
                  <p class="text-[11px] opacity-80">{{ v.s.closed ? 'Closed' : 'Ends' }}</p>
                  <p class="text-sm font-semibold">{{ v.s.closed ? '🎉' : monthYear(v.s.endDate) }}</p>
                </div>
              </div>

              <div *ngIf="!v.s.closed" class="relative mt-3 flex items-center justify-between text-xs">
                <span class="opacity-90"><i class="far fa-calendar mr-1"></i>Next EMI {{ dayMonth(v.s.nextDue) }}</span>
                <span *ngIf="v.s.overdueBy > 0" class="px-2 py-0.5 rounded-full bg-white text-red-600 font-bold animate-pulse">
                  Due {{ v.s.overdueBy }}d ago
                </span>
              </div>
            </button>

            <!-- Detail -->
            <div *ngIf="selectedId === v.loan._id" class="mt-3 space-y-3 animate-fade-up">
              <!-- Actions -->
              <div *ngIf="!v.s.closed" class="grid grid-cols-2 gap-2">
                <button class="h-14 rounded-2xl text-white font-semibold active:scale-[0.97] transition shadow-lg disabled:opacity-50"
                        [style.background]="meta(v).gradient" [disabled]="busy" (click)="payEmi(v)">
                  <i class="fas fa-check mr-1"></i> Pay EMI ₹{{ fmt(v.s.nextEmi) }}
                </button>
                <button class="h-14 rounded-2xl font-semibold bg-white/80 text-slate-800 active:scale-[0.97] transition shadow-sm"
                        [class.ring-2]="prepayFor === v.loan._id" [class.ring-blue-400]="prepayFor === v.loan._id"
                        (click)="openPrepay(v)">
                  <i class="fas fa-bolt mr-1 text-amber-500"></i> Prepay
                </button>
              </div>

              <!-- Prepayment simulator -->
              <section *ngIf="prepayFor === v.loan._id" class="glass p-4 animate-fade-up">
                <h3 class="font-semibold mb-3">Prepayment</h3>
                <div class="relative mb-2">
                  <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-semibold">₹</span>
                  <input class="ios-input !pl-8 text-lg font-semibold" type="number" inputmode="decimal" min="1"
                         [(ngModel)]="prepayAmount" (ngModelChange)="updatePreview(v)" placeholder="Amount" aria-label="Prepayment amount" />
                </div>
                <div class="flex gap-1.5 mb-3 overflow-x-auto [scrollbar-width:none]">
                  <button *ngFor="let q of prepayPresets(v)" type="button" (click)="prepayAmount = q.value; updatePreview(v)"
                          class="shrink-0 px-3 py-1 rounded-full text-xs font-semibold transition active:scale-95"
                          [ngClass]="prepayAmount === q.value ? 'bg-blue-500 text-white' : 'bg-slate-500/10 text-slate-600'">{{ q.label }}</button>
                </div>

                <div *ngIf="preview.length" class="grid grid-cols-2 gap-2 mb-3">
                  <button *ngFor="let o of preview" type="button" (click)="prepayMode = o.mode"
                          class="relative text-left rounded-2xl p-3.5 transition-all duration-300 ease-spring active:scale-[0.97]"
                          [ngClass]="prepayMode === o.mode ? 'bg-white shadow-lg ring-2 ring-blue-500 scale-[1.02]' : 'bg-white/60'"
                          [attr.aria-pressed]="prepayMode === o.mode">
                    <span *ngIf="o.mode === bestMode" class="absolute -top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-bold text-white bg-gradient-to-r from-emerald-500 to-teal-500 shadow">
                      Best saving
                    </span>
                    <p class="text-xs font-semibold text-slate-500 mb-1">{{ o.mode === 'reduce_tenure' ? 'Reduce tenure' : 'Reduce EMI' }}</p>
                    <ng-container *ngIf="o.mode === 'reduce_tenure'">
                      <p class="text-lg font-bold leading-tight">{{ o.balance === 0 ? 'Loan closed' : formatTenure(o.monthsSaved) + ' sooner' }}</p>
                      <p class="text-xs text-slate-500">EMI stays ₹{{ fmt(o.emi) }}</p>
                    </ng-container>
                    <ng-container *ngIf="o.mode === 'reduce_emi'">
                      <p class="text-lg font-bold leading-tight">{{ o.balance === 0 ? 'Loan closed' : '₹' + fmt(o.emi) + '/mo' }}</p>
                      <p class="text-xs text-slate-500">₹{{ fmt(o.emiDrop) }} less each month</p>
                    </ng-container>
                    <p class="mt-2 text-sm font-semibold text-pos">Save ₹{{ short(o.interestSaved) }}</p>
                    <p class="text-[11px] text-slate-500">Ends {{ monthYear(o.endDate) }}</p>
                  </button>
                </div>

                <div class="flex gap-2">
                  <input class="ios-input !py-2.5" type="date" [(ngModel)]="prepayDate" [max]="today" aria-label="Prepayment date" />
                  <button class="shrink-0 px-5 rounded-2xl text-white font-semibold active:scale-95 transition disabled:opacity-40"
                          [style.background]="meta(v).gradient" [disabled]="busy || !validPrepay(v)" (click)="confirmPrepay(v)">
                    {{ busy ? 'Saving…' : 'Prepay' }}
                  </button>
                </div>
                <p *ngIf="prepayError" class="mt-2 text-sm text-neg" role="alert">{{ prepayError }}</p>
              </section>

              <!-- Stats -->
              <section class="grid grid-cols-2 gap-2">
                <div class="glass p-3.5 !rounded-[22px]">
                  <p class="caption">Interest paid</p>
                  <p class="money font-bold">₹{{ fmt(v.s.state.interestPaid) }}</p>
                </div>
                <div class="glass p-3.5 !rounded-[22px]">
                  <p class="caption">Interest remaining</p>
                  <p class="money font-bold text-neg">₹{{ fmt(v.s.futureInterest) }}</p>
                </div>
                <div class="glass p-3.5 !rounded-[22px]">
                  <p class="caption">Principal repaid</p>
                  <p class="money font-bold text-pos">₹{{ fmt(v.s.state.principalPaid) }}</p>
                </div>
                <div class="glass p-3.5 !rounded-[22px]" [class.ring-2]="v.s.interestSaved > 0" [class.ring-emerald-300]="v.s.interestSaved > 0">
                  <p class="caption">Saved by prepaying</p>
                  <p class="money font-bold" [class.text-pos]="v.s.interestSaved > 0">₹{{ fmt(v.s.interestSaved) }}</p>
                </div>
              </section>

              <!-- Yearly schedule -->
              <section *ngIf="!v.s.closed" class="glass p-4">
                <div class="flex items-center justify-between mb-3">
                  <h3 class="font-semibold">Repayment plan</h3>
                  <div class="flex items-center gap-3 text-[11px] text-slate-500">
                    <span><span class="inline-block h-2 w-2 rounded-full bg-blue-500 mr-1"></span>Principal</span>
                    <span><span class="inline-block h-2 w-2 rounded-full bg-rose-400 mr-1"></span>Interest</span>
                  </div>
                </div>
                <div class="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                  <div *ngFor="let y of years; let i = index" class="grid grid-cols-[44px_1fr_80px] items-center gap-2 text-xs animate-fade-up"
                       [style.animationDelay.ms]="Math.min(i, 12) * 30">
                    <span class="font-semibold text-slate-600">{{ y.year }}</span>
                    <div class="h-3 rounded-full bg-slate-500/10 overflow-hidden flex" [style.width.%]="yearWidth(y)"
                         [attr.title]="'Principal ₹' + fmt(y.principal) + ' · Interest ₹' + fmt(y.interest)">
                      <span class="h-full bg-gradient-to-r from-blue-500 to-indigo-500" [style.width.%]="y.principal / (y.principal + y.interest) * 100"></span>
                      <span class="h-full bg-rose-400 flex-1"></span>
                    </div>
                    <span class="text-right tabular-nums text-slate-500">₹{{ short(y.balance) }}</span>
                  </div>
                </div>
              </section>

              <!-- History -->
              <section class="glass p-4">
                <h3 class="font-semibold mb-2">Payments</h3>
                <p *ngIf="v.loan.emisPaidBefore" class="caption mb-2"><i class="fas fa-clock-rotate-left mr-1"></i>{{ v.loan.emisPaidBefore }} EMIs paid before tracking</p>
                <p *ngIf="!v.loan.entries.length" class="caption">No payments recorded here yet.</p>
                <ul class="divide-y divide-slate-200/70">
                  <li *ngFor="let e of reversed(v.loan.entries)" class="flex items-center justify-between py-2.5">
                    <span class="flex items-center gap-3">
                      <span class="h-9 w-9 grid place-items-center rounded-full text-sm"
                            [ngClass]="e.kind === 'emi' ? 'bg-blue-500/10 text-blue-600' : 'bg-amber-500/15 text-amber-600'">
                        <i class="fas" [ngClass]="e.kind === 'emi' ? 'fa-calendar-check' : 'fa-bolt'"></i>
                      </span>
                      <span>
                        <span class="block text-sm font-medium">{{ e.kind === 'emi' ? 'EMI' : 'Prepayment' }} · ₹{{ fmt(e.amount) }}</span>
                        <span class="block caption">{{ e.date | date:'d MMM y':'UTC' }}<ng-container *ngIf="e.mode"> · {{ e.mode === 'reduce_emi' ? 'lower EMI' : 'shorter tenure' }}</ng-container></span>
                      </span>
                    </span>
                    <button class="h-8 w-8 grid place-items-center rounded-full text-red-500 hover:bg-red-500/10 transition" [disabled]="busy"
                            (click)="undo(v, e)" aria-label="Undo this payment" title="Undo (also removes its expense)">
                      <i class="fas fa-rotate-left text-xs"></i>
                    </button>
                  </li>
                </ul>
              </section>

              <div class="flex justify-between px-1">
                <button class="btn-plain btn btn-sm" (click)="rename(v)"><i class="fas fa-pen text-xs"></i> Rename</button>
                <button class="btn-plain btn btn-sm text-red-600" (click)="remove(v)">Delete loan</button>
              </div>
            </div>
          </article>
        </div>
      </ng-container>

      <app-emi-loan-form *ngIf="showForm" (closed)="onFormClosed($event)"></app-emi-loan-form>
    </main>
  `
})
export class EmiLoansComponent implements OnInit, OnDestroy {
  Math = Math;
  formatTenure = formatTenure;

  loading = true;
  views: LoanView[] = [];
  selectedId: string | null = null;
  showForm = false;
  busy = false;

  prepayFor: string | null = null;
  prepayAmount: number | null = null;
  prepayDate = todayLocalISO();
  prepayMode: PrepayMode = 'reduce_tenure';
  prepayError = '';
  preview: PrepayOutcome[] = [];
  years: YearRow[] = [];
  today = todayLocalISO();

  private sub?: Subscription;

  constructor(
    private service: EmiLoanService,
    private toast: ToastService,
    private quickAdd: QuickAddService,
    private seo: SeoService
  ) {}

  ngOnInit(): void {
    this.seo.updateMetaTags({
      title: 'EMI Loans - Money Manager App',
      description: 'Track home, car and personal loans: EMI, interest, end date and prepayment savings.',
      url: 'https://moneymanager-jade.vercel.app/emi-loans'
    });
    this.load();
    this.sub = this.quickAdd.changed$.subscribe(() => this.load());
  }

  ngOnDestroy(): void { this.sub?.unsubscribe(); }

  // ---------- Data ----------

  load(): void {
    this.service.list().subscribe({
      next: loans => {
        this.views = loans.map(loan => ({ loan, s: summarizeLoan(loan) }));
        if (!this.selectedId && this.views.length === 1) this.selectedId = this.views[0].loan._id!;
        this.refreshSelected();
        this.loading = false;
      },
      error: () => { this.loading = false; this.toast.show('Could not load loans'); }
    });
  }

  private replaceLoan(updated: EmiLoan): void {
    this.views = this.views.map(v => v.loan._id === updated._id ? { loan: updated, s: summarizeLoan(updated) } : v);
    this.refreshSelected();
    this.quickAdd.notifyChanged(); // Home & Activity pick up the new expense
  }

  private refreshSelected(): void {
    const v = this.views.find(x => x.loan._id === this.selectedId);
    this.years = v && !v.s.closed ? yearly(futureSchedule(v.s.state, v.loan.annualRate, v.s.nextDue)) : [];
    if (v && this.prepayFor === v.loan._id) this.updatePreview(v);
  }

  // ---------- Totals ----------

  get totalOutstanding(): number { return round2(this.views.reduce((s, v) => s + v.s.state.balance, 0)); }
  get totalEmi(): number { return round2(this.views.filter(v => !v.s.closed).reduce((s, v) => s + v.s.state.emi, 0)); }
  get totalInterestLeft(): number { return round2(this.views.reduce((s, v) => s + v.s.futureInterest, 0)); }

  get bestMode(): PrepayMode | null {
    if (this.preview.length < 2) return null;
    return this.preview[0].interestSaved >= this.preview[1].interestSaved ? this.preview[0].mode : this.preview[1].mode;
  }

  // ---------- View helpers ----------

  meta(v: LoanView) { return loanTypeMeta(v.loan.type); }
  trackById(_: number, v: LoanView) { return v.loan._id; }
  reversed(entries: EmiEntry[]) { return [...entries].reverse(); }
  fmt(n: number): string { return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(n)); }

  short(n: number): string {
    if (n >= 1e7) return `${round2(n / 1e7)}Cr`;
    if (n >= 1e5) return `${round2(n / 1e5)}L`;
    if (n >= 1e3) return `${round2(n / 1e3)}K`;
    return this.fmt(n);
  }

  monthYear(d: Date | null): string {
    return d ? d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—';
  }

  dayMonth(d: Date | null): string {
    return d ? d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : '—';
  }

  yearWidth(y: YearRow): number {
    const max = Math.max(...this.years.map(r => r.principal + r.interest));
    return max > 0 ? Math.max(8, ((y.principal + y.interest) / max) * 100) : 0;
  }

  toggle(id: string): void {
    this.selectedId = this.selectedId === id ? null : id;
    this.prepayFor = null;
    this.refreshSelected();
  }

  // ---------- Actions ----------

  payEmi(v: LoanView): void {
    if (this.busy || !v.loan._id) return;
    const due = v.s.nextDue ? v.s.nextDue.toISOString().slice(0, 10) : this.today;
    const date = due <= this.today ? due : this.today; // record on the due date, never in the future
    this.busy = true;
    this.service.payEmi(v.loan._id, date).subscribe({
      next: loan => {
        this.busy = false;
        this.replaceLoan(loan);
        const s = summarizeLoan(loan);
        this.toast.show(s.closed ? 'Loan fully repaid 🎉' : `EMI ${s.state.emisPaid} paid · ₹${this.fmt(loan.entries[loan.entries.length - 1].amount)}`);
      },
      error: err => { this.busy = false; this.toast.show(err.error?.message || 'Could not record EMI'); }
    });
  }

  openPrepay(v: LoanView): void {
    this.prepayFor = this.prepayFor === v.loan._id ? null : v.loan._id!;
    this.prepayAmount = null;
    this.prepayDate = this.today;
    this.prepayMode = 'reduce_tenure';
    this.prepayError = '';
    this.preview = [];
  }

  prepayPresets(v: LoanView): { label: string; value: number }[] {
    const bal = v.s.state.balance;
    const list = [10000, 25000, 50000, 100000, 200000, 500000]
      .filter(x => x < bal)
      .map(x => ({ label: `₹${this.short(x)}`, value: x }));
    list.push({ label: 'Close loan', value: bal });
    return list;
  }

  updatePreview(v: LoanView): void {
    const amount = Number(this.prepayAmount);
    this.prepayError = '';
    if (!Number.isFinite(amount) || amount <= 0) { this.preview = []; return; }
    if (amount > v.s.state.balance) {
      this.preview = [];
      this.prepayError = `Only ₹${this.fmt(v.s.state.balance)} is outstanding`;
      return;
    }
    this.preview = previewPrepayment(v.loan, amount);
  }

  validPrepay(v: LoanView): boolean {
    const a = Number(this.prepayAmount);
    return Number.isFinite(a) && a > 0 && a <= v.s.state.balance && !!this.prepayDate;
  }

  confirmPrepay(v: LoanView): void {
    if (!this.validPrepay(v) || !v.loan._id) return;
    const chosen = this.preview.find(p => p.mode === this.prepayMode);
    this.busy = true;
    this.service.prepay(v.loan._id, { amount: round2(Number(this.prepayAmount)), date: this.prepayDate, mode: this.prepayMode }).subscribe({
      next: loan => {
        this.busy = false;
        this.prepayFor = null;
        this.replaceLoan(loan);
        this.toast.show(chosen ? `Prepaid · saving ₹${this.short(chosen.interestSaved)} in interest 🎉` : 'Prepayment recorded');
      },
      error: err => { this.busy = false; this.prepayError = err.error?.message || 'Could not record prepayment'; }
    });
  }

  undo(v: LoanView, e: EmiEntry): void {
    if (!v.loan._id || !e._id) return;
    if (!confirm(`Undo this ${e.kind === 'emi' ? 'EMI' : 'prepayment'} of ₹${this.fmt(e.amount)}? Its expense will be removed too.`)) return;
    this.busy = true;
    this.service.undo(v.loan._id, e._id).subscribe({
      next: loan => { this.busy = false; this.replaceLoan(loan); this.toast.show('Payment undone'); },
      error: err => { this.busy = false; this.toast.show(err.error?.message || 'Could not undo'); }
    });
  }

  rename(v: LoanView): void {
    const name = prompt('Loan name', v.loan.name);
    if (!name || !name.trim() || !v.loan._id) return;
    this.service.update(v.loan._id, { name: name.trim() }).subscribe({
      next: loan => this.replaceLoan(loan),
      error: err => this.toast.show(err.error?.message || 'Could not rename')
    });
  }

  remove(v: LoanView): void {
    if (!v.loan._id || !confirm(`Delete "${v.loan.name}"? EMI expenses already recorded will stay in your Activity.`)) return;
    this.service.remove(v.loan._id).subscribe({
      next: () => {
        this.views = this.views.filter(x => x.loan._id !== v.loan._id);
        this.selectedId = null;
        this.toast.show('Loan deleted');
        this.quickAdd.notifyChanged();
      },
      error: err => this.toast.show(err.error?.message || 'Could not delete')
    });
  }

  onFormClosed(loan: EmiLoan | null): void {
    this.showForm = false;
    if (loan) {
      this.views = [{ loan, s: summarizeLoan(loan) }, ...this.views];
      this.selectedId = loan._id!;
      this.refreshSelected();
      this.toast.show('Loan added');
      this.quickAdd.notifyChanged();
    }
  }
}
