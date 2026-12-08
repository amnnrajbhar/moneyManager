import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin, Subscription } from 'rxjs';
import { TransactionService, Transaction } from '../services/transaction.service';
import { PeopleService, Person } from '../services/people.service';
import { ToastService } from '../services/toast.service';
import { QuickAddService } from '../services/quick-add.service';
import { SeoService } from '../services/seo.service';
import {
  loansByPerson, loanDirection, loanStatus, LoanStatus, repaidAmount, outstandingAmount,
  loanRepayments, RepaymentEntry, todayLocalISO, round2, transactionDay
} from '../services/money-calc';
import { avatarColor, initials } from '../services/categories';
import { SegmentedComponent, SegmentOption } from './segmented.component';
import { CountUpDirective } from './count-up.directive';
import { I18nService } from '../services/i18n.service';
import { I18N_PIPES } from '../services/i18n.pipes';

type Filter = 'active' | 'owesMe' | 'iOwe' | 'settled';

interface PersonView {
  key: string;
  personId: string | null;
  name: string;
  relation: string;
  mobile: string;
  owedToYou: number;
  youOwe: number;
  net: number;
  loans: Transaction[];
  /** % of all money in this relationship that has been paid back. */
  repaidPercent: number;
  /** Days since the oldest still-open loan; null if nothing open. */
  openDays: number | null;
  lastActivity: string;
}

/** Loans are "overdue" (gently flagged) after this many days. */
const OVERDUE_DAYS = 30;

@Component({
  selector: 'app-loans',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SegmentedComponent, CountUpDirective, ...I18N_PIPES],
  template: `
    <main class="page page-narrow">
      <!-- Header -->
      <header class="flex items-end justify-between mb-5 animate-pop">
        <div>
          <a routerLink="/emi-loans" class="text-sm font-medium text-blue-600">{{ 'Bank loans & EMIs' | t }} <i class="fas fa-chevron-right text-[10px]"></i></a>
          <h1 class="large-title">{{ 'Loans' | t }}</h1>
        </div>
        <div class="flex gap-2">
          <button class="icon-btn" (click)="quickAdd.open({ kind: 'lent' })" [attr.aria-label]="'New loan' | t" [title]="'New loan' | t">
            <i class="fas fa-plus"></i>
          </button>
        </div>
      </header>

      <!-- Summary -->
      <section class="grid grid-cols-2 gap-3 mb-3 animate-pop" style="animation-delay: 40ms">
        <button class="glass p-4 text-left transition-all duration-300 ease-spring hover:-translate-y-0.5 active:scale-[0.97]"
                [class.ring-2]="filter === 'owesMe'" [class.ring-green-400]="filter === 'owesMe'"
                (click)="filter = 'owesMe'" [attr.aria-pressed]="filter === 'owesMe'">
          <span class="icon-tile mb-3" style="background: rgba(52,199,89,.16); color: var(--text-green)">
            <i class="fas fa-arrow-down-long text-base"></i>
          </span>
          <p class="caption">{{ 'Owed to you' | t }}</p>
          <p class="money text-[26px] font-bold text-pos leading-tight">₹<span [countUp]="totals.owedToYou"></span></p>
          <p class="footnote mt-1">{{ i18n.plural(countOwesMe, '{n} person', '{n} people') }}</p>
        </button>
        <button class="glass p-4 text-left transition-all duration-300 ease-spring hover:-translate-y-0.5 active:scale-[0.97]"
                [class.ring-2]="filter === 'iOwe'" [class.ring-red-400]="filter === 'iOwe'"
                (click)="filter = 'iOwe'" [attr.aria-pressed]="filter === 'iOwe'">
          <span class="icon-tile mb-3" style="background: rgba(255,59,48,.13); color: var(--text-red)">
            <i class="fas fa-arrow-up-long text-base"></i>
          </span>
          <p class="caption">{{ 'You owe' | t }}</p>
          <p class="money text-[26px] font-bold text-neg leading-tight">₹<span [countUp]="totals.youOwe"></span></p>
          <p class="footnote mt-1">{{ i18n.plural(countIOwe, '{n} person', '{n} people') }}</p>
        </button>
      </section>

      <div *ngIf="totals.owedToYou > 0 || totals.youOwe > 0" class="glass px-4 py-3 mb-5 flex items-center justify-between animate-pop" style="animation-delay: 80ms">
        <span class="caption">{{ 'Net position' | t }}</span>
        <span class="money font-semibold" [class]="netAll >= 0 ? 'text-pos' : 'text-neg'">
          {{ netAll >= 0 ? '+' : '−' }}₹{{ fmt(Math.abs(netAll)) }}
          <span class="caption font-normal">{{ (netAll >= 0 ? 'in your favour' : 'you owe overall') | t }}</span>
        </span>
      </div>

      <!-- Filter + search -->
      <app-segmented class="block mb-3" [options]="filters" [value]="filter" (valueChange)="filter = $event"
                     [label]="'Filter loans' | t"></app-segmented>
      <div class="search mb-4">
        <i class="fas fa-magnifying-glass"></i>
        <input class="field" [(ngModel)]="query" [placeholder]="'Search people' | t" [attr.aria-label]="'Search people' | t" />
      </div>

      <!-- Loading skeleton -->
      <div *ngIf="loading" class="list-group">
        <div *ngFor="let i of [1,2,3]" class="list-row">
          <div class="avatar animate-pulse" style="background: var(--fill-2)"></div>
          <div class="flex-1 space-y-2">
            <div class="h-3 w-32 rounded animate-pulse" style="background: var(--fill-2)"></div>
            <div class="h-3 w-20 rounded animate-pulse" style="background: var(--fill)"></div>
          </div>
        </div>
      </div>

      <!-- People -->
      <div *ngIf="!loading && visible.length > 0" class="list-group">
        <ng-container *ngFor="let p of visible; let i = index; trackBy: trackByKey">
          <button class="list-row animate-fade-up active:scale-[0.99] transition-transform" [style.animationDelay.ms]="Math.min(i, 10) * 45"
                  (click)="toggle(p.key)" [attr.aria-expanded]="expanded === p.key">
            <!-- avatar with repaid ring -->
            <span class="rounded-full p-[3px] flex-none"
                  [style.background]="'conic-gradient(var(--ios-green) ' + p.repaidPercent + '%, var(--fill-2) 0)'"
                  [attr.title]="'{p}% paid back' | t:{ p: fmt(p.repaidPercent) }">
              <span class="avatar border-2 border-white" [style.background]="color(p.name)">{{ initialsOf(p.name) }}</span>
            </span>
            <span class="flex-1 min-w-0">
              <span class="flex items-center gap-1.5 min-w-0">
                <span class="font-semibold truncate">{{ p.name }}</span>
                <span *ngIf="p.openDays !== null && p.openDays >= overdueDays" class="badge badge-orange flex-none"
                      [title]="'Open for {n} days' | t:{ n: fmt(p.openDays) }">
                  <i class="fas fa-clock text-[9px]"></i>{{ daysLabel(p.openDays) }}
                </span>
              </span>
              <span class="block caption truncate">
                {{ p.relation | t }} · {{ i18n.plural(p.loans.length, '{n} loan', '{n} loans') }}
              </span>
            </span>
            <span class="text-right flex-none">
              <span class="block money font-semibold" [class]="p.net > 0 ? 'text-pos' : (p.net < 0 ? 'text-neg' : 'text-muted')">
                ₹{{ fmt(Math.abs(p.net)) }}
              </span>
              <span class="block footnote">{{ (p.net > 0 ? 'owes you' : (p.net < 0 ? 'you owe' : 'settled')) | t }}</span>
            </span>
            <i class="fas fa-chevron-right text-xs transition-transform" style="color: var(--label-3)"
               [style.transform]="expanded === p.key ? 'rotate(90deg)' : 'none'"></i>
          </button>

          <!-- Detail -->
          <div *ngIf="expanded === p.key" class="px-4 pb-4 pt-1 animate-pop bg-white/40" >
            <!-- Quick actions -->
            <div class="grid grid-cols-4 gap-2 mb-3">
              <button class="flex flex-col items-center gap-1 py-2 rounded-2xl bg-white/70"
                      [disabled]="!(p.mobile && p.net > 0)" [class.opacity-40]="!(p.mobile && p.net > 0)"
                      (click)="remind(p)" [title]="'Send WhatsApp reminder' | t">
                <i class="fab fa-whatsapp text-lg" style="color: #25d366"></i><span class="text-[11px] font-medium">{{ 'Remind' | t }}</span>
              </button>
              <a class="flex flex-col items-center gap-1 py-2 rounded-2xl bg-white/70"
                 [attr.href]="p.mobile ? 'tel:' + p.mobile : null" [class.opacity-40]="!p.mobile"
                 [attr.aria-disabled]="!p.mobile" [title]="'Call' | t">
                <i class="fas fa-phone text-lg" style="color: var(--ios-green)"></i><span class="text-[11px] font-medium">{{ 'Call' | t }}</span>
              </a>
              <button class="flex flex-col items-center gap-1 py-2 rounded-2xl bg-white/70"
                      (click)="newLoan(p, 'lent')" [disabled]="!p.personId" [class.opacity-40]="!p.personId">
                <i class="fas fa-arrow-up-long text-lg" style="color: var(--ios-orange)"></i><span class="text-[11px] font-medium">{{ 'Lend' | t }}</span>
              </button>
              <button class="flex flex-col items-center gap-1 py-2 rounded-2xl bg-white/70"
                      (click)="newLoan(p, 'borrowed')" [disabled]="!p.personId" [class.opacity-40]="!p.personId">
                <i class="fas fa-arrow-down-long text-lg" style="color: var(--ios-blue)"></i><span class="text-[11px] font-medium">{{ 'Borrow' | t }}</span>
              </button>
            </div>

            <!-- Loans -->
            <div class="space-y-2">
              <div *ngFor="let t of p.loans" class="glass-strong p-3 !rounded-2xl" [class.opacity-60]="status(t) === 'settled'">
                <div class="flex items-start justify-between gap-3">
                  <div class="min-w-0">
                    <p class="font-semibold text-[15px]">
                      {{ (isLent(t) ? 'You lent' : 'You borrowed') | t }}
                      <span class="badge ml-1" [class]="badgeClass(t)">{{ statusLabel(t) }}</span>
                    </p>
                    <p class="caption">{{ t.date | dt:'dmy' }}<span *ngIf="t.note"> · {{ t.note }}</span></p>
                  </div>
                  <div class="text-right flex-none">
                    <p class="money font-semibold" [class]="isLent(t) ? 'text-pos' : 'text-neg'">₹{{ fmt(t.amount) }}</p>
                    <button class="btn-plain text-xs" style="color: var(--ios-blue)" (click)="quickAdd.edit(t)">{{ 'Edit' | t }}</button>
                  </div>
                </div>

                <ng-container *ngIf="status(t) !== 'pending'">
                  <div class="progress mt-2"><span [style.width.%]="progress(t)"></span></div>
                  <p class="footnote mt-1">{{ '₹{a} back · ₹{b} left' | t:{ a: fmt(repaid(t)), b: fmt(outstanding(t)) } }}</p>
                </ng-container>

                <ul *ngIf="repayments(t).length" class="mt-2 space-y-1">
                  <li *ngFor="let r of repayments(t)" class="flex items-center justify-between text-xs text-muted">
                    <span><i class="fas fa-rotate-left mr-1" style="color: var(--label-3)"></i>
                      ₹{{ fmt(r.amount) }} · {{ r.day | dt:'dm' }}<span *ngIf="r.note"> · {{ r.note }}</span></span>
                    <button *ngIf="r._id" class="px-2" style="color: var(--text-red)" [disabled]="busyId === t._id"
                            (click)="removeRepayment(t, r._id)" [attr.aria-label]="'Remove repayment' | t">
                      <i class="fas fa-xmark"></i>
                    </button>
                  </li>
                </ul>

                <!-- Actions -->
                <div *ngIf="outstanding(t) > 0 && repayFormId !== t._id" class="flex gap-2 mt-3">
                  <button class="btn btn-tinted btn-sm flex-1" (click)="openRepay(t)">{{ 'Record repayment' | t }}</button>
                  <button class="btn btn-tinted-green btn-sm flex-1" [disabled]="busyId === t._id" (click)="payAll(t)">
                    {{ (isLent(t) ? 'Got all back' : 'Paid all back') | t }}
                  </button>
                </div>

                <!-- Repayment form -->
                <form *ngIf="repayFormId === t._id" (ngSubmit)="saveRepay(t)" class="mt-3 grid grid-cols-2 gap-2 animate-pop">
                  <div class="col-span-2 chip-row">
                    <button type="button" class="chip" *ngFor="let q of quickShares(t)" (click)="repayAmount = q.value"
                            [attr.aria-pressed]="repayAmount === q.value">{{ q.label }}</button>
                  </div>
                  <input class="field" name="amount" type="number" step="0.01" min="0.01" inputmode="decimal"
                         [(ngModel)]="repayAmount" [attr.aria-label]="'Amount, max ₹{n}' | t:{ n: fmt(outstanding(t)) }" />
                  <input class="field" name="date" type="date" [(ngModel)]="repayDate" [max]="today" [attr.aria-label]="'Repayment date' | t" />
                  <input class="field col-span-2" name="note" maxlength="200" [(ngModel)]="repayNote" [placeholder]="'Note (e.g. UPI)' | t" />
                  <p *ngIf="repayError" class="col-span-2 text-sm text-neg" role="alert">{{ repayError }}</p>
                  <button type="button" class="btn btn-tinted btn-sm" (click)="repayFormId = null">{{ 'Cancel' | t }}</button>
                  <button type="submit" class="btn btn-primary btn-sm" [disabled]="busyId === t._id">
                    {{ (busyId === t._id ? 'Saving…' : 'Save') | t }}
                  </button>
                </form>
              </div>
            </div>

            <!-- Contact -->
            <div *ngIf="p.personId" class="flex justify-between mt-3">
              <button class="btn-plain btn btn-sm" (click)="editMobile(p)">
                <i class="fas fa-pen text-xs"></i> {{ (p.mobile ? 'Edit number' : 'Add number') | t }}
              </button>
              <button class="btn-plain btn btn-sm" style="color: var(--text-red)" (click)="deletePerson(p)">
                {{ 'Delete contact' | t }}
              </button>
            </div>
          </div>
        </ng-container>
      </div>

      <!-- Empty states -->
      <div *ngIf="!loading && visible.length === 0" class="glass p-8 text-center animate-pop">
        <div class="text-5xl mb-3">{{ query ? '🔍' : (filter === 'settled' ? '🧾' : '🤝') }}</div>
        <p class="font-semibold mb-1">{{ emptyTitle }}</p>
        <p class="caption mb-4">{{ emptyText }}</p>
        <button *ngIf="!query" class="btn btn-primary btn-sm" (click)="quickAdd.open({ kind: 'lent' })">
          <i class="fas fa-plus"></i> {{ 'Add a loan' | t }}
        </button>
      </div>

      <p class="footnote text-center mt-6">{{ 'The ring around each person shows how much has been paid back.' | t }}</p>
    </main>
  `
})
export class LoansComponent implements OnInit, OnDestroy {
  get filters(): SegmentOption<Filter>[] {
    return [
      { id: 'active', label: this.i18n.t('Active') },
      { id: 'owesMe', label: this.i18n.t('Owe me') },
      { id: 'iOwe', label: this.i18n.t('I owe') },
      { id: 'settled', label: this.i18n.t('Settled') }
    ];
  }
  readonly overdueDays = OVERDUE_DAYS;
  Math = Math;

  filter: Filter = 'active';
  query = '';
  loading = true;
  expanded: string | null = null;

  people: PersonView[] = [];
  totals = { owedToYou: 0, youOwe: 0 };

  busyId: string | null = null;
  repayFormId: string | null = null;
  repayAmount: number | null = null;
  repayDate = '';
  repayNote = '';
  repayError = '';
  today = todayLocalISO();

  private sub?: Subscription;

  constructor(
    private transactionService: TransactionService,
    private peopleService: PeopleService,
    private toast: ToastService,
    public quickAdd: QuickAddService,
    private seo: SeoService,
    public i18n: I18nService
  ) {}

  ngOnInit(): void {
    this.seo.updateMetaTags({
      title: 'Loans - Money Manager App',
      description: 'Track money you lent and borrowed, record repayments and send reminders.',
      url: 'https://moneymanager-jade.vercel.app/loans'
    });
    this.load();
    this.sub = this.quickAdd.changed$.subscribe(() => this.load());
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  // ---------- Data ----------

  load(): void {
    forkJoin({
      transactions: this.transactionService.getTransactions(),
      people: this.peopleService.getPeople()
    }).subscribe({
      next: ({ transactions, people }) => {
        this.build(transactions.filter(t => t.type === 'Borrowed'), people);
        this.loading = false;
      },
      error: err => {
        console.error('Error loading loans:', err);
        this.loading = false;
        this.toast.show(this.i18n.t('Could not load loans'));
      }
    });
  }

  private build(loans: Transaction[], people: Person[]): void {
    const byId = new Map(people.map(p => [p._id, p]));
    const today = todayLocalISO();

    this.people = loansByPerson(loans).map(g => {
      const person = g.personId ? byId.get(g.personId) : undefined;
      const sorted = [...g.transactions].sort((a, b) =>
        Number(outstandingAmount(a) === 0) - Number(outstandingAmount(b) === 0) || b.date.localeCompare(a.date));
      const total = g.transactions.reduce((s, t) => s + t.amount, 0);
      const repaid = g.transactions.reduce((s, t) => s + repaidAmount(t), 0);
      const open = g.transactions.filter(t => outstandingAmount(t) > 0).map(t => transactionDay(t)).sort();
      const days = open.length ? Math.max(0, Math.round((Date.parse(today) - Date.parse(open[0])) / 86_400_000)) : null;
      const lastActivity = g.transactions
        .flatMap(t => [transactionDay(t), ...loanRepayments(t).map(r => r.day)])
        .sort().pop() || '';
      return {
        key: g.personId || 'unknown',
        personId: g.personId,
        name: person?.name || this.i18n.t('Unknown person'),
        relation: person?.relation || (g.personId ? 'Deleted contact' : 'No contact'),
        mobile: person?.mobile || '',
        owedToYou: g.owedToYou,
        youOwe: g.youOwe,
        net: g.net,
        loans: sorted,
        repaidPercent: total > 0 ? Math.round((repaid / total) * 100) : 0,
        openDays: days,
        lastActivity
      };
    });

    this.totals = {
      owedToYou: round2(this.people.reduce((s, p) => s + p.owedToYou, 0)),
      youOwe: round2(this.people.reduce((s, p) => s + p.youOwe, 0))
    };
  }

  // ---------- View ----------

  get visible(): PersonView[] {
    const q = this.query.trim().toLowerCase();
    return this.people
      .filter(p => {
        const active = p.owedToYou > 0 || p.youOwe > 0;
        switch (this.filter) {
          case 'active': return active;
          case 'owesMe': return p.net > 0;
          case 'iOwe': return p.net < 0;
          case 'settled': return !active;
        }
      })
      .filter(p => !q || p.name.toLowerCase().includes(q) || p.relation.toLowerCase().includes(q))
      .sort((a, b) => this.filter === 'settled'
        ? b.lastActivity.localeCompare(a.lastActivity)
        : Math.abs(b.net) - Math.abs(a.net));
  }

  get netAll(): number { return round2(this.totals.owedToYou - this.totals.youOwe); }
  get countOwesMe(): number { return this.people.filter(p => p.net > 0).length; }
  get countIOwe(): number { return this.people.filter(p => p.net < 0).length; }

  get emptyTitle(): string {
    if (this.query) return this.i18n.t('No matches');
    return this.i18n.t({ active: 'All clear', owesMe: 'Nobody owes you', iOwe: 'You owe nobody', settled: 'Nothing settled yet' }[this.filter]);
  }

  get emptyText(): string {
    if (this.query) return this.i18n.t('No one called "{q}".', { q: this.query });
    return this.filter === 'settled'
      ? this.i18n.t('Fully paid-back loans will show up here.')
      : this.i18n.t('Record money you lend or borrow, and track it as it comes back.');
  }

  toggle(key: string): void {
    this.expanded = this.expanded === key ? null : key;
    this.repayFormId = null;
  }

  trackByKey(_: number, p: PersonView): string { return p.key; }
  fmt(n: number): string { return this.i18n.num(n, 2); }
  color(name: string): string { return avatarColor(name); }
  initialsOf(name: string): string { return initials(name); }

  daysLabel(days: number): string {
    if (days === 0) return 'today';
    if (days < 60) return this.i18n.t('{n}d', { n: this.fmt(days) });
    return this.i18n.t('{n}mo', { n: this.fmt(Math.round(days / 30)) });
  }

  isLent(t: Transaction): boolean { return loanDirection(t) === 'lent'; }
  status(t: Transaction): LoanStatus { return loanStatus(t); }
  repaid(t: Transaction): number { return repaidAmount(t); }
  outstanding(t: Transaction): number { return outstandingAmount(t); }
  repayments(t: Transaction): RepaymentEntry[] { return loanRepayments(t); }
  progress(t: Transaction): number { return t.amount > 0 ? Math.min(100, (repaidAmount(t) / t.amount) * 100) : 0; }

  statusLabel(t: Transaction): string {
    return this.i18n.t({ pending: 'Pending', partial: 'Part paid', settled: 'Settled' }[loanStatus(t)]);
  }

  badgeClass(t: Transaction): string {
    return { pending: 'badge-orange', partial: 'badge-blue', settled: 'badge-gray' }[loanStatus(t)];
  }

  /** One-tap amounts for the repayment form. */
  quickShares(t: Transaction): { label: string; value: number }[] {
    const left = outstandingAmount(t);
    const half = round2(left / 2);
    const shares = [{ label: this.i18n.t('All ₹{n}', { n: this.fmt(left) }), value: left }];
    if (half >= 1 && half !== left) shares.push({ label: this.i18n.t('Half ₹{n}', { n: this.fmt(half) }), value: half });
    for (const v of [100, 500, 1000, 5000]) {
      if (v < left && v !== half) shares.push({ label: `₹${this.fmt(v)}`, value: v });
    }
    return shares;
  }

  // ---------- Actions ----------

  newLoan(p: PersonView, kind: 'lent' | 'borrowed'): void {
    if (p.personId) this.quickAdd.open({ kind, personId: p.personId });
  }

  openRepay(t: Transaction): void {
    this.repayFormId = t._id ?? null;
    this.repayAmount = outstandingAmount(t);
    this.repayDate = todayLocalISO();
    this.repayNote = '';
    this.repayError = '';
  }

  saveRepay(t: Transaction): void {
    const amount = Number(this.repayAmount);
    const left = outstandingAmount(t);
    if (!Number.isFinite(amount) || amount <= 0) { this.repayError = this.i18n.t('Enter an amount greater than 0'); return; }
    if (amount > left) { this.repayError = this.i18n.t('Only ₹{n} is left', { n: this.fmt(left) }); return; }
    if (!this.repayDate) { this.repayError = this.i18n.t('Choose a date'); return; }
    this.submit(t, { amount: round2(amount), date: this.repayDate, note: this.repayNote.trim() });
  }

  payAll(t: Transaction): void {
    this.submit(t, { amount: outstandingAmount(t), date: todayLocalISO() });
  }

  private submit(t: Transaction, body: { amount: number; date: string; note?: string }): void {
    if (!t._id) return;
    this.busyId = t._id;
    this.transactionService.addRepayment(t._id, body).subscribe({
      next: updated => {
        this.busyId = null;
        this.repayFormId = null;
        this.toast.show(outstandingAmount(updated) === 0 ? this.i18n.t('Fully paid back 🎉') : this.i18n.t('₹{n} recorded', { n: this.fmt(body.amount) }));
        this.quickAdd.notifyChanged();
      },
      error: err => {
        this.busyId = null;
        const msg = err.error?.message || this.i18n.t('Could not save repayment');
        if (this.repayFormId === t._id) this.repayError = msg; else this.toast.show(msg);
      }
    });
  }

  removeRepayment(t: Transaction, repaymentId: string): void {
    if (!t._id || !confirm(this.i18n.t('Remove this repayment?'))) return;
    this.busyId = t._id;
    this.transactionService.deleteRepayment(t._id, repaymentId).subscribe({
      next: () => {
        this.busyId = null;
        this.toast.show(this.i18n.t('Repayment removed'));
        this.quickAdd.notifyChanged();
      },
      error: err => {
        this.busyId = null;
        this.toast.show(err.error?.message || this.i18n.t('Could not remove repayment'));
      }
    });
  }

  remind(p: PersonView): void {
    if (!p.mobile || p.net <= 0) return;
    const lines = p.loans
      .filter(t => this.isLent(t) && outstandingAmount(t) > 0)
      .map((t, i) => {
        const left = outstandingAmount(t);
        const back = repaidAmount(t);
        let line = this.i18n.t('{i}. ₹{n} from {date}', { i: this.fmt(i + 1), n: this.fmt(left), date: this.i18n.date(t.date, 'dm') });
        if (back > 0) line += ' ' + this.i18n.t('(₹{a} of ₹{b} already returned)', { a: this.fmt(back), b: this.fmt(t.amount) });
        if (t.note) line += ` – ${t.note}`;
        return line;
      });
    const message = [
      this.i18n.t('Hi {name} 👋', { name: p.name.split(' ')[0] }),
      '',
      this.i18n.t('Just a gentle reminder about the money I lent you — ₹{n} is pending:', { n: this.fmt(p.net) }),
      ...lines,
      '',
      this.i18n.t('Please return it whenever convenient. Thank you! 🙏')
    ].join('\n');
    window.open(`https://wa.me/${this.waNumber(p.mobile)}?text=${encodeURIComponent(message)}`, '_blank');
  }

  /** wa.me needs digits with country code; assume India (+91) for 10-digit numbers. */
  private waNumber(mobile: string): string {
    let digits = mobile.replace(/[^0-9]/g, '').replace(/^0+/, '');
    if (digits.length === 10) digits = '91' + digits;
    return digits;
  }

  editMobile(p: PersonView): void {
    if (!p.personId) return;
    const value = prompt(this.i18n.t('Mobile number for {name}', { name: p.name }), p.mobile);
    if (value === null) return;
    this.peopleService.updatePerson(p.personId, { name: p.name, relation: p.relation, mobile: value.trim() }).subscribe({
      next: () => { this.toast.show(this.i18n.t('Number saved')); this.load(); },
      error: err => this.toast.show(err.error?.message || this.i18n.t('Could not save number'))
    });
  }

  deletePerson(p: PersonView): void {
    if (!p.personId || !confirm(this.i18n.t('Delete {name} from your contacts?', { name: p.name }))) return;
    this.peopleService.deletePerson(p.personId).subscribe({
      next: () => { this.toast.show(this.i18n.t('Contact deleted')); this.load(); },
      error: err => this.toast.show(err.error?.message || this.i18n.t('Could not delete contact'))
    });
  }
}
