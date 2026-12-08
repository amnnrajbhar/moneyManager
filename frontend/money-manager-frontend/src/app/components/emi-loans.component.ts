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
  EmiLoan, EmiEntry, LoanSummary, PrepayMode, PrepayOutcome, YearRow, RateMode,
  summarizeLoan, previewPrepayment, previewRateChange, resolveSync, futureSchedule, yearly, loanTypeMeta, formatTenure, round2
} from '../services/emi-calc';
import { todayLocalISO } from '../services/money-calc';
import { EmiLoanFormComponent } from './emi-loan-form.component';
import { CountUpDirective } from './count-up.directive';
import { I18nService } from '../services/i18n.service';
import { I18N_PIPES } from '../services/i18n.pipes';

interface LoanView { loan: EmiLoan; s: LoanSummary; }
type Panel = 'prepay' | 'credit' | 'rate' | 'sync';

@Component({
  selector: 'app-emi-loans',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, EmiLoanFormComponent, CountUpDirective, ...I18N_PIPES],
  template: `
    <main class="page page-narrow">
      <header class="flex items-end justify-between mb-5 animate-fade-up">
        <div>
          <a routerLink="/dashboard" class="text-sm font-medium text-blue-600"><i class="fas fa-chevron-left text-xs mr-1"></i>{{ 'Home' | t }}</a>
          <h1 class="large-title">{{ 'EMI Loans' | t }}</h1>
        </div>
        <button class="h-10 px-4 rounded-full text-white text-sm font-semibold shadow-lg shadow-blue-500/30 active:scale-95 transition
                       bg-gradient-to-br from-blue-500 to-indigo-600" (click)="showForm = true">
          <i class="fas fa-plus mr-1"></i> {{ 'Add loan' | t }}
        </button>
      </header>

      <!-- Loading -->
      <div *ngIf="loading" class="space-y-3">
        <div *ngFor="let i of [1,2]" class="h-36 rounded-3xl bg-white/50 animate-pulse"></div>
      </div>

      <!-- Empty -->
      <section *ngIf="!loading && views.length === 0" class="glass p-8 text-center animate-fade-up">
        <div class="text-6xl mb-3 animate-float">🏦</div>
        <h2 class="text-xl font-bold mb-1">{{ 'Track your home, car or personal loan' | t }}</h2>
        <p class="caption mb-5">{{ 'See your EMI, interest, end date — and exactly how much a prepayment saves.' | t }}</p>
        <button class="btn btn-primary" (click)="showForm = true"><i class="fas fa-calculator"></i> {{ 'Calculate & add a loan' | t }}</button>
      </section>

      <ng-container *ngIf="!loading && views.length > 0">
        <!-- Overview -->
        <section class="grid grid-cols-3 gap-2 mb-5 animate-fade-up" style="animation-delay: 60ms">
          <div class="glass p-3.5 !rounded-[22px]">
            <p class="caption">{{ 'Outstanding' | t }}</p>
            <p class="money font-bold text-[17px] leading-tight">₹{{ short(totalOutstanding) }}</p>
          </div>
          <div class="glass p-3.5 !rounded-[22px]">
            <p class="caption">{{ 'Monthly EMIs' | t }}</p>
            <p class="money font-bold text-[17px] truncate">₹<span [countUp]="totalEmi" [countUpDecimals]="0"></span></p>
          </div>
          <div class="glass p-3.5 !rounded-[22px]">
            <p class="caption">{{ 'Interest left' | t }}</p>
            <p class="money font-bold text-[17px] leading-tight text-neg">₹{{ short(totalInterestLeft) }}</p>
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
                  <p class="text-xs opacity-85">{{ 'outstanding of ₹{p} · {r}%' | t:{ p: short(v.loan.principal), r: i18n.num(v.s.state.rate, 3) } }}</p>
                </div>
                <!-- progress ring -->
                <div class="relative h-16 w-16 shrink-0">
                  <svg viewBox="0 0 36 36" class="h-16 w-16 -rotate-90">
                    <circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(255,255,255,.25)" stroke-width="3.5" />
                    <circle cx="18" cy="18" r="15.5" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round"
                            [attr.stroke-dasharray]="97.4" [attr.stroke-dashoffset]="97.4 - (97.4 * v.s.repaidPercent) / 100"
                            class="transition-[stroke-dashoffset] duration-1000 ease-smooth" />
                  </svg>
                  <span class="absolute inset-0 grid place-items-center text-xs font-bold">{{ Math.round(v.s.repaidPercent) | num:0 }}%</span>
                </div>
              </div>

              <div class="relative grid grid-cols-3 gap-2 mt-4">
                <div class="rounded-2xl bg-white/15 backdrop-blur p-2.5">
                  <p class="text-[11px] opacity-80">{{ 'EMI' | t }}</p>
                  <p class="text-sm font-semibold tabular-nums">₹{{ fmt(v.s.state.emi) }}</p>
                </div>
                <div class="rounded-2xl bg-white/15 backdrop-blur p-2.5">
                  <p class="text-[11px] opacity-80">{{ 'Paid' | t }}</p>
                  <p class="text-sm font-semibold tabular-nums">{{ v.s.state.emisPaid | num:0 }}/{{ v.s.totalMonths | num:0 }}</p>
                </div>
                <div class="rounded-2xl bg-white/15 backdrop-blur p-2.5">
                  <p class="text-[11px] opacity-80">{{ (v.s.closed ? 'Closed' : 'Ends') | t }}</p>
                  <p class="text-sm font-semibold">{{ v.s.closed ? '🎉' : monthYear(v.s.endDate) }}</p>
                </div>
              </div>

              <div *ngIf="!v.s.closed" class="relative mt-3 flex items-center justify-between text-xs">
                <span class="opacity-90"><i class="far fa-calendar mr-1"></i>{{ 'Next EMI {date}' | t:{ date: dayMonth(v.s.nextDue) } }}</span>
                <span *ngIf="v.s.overdueBy > 0" class="px-2 py-0.5 rounded-full bg-white text-red-600 font-bold animate-pulse">
                  {{ 'Due {n}d ago' | t:{ n: i18n.num(v.s.overdueBy, 0) } }}
                </span>
              </div>
            </button>

            <!-- Detail -->
            <div *ngIf="selectedId === v.loan._id" class="mt-3 space-y-3 animate-fade-up">
              <!-- Next EMI -->
              <section *ngIf="!v.s.closed" class="glass p-4">
                <div class="flex items-center justify-between gap-2 mb-2">
                  <p class="text-sm font-semibold">{{ 'Next EMI {date}' | t:{ date: dayMonth(v.s.nextDue) } }}</p>
                  <span *ngIf="v.s.state.syncedAt" class="badge badge-green shrink-0">
                    <i class="fas fa-building-columns"></i>{{ 'Matched with bank · {date}' | t:{ date: i18n.date(v.s.state.syncedAt, 'dm') } }}
                  </span>
                </div>
                <div class="flex h-3 rounded-full overflow-hidden bg-slate-500/10"
                     [attr.title]="'Principal ₹{a} · Interest ₹{b}' | t:{ a: fmt(v.s.nextPrincipal), b: fmt(v.s.nextInterest) }">
                  <span class="h-full bg-gradient-to-r from-blue-500 to-indigo-500 transition-all duration-700" [style.width.%]="v.s.nextEmi ? v.s.nextPrincipal / v.s.nextEmi * 100 : 0"></span>
                  <span class="h-full bg-rose-400 flex-1"></span>
                </div>
                <div class="flex justify-between text-xs mt-1.5">
                  <span class="text-blue-600 font-medium">{{ 'Principal' | t }} ₹{{ fmt(v.s.nextPrincipal) }}</span>
                  <span class="text-rose-500 font-medium">{{ 'Interest' | t }} ₹{{ fmt(v.s.nextInterest) }}</span>
                </div>
                <button class="mt-3 w-full h-14 rounded-2xl text-white font-semibold active:scale-[0.98] transition shadow-lg disabled:opacity-50"
                        [style.background]="meta(v).gradient" [disabled]="busy" (click)="payEmi(v)">
                  <i class="fas fa-check mr-1"></i> {{ 'Pay EMI ₹{n}' | t:{ n: fmt(v.s.nextEmi) } }}
                </button>
              </section>

              <!-- Tools -->
              <div class="grid grid-cols-4 gap-2">
                <button *ngFor="let tool of tools" type="button" (click)="openPanel(v, tool.id)"
                        [disabled]="v.s.closed && tool.id !== 'sync'"
                        class="flex flex-col items-center gap-1.5 py-3 px-1 rounded-2xl bg-white/70 transition-all duration-300 ease-spring active:scale-95 disabled:opacity-40"
                        [ngClass]="panelFor === v.loan._id && panel === tool.id ? 'ring-2 ring-blue-500 bg-white shadow-md -translate-y-0.5' : ''"
                        [attr.aria-pressed]="panelFor === v.loan._id && panel === tool.id">
                  <span class="h-10 w-10 grid place-items-center rounded-full text-white shadow" [style.background]="tool.color">
                    <i class="fas" [ngClass]="tool.icon"></i>
                  </span>
                  <span class="text-[11px] font-semibold leading-tight text-center text-slate-700">{{ tool.label | t }}</span>
                </button>
              </div>

              <!-- Prepayment / subsidy -->
              <section *ngIf="panelFor === v.loan._id && (panel === 'prepay' || panel === 'credit')" class="glass p-4 animate-fade-up">
                <h3 class="font-semibold">{{ (panel === 'prepay' ? 'Prepayment' : 'Subsidy / credit') | t }}</h3>
                <p class="caption mb-3">{{ (panel === 'prepay'
                    ? 'Extra money you pay towards principal. It is recorded as your expense.'
                    : 'Money credited to the loan by someone else, e.g. PMAY subsidy. It lowers principal but is not your expense.') | t }}</p>
                <div class="relative mb-2">
                  <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-semibold">₹</span>
                  <input class="ios-input !pl-8 text-lg font-semibold" type="number" inputmode="decimal" min="1"
                         [(ngModel)]="prepayAmount" (ngModelChange)="updatePreview(v)" [placeholder]="'Amount' | t" [attr.aria-label]="'Amount' | t" />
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
                      {{ 'Best saving' | t }}
                    </span>
                    <p class="text-xs font-semibold text-slate-500 mb-1">{{ (o.mode === 'reduce_tenure' ? 'Reduce tenure' : 'Reduce EMI') | t }}</p>
                    <ng-container *ngIf="o.mode === 'reduce_tenure'">
                      <p class="text-lg font-bold leading-tight">{{ o.balance === 0 ? ('Loan closed' | t) : ('{t} sooner' | t:{ t: tenure(o.monthsSaved) }) }}</p>
                      <p class="text-xs text-slate-500">{{ 'EMI stays ₹{n}' | t:{ n: fmt(o.emi) } }}</p>
                    </ng-container>
                    <ng-container *ngIf="o.mode === 'reduce_emi'">
                      <p class="text-lg font-bold leading-tight">{{ o.balance === 0 ? ('Loan closed' | t) : ('₹{n}/mo' | t:{ n: fmt(o.emi) }) }}</p>
                      <p class="text-xs text-slate-500">{{ '₹{n} less each month' | t:{ n: fmt(o.emiDrop) } }}</p>
                    </ng-container>
                    <p class="mt-2 text-sm font-semibold text-pos">{{ 'Save ₹{n}' | t:{ n: short(o.interestSaved) } }}</p>
                    <p class="text-[11px] text-slate-500">{{ 'Ends {date}' | t:{ date: monthYear(o.endDate) } }}</p>
                  </button>
                </div>

                <input *ngIf="panel === 'credit'" class="ios-input !py-2.5 mb-2" maxlength="200" [(ngModel)]="creditNote"
                       [placeholder]="'Note (e.g. PMAY 1st installment)' | t" [attr.aria-label]="'Note' | t" />
                <div class="flex gap-2">
                  <input class="ios-input !py-2.5" type="date" [(ngModel)]="prepayDate" [max]="today" [attr.aria-label]="'Date' | t" />
                  <button class="shrink-0 px-5 rounded-2xl text-white font-semibold active:scale-95 transition disabled:opacity-40"
                          [style.background]="panel === 'credit' ? 'linear-gradient(135deg,#34c759,#00b3a6)' : meta(v).gradient"
                          [disabled]="busy || !validPrepay(v)" (click)="confirmPrepay(v)">
                    {{ (busy ? 'Saving…' : (panel === 'prepay' ? 'Prepay' : 'Add credit')) | t }}
                  </button>
                </div>
                <p *ngIf="prepayError" class="mt-2 text-sm text-neg" role="alert">{{ prepayError }}</p>
              </section>

              <!-- Rate change -->
              <section *ngIf="panelFor === v.loan._id && panel === 'rate'" class="glass p-4 animate-fade-up">
                <h3 class="font-semibold">{{ 'Interest rate changed' | t }}</h3>
                <p class="caption mb-3">{{ "Floating rates move with the bank's rate. Usually the EMI stays the same and the tenure changes." | t }}</p>
                <div class="flex items-center gap-2 mb-3">
                  <div class="relative flex-1">
                    <input class="ios-input text-lg font-semibold !pr-10" type="number" step="0.05" min="0" max="60" inputmode="decimal"
                           [(ngModel)]="rateNew" (ngModelChange)="updateRatePreview(v)" [attr.aria-label]="'New interest rate' | t" />
                    <span class="absolute right-4 top-1/2 -translate-y-1/2 font-semibold text-slate-400">%</span>
                  </div>
                  <span class="text-xs text-slate-500 shrink-0">{{ 'Now {r}%' | t:{ r: i18n.num(v.s.state.rate, 3) } }}</span>
                </div>
                <div *ngIf="ratePreview.length" class="grid grid-cols-2 gap-2 mb-3">
                  <button *ngFor="let o of ratePreview" type="button" (click)="o.possible && (rateMode = o.mode)" [disabled]="!o.possible"
                          class="text-left rounded-2xl p-3.5 transition-all duration-300 ease-spring active:scale-[0.97] disabled:opacity-40"
                          [ngClass]="rateMode === o.mode ? 'bg-white shadow-lg ring-2 ring-violet-500 scale-[1.02]' : 'bg-white/60'">
                    <p class="text-xs font-semibold text-slate-500 mb-1">{{ (o.mode === 'keep_emi' ? 'Keep EMI' : 'Keep tenure') | t }}</p>
                    <ng-container *ngIf="o.possible; else notPossible">
                      <p class="text-lg font-bold leading-tight">{{ o.mode === 'keep_emi' ? ('{n} EMIs left' | t:{ n: i18n.num(o.remaining, 0) }) : ('₹{n}/mo' | t:{ n: fmt(o.emi) }) }}</p>
                      <p class="text-[11px] text-slate-500">{{ 'Ends {date}' | t:{ date: monthYear(o.endDate) } }}</p>
                    </ng-container>
                    <ng-template #notPossible><p class="text-sm text-neg">{{ "EMI won't cover the interest" | t }}</p></ng-template>
                  </button>
                </div>
                <div class="flex gap-2">
                  <input class="ios-input !py-2.5" type="date" [(ngModel)]="prepayDate" [max]="today" [attr.aria-label]="'Date' | t" />
                  <button class="shrink-0 px-5 rounded-2xl text-white font-semibold active:scale-95 transition disabled:opacity-40
                                 bg-gradient-to-br from-violet-500 to-indigo-600"
                          [disabled]="busy || !validRate()" (click)="confirmRate(v)">{{ (busy ? 'Saving…' : 'Save') | t }}</button>
                </div>
                <p *ngIf="prepayError" class="mt-2 text-sm text-neg" role="alert">{{ prepayError }}</p>
              </section>

              <!-- Match bank -->
              <section *ngIf="panelFor === v.loan._id && panel === 'sync'" class="glass p-4 animate-fade-up">
                <h3 class="font-semibold">{{ 'Match your bank' | t }}</h3>
                <p class="caption mb-3">{{ 'Type the figures from your bank app or statement. From now on the app follows the bank.' | t }}</p>
                <div class="grid grid-cols-2 gap-2">
                  <label class="col-span-2 block">
                    <span class="block text-xs font-semibold text-slate-600 mb-1">{{ 'Outstanding principal (₹)' | t }} *</span>
                    <input class="ios-input text-lg font-semibold" type="number" inputmode="decimal" min="0" [(ngModel)]="syncBalance" />
                  </label>
                  <label class="block">
                    <span class="block text-xs font-semibold text-slate-600 mb-1">{{ 'Interest rate (%)' | t }} *</span>
                    <input class="ios-input" type="number" step="0.05" min="0" inputmode="decimal" [(ngModel)]="syncRate" />
                  </label>
                  <label class="block">
                    <span class="block text-xs font-semibold text-slate-600 mb-1">{{ 'EMI (₹)' | t }}</span>
                    <input class="ios-input" type="number" inputmode="decimal" min="0" [(ngModel)]="syncEmi" [placeholder]="'Optional' | t" />
                  </label>
                  <label class="block">
                    <span class="block text-xs font-semibold text-slate-600 mb-1">{{ 'EMIs left' | t }}</span>
                    <input class="ios-input" type="number" min="1" inputmode="numeric" [(ngModel)]="syncRemaining" [placeholder]="'Optional' | t" />
                  </label>
                  <label class="block">
                    <span class="block text-xs font-semibold text-slate-600 mb-1">{{ 'Next EMI date' | t }}</span>
                    <input class="ios-input" type="date" [(ngModel)]="syncNextDue" />
                  </label>
                </div>
                <details class="mt-2 group">
                  <summary class="cursor-pointer text-xs font-semibold text-blue-600 py-1 select-none">{{ 'More (optional)' | t }}</summary>
                  <div class="grid grid-cols-2 gap-2 mt-1">
                    <label class="block">
                      <span class="block text-xs font-semibold text-slate-600 mb-1">{{ 'EMIs paid so far' | t }}</span>
                      <input class="ios-input" type="number" min="0" inputmode="numeric" [(ngModel)]="syncPaid" />
                    </label>
                    <label class="block">
                      <span class="block text-xs font-semibold text-slate-600 mb-1">{{ 'Interest paid so far (₹)' | t }}</span>
                      <input class="ios-input" type="number" min="0" inputmode="decimal" [(ngModel)]="syncInterest" />
                    </label>
                  </div>
                </details>

                <!-- App vs bank -->
                <div *ngIf="syncPreview(v) as c" class="mt-3 rounded-2xl bg-white/70 divide-y divide-slate-200/70 text-sm animate-fade-up">
                  <div class="grid grid-cols-[1fr_auto_auto] gap-3 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    <span></span><span class="text-right">{{ 'App' | t }}</span><span class="text-right">{{ 'Bank' | t }}</span>
                  </div>
                  <div *ngFor="let row of c.rows" class="grid grid-cols-[1fr_auto_auto] gap-3 px-3 py-2 items-center">
                    <span class="text-slate-600">{{ row.label | t }}</span>
                    <span class="text-right tabular-nums text-slate-400" [class.line-through]="row.changed">{{ row.app }}</span>
                    <span class="text-right tabular-nums font-semibold" [class.text-blue-600]="row.changed">{{ row.bank }}</span>
                  </div>
                  <div *ngIf="c.diff !== 0" class="px-3 py-2 text-xs" [ngClass]="c.diff < 0 ? 'text-pos' : 'text-neg'">
                    {{ (c.diff < 0 ? 'Bank shows ₹{n} less outstanding' : 'Bank shows ₹{n} more outstanding') | t:{ n: fmt(Math.abs(c.diff)) } }}
                  </div>
                </div>
                <p *ngIf="syncInvalid" class="mt-2 text-sm text-neg">{{ syncInvalid | t }}</p>

                <p class="mt-3 text-[11px] text-slate-500"><i class="fas fa-circle-info mr-1"></i>{{ 'Find these in your bank app under Account summary: principal outstanding, current rate, next EMI due, balance term.' | t }}</p>
                <button class="mt-3 w-full h-12 rounded-2xl text-white font-semibold active:scale-[0.98] transition disabled:opacity-40 bg-gradient-to-r from-blue-500 to-indigo-600 shadow-lg shadow-blue-500/25"
                        [disabled]="busy || !syncPreview(v)" (click)="confirmSync(v)">
                  <i class="fas fa-building-columns mr-1"></i> {{ (busy ? 'Saving…' : 'Match bank') | t }}
                </button>
                <p *ngIf="prepayError" class="mt-2 text-sm text-neg" role="alert">{{ prepayError }}</p>
              </section>

              <!-- Stats -->
              <section class="grid grid-cols-2 gap-2">
                <div class="glass p-3.5 !rounded-[22px]">
                  <p class="caption">{{ 'Interest paid' | t }}</p>
                  <p class="money font-bold">₹{{ fmt(v.s.state.interestPaid) }}</p>
                </div>
                <div class="glass p-3.5 !rounded-[22px]">
                  <p class="caption">{{ 'Interest remaining' | t }}</p>
                  <p class="money font-bold text-neg">₹{{ fmt(v.s.futureInterest) }}</p>
                </div>
                <div class="glass p-3.5 !rounded-[22px]">
                  <p class="caption">{{ 'Principal repaid' | t }}</p>
                  <p class="money font-bold text-pos">₹{{ fmt(v.s.state.principalPaid) }}</p>
                </div>
                <div class="glass p-3.5 !rounded-[22px]" [class.ring-2]="v.s.interestSaved > 0" [class.ring-emerald-300]="v.s.interestSaved > 0">
                  <p class="caption">{{ 'Interest saved' | t }}</p>
                  <p class="money font-bold" [class.text-pos]="v.s.interestSaved > 0">₹{{ fmt(v.s.interestSaved) }}</p>
                </div>
                <div *ngIf="v.s.state.prepaid > 0 || v.s.state.credited > 0" class="glass p-3.5 !rounded-[22px] col-span-2 flex items-center justify-between gap-3">
                  <span>
                    <span class="block caption">{{ 'Prepaid by you' | t }}</span>
                    <span class="block money font-bold">₹{{ fmt(v.s.state.prepaid) }}</span>
                  </span>
                  <span class="text-right">
                    <span class="block caption">{{ 'Subsidy / credits' | t }}</span>
                    <span class="block money font-bold text-pos">₹{{ fmt(v.s.state.credited) }}</span>
                  </span>
                </div>
              </section>

              <!-- Yearly schedule -->
              <section *ngIf="!v.s.closed" class="glass p-4">
                <div class="flex items-center justify-between mb-3">
                  <h3 class="font-semibold">{{ 'Repayment plan' | t }}</h3>
                  <div class="flex items-center gap-3 text-[11px] text-slate-500">
                    <span><span class="inline-block h-2 w-2 rounded-full bg-blue-500 mr-1"></span>{{ 'Principal' | t }}</span>
                    <span><span class="inline-block h-2 w-2 rounded-full bg-rose-400 mr-1"></span>{{ 'Interest' | t }}</span>
                  </div>
                </div>
                <div class="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                  <div *ngFor="let y of years; let i = index" class="grid grid-cols-[44px_1fr_80px] items-center gap-2 text-xs animate-fade-up"
                       [style.animationDelay.ms]="Math.min(i, 12) * 30">
                    <span class="font-semibold text-slate-600">{{ y.year | digits }}</span>
                    <div class="h-3 rounded-full bg-slate-500/10 overflow-hidden flex" [style.width.%]="yearWidth(y)"
                         [attr.title]="'Principal ₹{a} · Interest ₹{b}' | t:{ a: fmt(y.principal), b: fmt(y.interest) }">
                      <span class="h-full bg-gradient-to-r from-blue-500 to-indigo-500" [style.width.%]="y.principal / (y.principal + y.interest) * 100"></span>
                      <span class="h-full bg-rose-400 flex-1"></span>
                    </div>
                    <span class="text-right tabular-nums text-slate-500">₹{{ short(y.balance) }}</span>
                  </div>
                </div>
              </section>

              <!-- History -->
              <section class="glass p-4">
                <h3 class="font-semibold mb-2">{{ 'Payments' | t }}</h3>
                <p *ngIf="v.loan.emisPaidBefore" class="caption mb-2"><i class="fas fa-clock-rotate-left mr-1"></i>{{ '{n} EMIs paid before tracking' | t:{ n: i18n.num(v.loan.emisPaidBefore, 0) } }}</p>
                <p *ngIf="!v.loan.entries.length" class="caption">{{ 'No payments recorded here yet.' | t }}</p>
                <ul class="divide-y divide-slate-200/70">
                  <li *ngFor="let e of reversed(v.loan.entries)" class="flex items-center justify-between py-2.5">
                    <span class="flex items-center gap-3 min-w-0">
                      <span class="h-9 w-9 shrink-0 grid place-items-center rounded-full text-sm" [ngClass]="entryMeta(e).cls">
                        <i class="fas" [ngClass]="entryMeta(e).icon"></i>
                      </span>
                      <span class="min-w-0">
                        <span class="block text-sm font-medium truncate">{{ entryTitle(e) }}</span>
                        <span class="block caption truncate">{{ e.date | dt:'dmy' }}<ng-container *ngIf="entryDetail(e)"> · {{ entryDetail(e) }}</ng-container></span>
                      </span>
                    </span>
                    <button class="h-8 w-8 grid place-items-center rounded-full text-red-500 hover:bg-red-500/10 transition" [disabled]="busy"
                            (click)="undo(v, e)" [attr.aria-label]="'Undo this payment' | t" [title]="(e.transactionId ? 'Undo (also removes its expense)' : 'Undo') | t">
                      <i class="fas fa-rotate-left text-xs"></i>
                    </button>
                  </li>
                </ul>
              </section>

              <div class="flex justify-between px-1">
                <button class="btn-plain btn btn-sm" (click)="rename(v)"><i class="fas fa-pen text-xs"></i> {{ 'Rename' | t }}</button>
                <button class="btn-plain btn btn-sm text-red-600" (click)="remove(v)">{{ 'Delete loan' | t }}</button>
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

  readonly tools: { id: Panel; label: string; icon: string; color: string }[] = [
    { id: 'prepay', label: 'Prepay', icon: 'fa-bolt', color: 'linear-gradient(135deg,#ffb340,#ff7a00)' },
    { id: 'credit', label: 'Subsidy', icon: 'fa-gift', color: 'linear-gradient(135deg,#34c759,#00b3a6)' },
    { id: 'rate', label: 'Rate change', icon: 'fa-percent', color: 'linear-gradient(135deg,#bf5af2,#5e5ce6)' },
    { id: 'sync', label: 'Match bank', icon: 'fa-building-columns', color: 'linear-gradient(135deg,#40a9ff,#0a5bd8)' }
  ];

  panel: Panel | null = null;
  panelFor: string | null = null;
  prepayAmount: number | null = null;
  creditNote = '';
  rateNew: number | null = null;
  rateMode: RateMode = 'keep_emi';
  ratePreview: ReturnType<typeof previewRateChange> = [];
  syncBalance: number | null = null;
  syncRate: number | null = null;
  syncEmi: number | null = null;
  syncRemaining: number | null = null;
  syncNextDue = '';
  syncPaid: number | null = null;
  syncInterest: number | null = null;
  syncInvalid = '';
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
    private seo: SeoService,
    public i18n: I18nService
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
      error: () => { this.loading = false; this.toast.show(this.i18n.t('Could not load loans')); }
    });
  }

  private replaceLoan(updated: EmiLoan): void {
    this.views = this.views.map(v => v.loan._id === updated._id ? { loan: updated, s: summarizeLoan(updated) } : v);
    this.refreshSelected();
    this.quickAdd.notifyChanged(); // Home & Activity pick up the new expense
  }

  private refreshSelected(): void {
    const v = this.views.find(x => x.loan._id === this.selectedId);
    this.years = v && !v.s.closed ? yearly(futureSchedule(v.s.state, v.s.nextDue)) : [];
    if (v && this.panelFor === v.loan._id && (this.panel === 'prepay' || this.panel === 'credit')) this.updatePreview(v);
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
  fmt(n: number): string { return this.i18n.num(Math.round(n), 0); }
  short(n: number): string { return this.i18n.short(n); }
  monthYear(d: Date | null): string { return d ? this.i18n.date(d, 'my') : '—'; }
  dayMonth(d: Date | null): string { return d ? this.i18n.date(d, 'dm') : '—'; }

  /** "3y 4m" in the current language. */
  tenure(months: number): string {
    const y = Math.floor(months / 12), m = months % 12;
    if (y && m) return this.i18n.t('{y}y {m}m', { y: this.i18n.num(y, 0), m: this.i18n.num(m, 0) });
    if (y) return this.i18n.t('{y} yrs', { y: this.i18n.num(y, 0) });
    return this.i18n.t('{m} mo', { m: this.i18n.num(m, 0) });
  }

  yearWidth(y: YearRow): number {
    const max = Math.max(...this.years.map(r => r.principal + r.interest));
    return max > 0 ? Math.max(8, ((y.principal + y.interest) / max) * 100) : 0;
  }

  toggle(id: string): void {
    this.selectedId = this.selectedId === id ? null : id;
    this.panel = null;
    this.panelFor = null;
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
        this.toast.show(s.closed ? this.i18n.t('Loan fully repaid 🎉') : this.i18n.t('EMI {k} paid · ₹{n}', { k: this.i18n.num(s.state.emisPaid, 0), n: this.fmt(loan.entries[loan.entries.length - 1].amount || 0) }));
      },
      error: err => { this.busy = false; this.toast.show(err.error?.message || this.i18n.t('Could not record EMI')); }
    });
  }

  /** Opens one tool panel (tap again to close). Pre-fills from the current state. */
  openPanel(v: LoanView, panel: Panel): void {
    if (this.panelFor === v.loan._id && this.panel === panel) {
      this.panel = null;
      this.panelFor = null;
      return;
    }
    this.panel = panel;
    this.panelFor = v.loan._id!;
    this.prepayAmount = null;
    this.prepayDate = this.today;
    this.prepayMode = 'reduce_tenure';
    this.prepayError = '';
    this.preview = [];
    this.creditNote = '';
    if (panel === 'rate') {
      this.rateNew = v.s.state.rate;
      this.rateMode = 'keep_emi';
      this.ratePreview = [];
    }
    if (panel === 'sync') {
      this.syncBalance = round2(v.s.state.balance);
      this.syncRate = v.s.state.rate;
      this.syncEmi = round2(v.s.state.emi);
      this.syncRemaining = null;
      this.syncNextDue = v.s.nextDue ? v.s.nextDue.toISOString().slice(0, 10) : '';
      this.syncPaid = null;
      this.syncInterest = null;
    }
  }

  prepayPresets(v: LoanView): { label: string; value: number }[] {
    const bal = v.s.state.balance;
    const list = [10000, 25000, 50000, 100000, 200000, 500000]
      .filter(x => x < bal)
      .map(x => ({ label: '₹' + this.short(x), value: x }));
    list.push({ label: this.i18n.t('Close loan'), value: bal });
    return list;
  }

  updatePreview(v: LoanView): void {
    const amount = Number(this.prepayAmount);
    this.prepayError = '';
    if (!Number.isFinite(amount) || amount <= 0) { this.preview = []; return; }
    if (amount > v.s.state.balance) {
      this.preview = [];
      this.prepayError = this.i18n.t('Only ₹{n} is outstanding', { n: this.fmt(v.s.state.balance) });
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
    const body = { amount: round2(Number(this.prepayAmount)), date: this.prepayDate, mode: this.prepayMode };
    const isCredit = this.panel === 'credit';
    const request = isCredit
      ? this.service.credit(v.loan._id, { ...body, note: this.creditNote.trim() })
      : this.service.prepay(v.loan._id, body);
    this.busy = true;
    request.subscribe({
      next: loan => {
        this.busy = false;
        this.panel = null;
        this.replaceLoan(loan);
        const saved = chosen ? this.short(chosen.interestSaved) : '';
        this.toast.show(isCredit
          ? this.i18n.t('Subsidy added · saving ₹{n} in interest 🎉', { n: saved })
          : chosen ? this.i18n.t('Prepaid · saving ₹{n} in interest 🎉', { n: saved }) : this.i18n.t('Prepayment recorded'));
      },
      error: err => { this.busy = false; this.prepayError = err.error?.message || this.i18n.t('Could not record prepayment'); }
    });
  }

  // ---------- Rate change ----------

  updateRatePreview(v: LoanView): void {
    const r = Number(this.rateNew);
    this.prepayError = '';
    this.ratePreview = Number.isFinite(r) && r >= 0 && r <= 60 && r !== v.s.state.rate ? previewRateChange(v.loan, r) : [];
    const chosen = this.ratePreview.find(o => o.mode === this.rateMode);
    if (chosen && !chosen.possible) this.rateMode = 'keep_tenure';
  }

  validRate(): boolean {
    const r = Number(this.rateNew);
    return this.ratePreview.length > 0 && Number.isFinite(r) && !!this.prepayDate
      && !!this.ratePreview.find(o => o.mode === this.rateMode)?.possible;
  }

  confirmRate(v: LoanView): void {
    if (!this.validRate() || !v.loan._id) return;
    this.busy = true;
    this.service.changeRate(v.loan._id, { annualRate: Number(this.rateNew), date: this.prepayDate, mode: this.rateMode }).subscribe({
      next: loan => {
        this.busy = false;
        this.panel = null;
        this.replaceLoan(loan);
        this.toast.show(this.i18n.t('Rate updated to {r}%', { r: this.i18n.num(Number(this.rateNew), 3) }));
      },
      error: err => { this.busy = false; this.prepayError = err.error?.message || this.i18n.t('Could not update rate'); }
    });
  }

  // ---------- Match bank ----------

  private optNum(v: number | null | string): number | null {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  /** App vs bank comparison (null if the inputs don't make a valid loan yet). */
  syncPreview(v: LoanView): { rows: { label: string; app: string; bank: string; changed: boolean }[]; diff: number; emi: number; remaining: number } | null {
    this.syncInvalid = '';
    const balance = this.optNum(this.syncBalance);
    const rate = this.optNum(this.syncRate);
    if (balance === null || balance < 0 || rate === null || rate < 0 || rate > 60) return null;
    const emiIn = this.optNum(this.syncEmi);
    const remIn = this.optNum(this.syncRemaining);
    if (remIn !== null && (!Number.isInteger(remIn) || remIn < 1)) { this.syncInvalid = 'EMIs left must be a whole number'; return null; }
    const r = resolveSync(balance, rate, emiIn !== null && emiIn > 0 ? emiIn : null, remIn, v.s.state.emi);
    if (!r) { this.syncInvalid = "That EMI doesn't cover the monthly interest — check the EMI or rate"; return null; }

    const s = v.s.state;
    const appLeft = v.s.totalMonths - s.emisPaid;
    const due = this.syncNextDue ? this.i18n.date(this.syncNextDue + 'T00:00:00Z', 'dmy') : this.i18n.date(v.s.nextDue, 'dmy');
    return {
      diff: round2(balance - s.balance),
      emi: r.emi,
      remaining: r.remaining,
      rows: [
        { label: 'Outstanding', app: '₹' + this.fmt(s.balance), bank: '₹' + this.fmt(balance), changed: Math.abs(balance - s.balance) >= 1 },
        { label: 'Rate', app: this.i18n.num(s.rate, 3) + '%', bank: this.i18n.num(rate, 3) + '%', changed: rate !== s.rate },
        { label: 'EMI', app: '₹' + this.fmt(s.emi), bank: '₹' + this.fmt(r.emi), changed: Math.abs(r.emi - s.emi) >= 1 },
        { label: 'EMIs left', app: this.i18n.num(appLeft, 0), bank: this.i18n.num(r.remaining, 0), changed: appLeft !== r.remaining },
        { label: 'Next EMI', app: this.i18n.date(v.s.nextDue, 'dmy'), bank: due, changed: !!this.syncNextDue && this.syncNextDue !== v.s.nextDue?.toISOString().slice(0, 10) }
      ]
    };
  }

  confirmSync(v: LoanView): void {
    const c = this.syncPreview(v);
    if (!c || !v.loan._id) return;
    const paid = this.optNum(this.syncPaid);
    const interest = this.optNum(this.syncInterest);
    this.busy = true;
    this.service.sync(v.loan._id, {
      balance: round2(Number(this.syncBalance)),
      annualRate: Number(this.syncRate),
      emi: c.emi,
      remaining: c.remaining,
      nextDue: this.syncNextDue || undefined,
      emisPaid: paid !== null ? Math.round(paid) : undefined,
      interestPaid: interest !== null ? interest : undefined,
      date: this.today
    }).subscribe({
      next: loan => {
        this.busy = false;
        this.panel = null;
        this.replaceLoan(loan);
        this.toast.show(this.i18n.t('Matched with your bank ✓'));
      },
      error: err => { this.busy = false; this.prepayError = err.error?.message || this.i18n.t('Could not match bank'); }
    });
  }

  // ---------- History ----------

  entryMeta(e: EmiEntry): { icon: string; cls: string } {
    return {
      emi: { icon: 'fa-calendar-check', cls: 'bg-blue-500/10 text-blue-600' },
      prepayment: { icon: 'fa-bolt', cls: 'bg-amber-500/15 text-amber-600' },
      credit: { icon: 'fa-gift', cls: 'bg-emerald-500/15 text-emerald-600' },
      rate: { icon: 'fa-percent', cls: 'bg-violet-500/15 text-violet-600' },
      sync: { icon: 'fa-building-columns', cls: 'bg-sky-500/15 text-sky-600' }
    }[e.kind];
  }

  entryTitle(e: EmiEntry): string {
    switch (e.kind) {
      case 'emi': return this.i18n.t('EMI') + ' · ₹' + this.fmt(e.amount || 0);
      case 'prepayment': return this.i18n.t('Prepayment') + ' · ₹' + this.fmt(e.amount || 0);
      case 'credit': return this.i18n.t('Subsidy / credit') + ' · ₹' + this.fmt(e.amount || 0);
      case 'rate': return this.i18n.t('Rate changed to {r}%', { r: this.i18n.num(e.rate || 0, 3) });
      case 'sync': return this.i18n.t('Matched bank · ₹{n}', { n: this.fmt(e.balance || 0) });
    }
  }

  entryDetail(e: EmiEntry): string {
    const parts: string[] = [];
    if (e.mode === 'reduce_emi') parts.push(this.i18n.t('lower EMI'));
    if (e.mode === 'reduce_tenure') parts.push(this.i18n.t('shorter tenure'));
    if (e.mode === 'keep_emi') parts.push(this.i18n.t('same EMI'));
    if (e.mode === 'keep_tenure') parts.push(this.i18n.t('same tenure'));
    if (e.kind === 'sync') parts.push(this.i18n.t('{n} EMIs left', { n: this.i18n.num(e.remaining || 0, 0) }));
    if (e.note) parts.push(e.note);
    return parts.join(' · ');
  }

  undo(v: LoanView, e: EmiEntry): void {
    if (!v.loan._id || !e._id) return;
    const message = e.kind === 'emi' ? 'Undo this EMI of ₹{n}? Its expense will be removed too.'
      : e.kind === 'prepayment' ? 'Undo this prepayment of ₹{n}? Its expense will be removed too.'
      : 'Undo this entry? The loan will be recalculated.';
    if (!confirm(this.i18n.t(message, { n: this.fmt(e.amount || 0) }))) return;
    this.busy = true;
    this.service.undo(v.loan._id, e._id).subscribe({
      next: loan => { this.busy = false; this.replaceLoan(loan); this.toast.show(this.i18n.t('Payment undone')); },
      error: err => { this.busy = false; this.toast.show(err.error?.message || this.i18n.t('Could not undo')); }
    });
  }

  rename(v: LoanView): void {
    const name = prompt(this.i18n.t('Loan name'), v.loan.name);
    if (!name || !name.trim() || !v.loan._id) return;
    this.service.update(v.loan._id, { name: name.trim() }).subscribe({
      next: loan => this.replaceLoan(loan),
      error: err => this.toast.show(err.error?.message || this.i18n.t('Could not rename'))
    });
  }

  remove(v: LoanView): void {
    if (!v.loan._id || !confirm(this.i18n.t('Delete "{name}"? EMI expenses already recorded will stay in your Activity.', { name: v.loan.name }))) return;
    this.service.remove(v.loan._id).subscribe({
      next: () => {
        this.views = this.views.filter(x => x.loan._id !== v.loan._id);
        this.selectedId = null;
        this.toast.show(this.i18n.t('Loan deleted'));
        this.quickAdd.notifyChanged();
      },
      error: err => this.toast.show(err.error?.message || this.i18n.t('Could not delete'))
    });
  }

  onFormClosed(loan: EmiLoan | null): void {
    this.showForm = false;
    if (loan) {
      this.views = [{ loan, s: summarizeLoan(loan) }, ...this.views];
      this.selectedId = loan._id!;
      this.refreshSelected();
      this.toast.show(this.i18n.t('Loan added'));
      this.quickAdd.notifyChanged();
    }
  }
}
