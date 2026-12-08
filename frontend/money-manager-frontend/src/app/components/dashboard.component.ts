import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { forkJoin, of, Subscription } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { AuthService } from '../services/auth.service';
import { TransactionService, Transaction } from '../services/transaction.service';
import { PortfolioService, Portfolio } from '../services/portfolio.service';
import { PeopleService, Person } from '../services/people.service';
import { UserBalanceService } from '../services/user-balance.service';
import { ToastService } from '../services/toast.service';
import { SeoService } from '../services/seo.service';
import { QuickAddService } from '../services/quick-add.service';
import { TransactionListModalComponent } from './transaction-list-modal.component';
import { PdfExportModalComponent } from './pdf-export-modal.component';
import { CountUpDirective } from './count-up.directive';
import { EmiLoanService } from '../services/emi-loan.service';
import { EmiLoan, summarizeLoan } from '../services/emi-calc';
import {
  MoneySummary, summarize, dailyClosingBalances, openingBalanceFor, cashEffect, transactionDay,
  portfolioStats, loanStatus, outstandingAmount, localDay, todayLocalISO, round2
} from '../services/money-calc';
import { categoryMeta, EntryKind } from '../services/categories';

interface DayGroup {
  day: string;
  label: string;
  closing: number;
  items: Transaction[];
}

interface CategorySpend {
  name: string;
  label: string;
  emoji: string;
  tint: string;
  amount: number;
  percent: number;
}

const PAGE_SIZE = 40;

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterModule, CountUpDirective],
  template: `
    <main class="page">
      <!-- Header -->
      <header class="flex items-end justify-between mb-5 animate-pop">
        <div>
          <p class="caption font-medium">{{ todayLabel }}</p>
          <h1 class="large-title">{{ greeting }}</h1>
        </div>
        <div class="flex gap-2">
          <button class="icon-btn" (click)="openPdfExportModal()" [disabled]="transactions.length === 0"
                  aria-label="Download PDF report" title="PDF report">
            <i class="fas fa-file-arrow-down"></i>
          </button>
          <button class="icon-btn" (click)="logout()" aria-label="Log out" title="Log out">
            <i class="fas fa-arrow-right-from-bracket"></i>
          </button>
        </div>
      </header>

      <div class="grid lg:grid-cols-[1fr_380px] gap-5 items-start">
        <div class="space-y-5 min-w-0">
          <!-- Hero balance card -->
          <section class="hero-card p-5 sm:p-6 animate-pop transition-transform duration-500 ease-spring hover:scale-[1.01]" style="animation-delay: 40ms">
            <div class="relative z-[1]">
              <div class="flex items-center justify-between">
                <p class="text-sm font-medium opacity-90">Cash balance</p>
                <button class="hero-chip text-xs font-medium px-3 py-1.5" (click)="editCashBalance()" title="Correct your balance">
                  <i class="fas fa-pen text-[10px] mr-1"></i> Adjust
                </button>
              </div>
              <p class="money text-[44px] sm:text-[52px] font-bold leading-none mt-2 mb-1">
                <span *ngIf="summary.cashBalance < 0">−</span>₹<span [countUp]="summary.cashBalance" [countUpDecimals]="0"></span>
              </p>
              <p class="text-sm opacity-90">
                Net worth <span class="font-semibold">{{ summary.netWorth < 0 ? '−' : '' }}₹<span [countUp]="summary.netWorth" [countUpDecimals]="0"></span></span>
              </p>

              <div class="grid grid-cols-3 gap-2 mt-5">
                <a routerLink="/portfolio" class="hero-chip p-3 block">
                  <p class="text-[11px] opacity-85">Invested</p>
                  <p class="money font-semibold text-[15px] truncate">₹{{ fmtShort(summary.portfolioValue) }}</p>
                </a>
                <a routerLink="/loans" class="hero-chip p-3 block">
                  <p class="text-[11px] opacity-85">Owed to you</p>
                  <p class="money font-semibold text-[15px] truncate">₹{{ fmtShort(summary.owedToYou) }}</p>
                </a>
                <a routerLink="/loans" class="hero-chip p-3 block">
                  <p class="text-[11px] opacity-85">You owe</p>
                  <p class="money font-semibold text-[15px] truncate">₹{{ fmtShort(summary.youOwe) }}</p>
                </a>
              </div>
            </div>
          </section>

          <!-- Quick actions -->
          <section class="grid grid-cols-4 gap-2 animate-pop" style="animation-delay: 80ms" aria-label="Quick add">
            <button *ngFor="let a of quickActions; let i = index"
                    class="group glass !rounded-[20px] py-3 flex flex-col items-center gap-1.5 animate-fade-up
                           transition-all duration-300 ease-spring hover:-translate-y-1 active:scale-95"
                    [style.animationDelay.ms]="100 + i * 50" (click)="quickAdd.open({ kind: a.kind })">
              <span class="icon-tile !w-10 !h-10 !rounded-full text-white text-base shadow-md transition-transform duration-300 ease-spring group-hover:scale-110 group-hover:rotate-6"
                    [style.background]="a.color">
                <i class="fas" [class]="a.icon"></i>
              </span>
              <span class="text-[12px] font-semibold">{{ a.label }}</span>
            </button>
          </section>

          <!-- Activity -->
          <section class="animate-pop" style="animation-delay: 120ms">
            <div class="flex items-center justify-between mb-2 px-1">
              <h2 class="section-title !mb-0">Activity</h2>
              <span class="caption">Tap to edit</span>
            </div>

            <div *ngIf="loading" class="list-group">
              <div *ngFor="let i of [1,2,3,4]" class="list-row">
                <div class="icon-tile animate-pulse" style="background: var(--fill-2)"></div>
                <div class="flex-1 space-y-2">
                  <div class="h-3 w-28 rounded animate-pulse" style="background: var(--fill-2)"></div>
                  <div class="h-3 w-16 rounded animate-pulse" style="background: var(--fill)"></div>
                </div>
              </div>
            </div>

            <ng-container *ngIf="!loading">
              <div *ngFor="let g of dayGroups" class="mb-3">
                <div class="list-header !pt-2">
                  <span>{{ g.label }}</span>
                  <span class="money normal-case tracking-normal" [class]="g.closing < 0 ? 'text-neg' : ''">
                    {{ g.closing < 0 ? '−' : '' }}₹{{ fmt(Math.abs(g.closing)) }}
                  </span>
                </div>
                <div class="list-group">
                  <button *ngFor="let t of g.items; let i = index; trackBy: trackById"
                          class="list-row animate-fade-up active:scale-[0.99] transition-transform"
                          [style.animationDelay.ms]="Math.min(i, 8) * 40" (click)="quickAdd.edit(t)">
                    <span class="icon-tile" [style.background]="meta(t).tint">{{ meta(t).emoji }}</span>
                    <span class="flex-1 min-w-0">
                      <span class="block font-medium truncate">{{ title(t) }}</span>
                      <span class="block caption truncate">
                        <span *ngIf="t.type === 'Borrowed'" class="badge mr-1" [class]="loanBadge(t).cls">{{ loanBadge(t).label }}</span>
                        {{ t.note || subtitle(t) }}
                      </span>
                    </span>
                    <span class="money font-semibold flex-none" [class]="isMoneyIn(t) ? 'text-pos' : ''">
                      {{ isMoneyIn(t) ? '+' : '−' }}₹{{ fmt(t.amount) }}
                    </span>
                  </button>
                </div>
              </div>

              <button *ngIf="transactions.length > shown" class="btn btn-tinted btn-block" (click)="shown = shown + pageSize">
                Show more
              </button>

              <!-- Empty -->
              <div *ngIf="transactions.length === 0" class="glass p-8 text-center">
                <div class="text-5xl mb-3">✨</div>
                <p class="font-semibold mb-1">Start tracking</p>
                <p class="caption mb-4">Tap + or try typing "250 coffee" in Quick Add.</p>
                <button class="btn btn-primary btn-sm" (click)="quickAdd.open()"><i class="fas fa-plus"></i> Add first entry</button>
              </div>
            </ng-container>
          </section>
        </div>

        <!-- Side column: this month -->
        <aside class="space-y-5 lg:sticky lg:top-4 animate-pop" style="animation-delay: 160ms">
          <section class="glass p-5">
            <div class="flex items-center justify-between mb-4">
              <h2 class="section-title !mb-0">{{ monthLabel }}</h2>
              <span *ngIf="spendChange !== null" class="badge" [class]="spendChange > 0 ? 'badge-red' : 'badge-green'"
                    [title]="'Spending compared with the same days last month'">
                <i class="fas" [class]="spendChange > 0 ? 'fa-arrow-trend-up' : 'fa-arrow-trend-down'"></i>
                {{ Math.abs(spendChange) }}%
              </span>
            </div>

            <div class="grid grid-cols-3 gap-2 mb-4">
              <button class="text-left rounded-2xl p-3" style="background: rgba(255,59,48,.08)" (click)="openExpensesModal()">
                <p class="caption">Spent</p>
                <p class="money font-bold text-neg truncate">₹{{ fmtShort(month.expense) }}</p>
              </button>
              <button class="text-left rounded-2xl p-3" style="background: rgba(52,199,89,.1)" (click)="openIncomeModal()">
                <p class="caption">Earned</p>
                <p class="money font-bold text-pos truncate">₹{{ fmtShort(month.income) }}</p>
              </button>
              <div class="rounded-2xl p-3" style="background: rgba(0,122,255,.08)">
                <p class="caption">Saved</p>
                <p class="money font-bold truncate" [class]="month.saved < 0 ? 'text-neg' : ''">
                  {{ month.saved < 0 ? '−' : '' }}₹{{ fmtShort(Math.abs(month.saved)) }}
                </p>
              </div>
            </div>

            <div *ngIf="month.income > 0" class="mb-4">
              <div class="flex justify-between caption mb-1">
                <span>Savings rate</span><span class="font-semibold" [class]="savingsRate < 0 ? 'text-neg' : 'text-pos'">{{ savingsRate }}%</span>
              </div>
              <div class="progress"><span [style.width.%]="Math.max(0, Math.min(100, savingsRate))"></span></div>
            </div>

            <p class="list-header !px-0 !pt-0">Top spending</p>
            <div *ngIf="topCategories.length === 0" class="caption">No expenses yet this month.</div>
            <div *ngFor="let c of topCategories" class="flex items-center gap-3 py-1.5">
              <span class="icon-tile !w-9 !h-9 !text-base" [style.background]="c.tint">{{ c.emoji }}</span>
              <div class="flex-1 min-w-0">
                <div class="flex justify-between text-sm">
                  <span class="font-medium truncate">{{ c.label }}</span>
                  <span class="money font-semibold">₹{{ fmt(c.amount) }}</span>
                </div>
                <div class="progress mt-1 !h-[5px]">
                  <span [style.width.%]="c.percent" style="background: linear-gradient(90deg, #ff9500, #ff2d55)"></span>
                </div>
              </div>
            </div>

            <p *ngIf="dailyAverage > 0" class="footnote mt-3">
              Averaging ₹{{ fmt(dailyAverage) }}/day · on track for ₹{{ fmtShort(projected) }} this month
            </p>
          </section>

          <!-- EMI loans -->
          <a routerLink="/emi-loans" class="group block relative overflow-hidden rounded-[26px] p-5 text-white
                    bg-gradient-to-br from-slate-800 via-indigo-900 to-violet-800 shadow-xl shadow-indigo-900/20
                    transition-all duration-500 ease-spring hover:-translate-y-1 active:scale-[0.98]">
            <span class="absolute -right-10 -top-12 h-36 w-36 rounded-full bg-white/10 transition-transform duration-700 group-hover:scale-125"></span>
            <div class="relative flex items-center justify-between mb-3">
              <p class="text-sm font-semibold"><span class="mr-1">🏦</span>EMI loans</p>
              <i class="fas fa-chevron-right text-xs opacity-70 transition-transform group-hover:translate-x-1"></i>
            </div>
            <ng-container *ngIf="emi.count > 0; else noEmi">
              <p class="relative text-xs opacity-75">Outstanding</p>
              <p class="relative money text-[28px] font-bold leading-tight">₹<span [countUp]="emi.outstanding" [countUpDecimals]="0"></span></p>
              <div class="relative mt-3 h-1.5 rounded-full bg-white/20 overflow-hidden">
                <span class="block h-full rounded-full bg-gradient-to-r from-emerald-300 to-teal-200 transition-all duration-1000" [style.width.%]="emi.repaidPercent"></span>
              </div>
              <p class="relative text-[11px] opacity-75 mt-1">{{ emi.repaidPercent }}% repaid · ₹{{ fmtShort(emi.monthly) }}/month</p>
              <div *ngIf="emi.next" class="relative mt-3 flex items-center justify-between rounded-2xl bg-white/10 px-3 py-2 text-xs">
                <span class="truncate">Next: {{ emi.next.name }}</span>
                <span class="font-semibold shrink-0 ml-2" [class.text-rose-300]="emi.next.overdue">
                  ₹{{ fmtShort(emi.next.amount) }} · {{ emi.next.due | date:'d MMM':'UTC' }}
                </span>
              </div>
            </ng-container>
            <ng-template #noEmi>
              <p class="relative text-sm opacity-85">Track a home, car or personal loan — see your EMI, end date and how much a prepayment saves.</p>
              <span class="relative inline-flex items-center gap-1 mt-3 text-xs font-semibold bg-white/15 rounded-full px-3 py-1.5">
                <i class="fas fa-calculator"></i> Open EMI calculator
              </span>
            </ng-template>
          </a>
        </aside>
      </div>

      <p class="footnote text-center mt-8">
        © 2026 Money Manager · Developed by
        <a href="https://amnnrajbhar.github.io/info/" target="_blank" rel="noopener" style="color: var(--ios-blue)">Aman Rajbhar</a>
      </p>
    </main>
  `
})
export class DashboardComponent implements OnInit, OnDestroy {
  transactions: Transaction[] = [];
  summary: MoneySummary = summarize([]);
  openingBalance = 0;
  portfolioValue = 0;
  loading = true;
  Math = Math;

  readonly pageSize = PAGE_SIZE;
  shown = PAGE_SIZE;

  month = { income: 0, expense: 0, saved: 0 };
  topCategories: CategorySpend[] = [];
  spendChange: number | null = null;
  dailyAverage = 0;
  projected = 0;

  readonly quickActions: { kind: EntryKind; label: string; icon: string; color: string }[] = [
    { kind: 'expense', label: 'Spend', icon: 'fa-minus', color: 'linear-gradient(135deg,#ff6961,#ff3b30)' },
    { kind: 'income', label: 'Earn', icon: 'fa-plus', color: 'linear-gradient(135deg,#4cd964,#28a745)' },
    { kind: 'lent', label: 'Lend', icon: 'fa-arrow-up-long', color: 'linear-gradient(135deg,#ffb340,#ff9500)' },
    { kind: 'borrowed', label: 'Borrow', icon: 'fa-arrow-down-long', color: 'linear-gradient(135deg,#40a9ff,#007aff)' }
  ];

  emi = { count: 0, outstanding: 0, monthly: 0, principal: 0, repaidPercent: 0, next: null as null | { name: string; amount: number; due: Date; overdue: boolean } };

  private peopleById = new Map<string, Person>();
  private closingByDay = new Map<string, number>();
  private sub?: Subscription;

  constructor(
    private authService: AuthService,
    private transactionService: TransactionService,
    private portfolioService: PortfolioService,
    private peopleService: PeopleService,
    private userBalanceService: UserBalanceService,
    private router: Router,
    private dialog: MatDialog,
    private toastService: ToastService,
    private seoService: SeoService,
    private emiLoanService: EmiLoanService,
    public quickAdd: QuickAddService
  ) {}

  ngOnInit(): void {
    this.seoService.updateMetaTags({
      title: 'Dashboard - Money Manager App',
      description: 'Manage your finances with our comprehensive dashboard. Track expenses, monitor income, view portfolio performance, and control your budget in real-time.',
      url: 'https://moneymanager-jade.vercel.app/dashboard'
    });
    this.loadData();
    this.sub = this.quickAdd.changed$.subscribe(() => this.loadData());
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  // ---------- Header ----------

  get greeting(): string {
    const h = new Date().getHours();
    if (h < 5) return 'Good night';
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  }

  get todayLabel(): string {
    return new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  }

  get monthLabel(): string {
    return new Date().toLocaleDateString('en-IN', { month: 'long' });
  }

  get savingsRate(): number {
    return this.month.income > 0 ? Math.round((this.month.saved / this.month.income) * 100) : 0;
  }

  // ---------- Data ----------

  /** Loads everything together, then calculates once, so no number is computed from half-loaded data. */
  loadData(): void {
    forkJoin({
      transactions: this.transactionService.getTransactions(),
      balance: this.userBalanceService.getOpeningBalance().pipe(
        catchError(err => { console.error('Error loading opening balance:', err); return of({ openingBalance: 0 }); })
      ),
      portfolio: this.portfolioService.getPortfolioItems().pipe(
        catchError(err => { console.error('Error loading portfolio:', err); return of([] as Portfolio[]); })
      ),
      people: this.peopleService.getPeople().pipe(catchError(() => of([] as Person[]))),
      emiLoans: this.emiLoanService.list().pipe(catchError(() => of([] as EmiLoan[])))
    }).subscribe({
      next: ({ transactions, balance, portfolio, people, emiLoans }) => {
        this.emi = this.summarizeEmi(emiLoans);
        this.transactions = transactions;
        this.openingBalance = balance.openingBalance || 0;
        this.portfolioValue = portfolioStats(portfolio).value;
        this.peopleById = new Map(people.filter(p => p._id).map(p => [p._id!, p]));
        this.recalculate();
        this.loading = false;
      },
      error: (err) => {
        console.error('Error loading transactions:', err);
        this.loading = false;
        this.toastService.show('Could not load your data');
      }
    });
  }

  private summarizeEmi(loans: EmiLoan[]) {
    const open = loans.map(l => ({ l, s: summarizeLoan(l) })).filter(x => !x.s.closed);
    const outstanding = round2(open.reduce((t, x) => t + x.s.state.balance, 0));
    const principal = open.reduce((t, x) => t + x.l.principal, 0);
    const soonest = [...open].sort((a, b) => a.s.nextDue!.getTime() - b.s.nextDue!.getTime())[0];
    return {
      count: open.length,
      outstanding,
      monthly: round2(open.reduce((t, x) => t + x.s.state.emi, 0)),
      principal,
      repaidPercent: principal > 0 ? Math.round(((principal - outstanding) / principal) * 100) : 0,
      next: soonest ? { name: soonest.l.name, amount: soonest.s.nextEmi, due: soonest.s.nextDue!, overdue: soonest.s.overdueBy > 0 } : null
    };
  }

  recalculate(): void {
    this.summary = summarize(this.transactions, this.openingBalance, this.portfolioValue, this.emi.outstanding);
    this.closingByDay = dailyClosingBalances(this.transactions, this.openingBalance);
    this.calculateMonth();
  }

  private calculateMonth(): void {
    const today = todayLocalISO();
    const monthKey = today.slice(0, 7);
    const dayOfMonth = Number(today.slice(8, 10));

    const inMonth = this.transactions.filter(t => transactionDay(t).startsWith(monthKey));
    const income = round2(inMonth.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0));
    const expenses = inMonth.filter(t => t.type === 'expense');
    const expense = round2(expenses.reduce((s, t) => s + t.amount, 0));
    this.month = { income, expense, saved: round2(income - expense) };

    const byCat = new Map<string, number>();
    for (const t of expenses) byCat.set(t.category, (byCat.get(t.category) || 0) + t.amount);
    const max = Math.max(0, ...byCat.values());
    this.topCategories = [...byCat.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, amount]) => {
        const m = categoryMeta(name, 'expense');
        return { name, label: m.label, emoji: m.emoji, tint: m.tint, amount: round2(amount), percent: max ? (amount / max) * 100 : 0 };
      });

    // Compare with the same days of last month (1st .. today's date)
    const now = new Date();
    const lastMonth = localDay(new Date(now.getFullYear(), now.getMonth() - 1, 1)).slice(0, 7);
    const lastSpend = this.transactions
      .filter(t => t.type === 'expense')
      .filter(t => {
        const d = transactionDay(t);
        return d.startsWith(lastMonth) && Number(d.slice(8, 10)) <= dayOfMonth;
      })
      .reduce((s, t) => s + t.amount, 0);
    this.spendChange = lastSpend > 0 ? Math.round(((expense - lastSpend) / lastSpend) * 100) : null;

    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    this.dailyAverage = dayOfMonth > 0 ? Math.round(expense / dayOfMonth) : 0;
    this.projected = Math.round((expense / Math.max(1, dayOfMonth)) * daysInMonth);
  }

  get dayGroups(): DayGroup[] {
    const today = todayLocalISO();
    const y = new Date(); y.setDate(y.getDate() - 1);
    const yesterday = localDay(y);

    const groups: DayGroup[] = [];
    for (const t of this.transactions.slice(0, this.shown)) {
      const day = transactionDay(t);
      let g = groups[groups.length - 1];
      if (!g || g.day !== day) {
        const label = day === today ? 'Today' : day === yesterday ? 'Yesterday'
          : new Date(day + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
        g = { day, label, closing: this.closingByDay.get(day) ?? this.openingBalance, items: [] };
        groups.push(g);
      }
      g.items.push(t);
    }
    return groups;
  }

  // ---------- Row helpers ----------

  trackById(_: number, t: Transaction): string | undefined { return t._id; }

  meta(t: Transaction) { return categoryMeta(t.category, t.type); }

  title(t: Transaction): string {
    if (t.type !== 'Borrowed') return this.meta(t).label;
    const name = (t.person && this.peopleById.get(t.person)?.name) || 'someone';
    return t.category === 'Lent Money' ? `Lent to ${name}` : `Borrowed from ${name}`;
  }

  subtitle(t: Transaction): string {
    return t.type === 'income' ? 'Income' : t.type === 'expense' ? 'Expense' : '';
  }

  isMoneyIn(t: Transaction): boolean {
    return cashEffect(t) > 0;
  }

  loanBadge(t: Transaction): { label: string; cls: string } {
    switch (loanStatus(t)) {
      case 'settled': return { label: 'Settled', cls: 'badge-gray' };
      case 'partial': return { label: `₹${this.fmt(outstandingAmount(t))} left`, cls: 'badge-blue' };
      default: return { label: 'Pending', cls: 'badge-orange' };
    }
  }

  fmt(amount: number): string {
    return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(amount);
  }

  /** Compact Indian format for small tiles: 1.2L, 45.5K. */
  fmtShort(amount: number): string {
    const a = Math.abs(amount);
    if (a >= 1e7) return `${round2(amount / 1e7)}Cr`;
    if (a >= 1e5) return `${round2(amount / 1e5)}L`;
    if (a >= 1e4) return `${round2(amount / 1e3)}K`;
    return this.fmt(amount);
  }

  // ---------- Actions ----------

  /** User types the cash they really have; we store the matching opening balance. */
  editCashBalance(): void {
    const input = prompt('How much cash/bank money do you have right now?', String(this.summary.cashBalance));
    if (input === null) return;
    const actual = Number(input.replace(/,/g, '').trim());
    if (input.trim() === '' || !Number.isFinite(actual)) {
      this.toastService.show('Please enter a valid number');
      return;
    }
    const opening = openingBalanceFor(actual, this.transactions);
    this.userBalanceService.updateOpeningBalance(opening).subscribe({
      next: (res) => {
        this.openingBalance = res.openingBalance;
        this.recalculate();
        this.toastService.show('Balance updated');
      },
      error: (err) => {
        console.error('Error updating balance:', err);
        this.toastService.show('Failed to update balance');
      }
    });
  }

  openExpensesModal(): void {
    this.dialog.open(TransactionListModalComponent, {
      data: { kind: 'expense', transactions: this.transactions.filter(t => t.type === 'expense') },
      width: '95%', maxWidth: '560px', maxHeight: '88vh', panelClass: 'custom-dialog-container'
    });
  }

  openIncomeModal(): void {
    this.dialog.open(TransactionListModalComponent, {
      data: { kind: 'income', transactions: this.transactions.filter(t => t.type === 'income') },
      width: '95%', maxWidth: '560px', maxHeight: '88vh', panelClass: 'custom-dialog-container'
    });
  }

  openPdfExportModal(): void {
    if (this.transactions.length === 0) {
      this.toastService.show('No transactions to export');
      return;
    }
    this.dialog.open(PdfExportModalComponent, {
      width: '95%', maxWidth: '500px', panelClass: 'custom-dialog-container'
    });
  }

  logout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
