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
  imports: [CommonModule, FormsModule, RouterLink, SegmentedComponent, CountUpDirective],
  template: `
    <main class="page page-narrow">
      <!-- Header -->
      <header class="flex items-end justify-between mb-5 animate-pop">
        <div>
          <a routerLink="/emi-loans" class="text-sm font-medium text-blue-600">Bank loans &amp; EMIs <i class="fas fa-chevron-right text-[10px]"></i></a>
          <h1 class="large-title">Loans</h1>
        </div>
        <div class="flex gap-2">
          <button class="icon-btn" (click)="quickAdd.open({ kind: 'lent' })" aria-label="New loan" title="New loan">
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
          <p class="caption">Owed to you</p>
          <p class="money text-[26px] font-bold text-pos leading-tight">₹<span [countUp]="totals.owedToYou"></span></p>
          <p class="footnote mt-1">{{ countOwesMe }} {{ countOwesMe === 1 ? 'person' : 'people' }}</p>
        </button>
        <button class="glass p-4 text-left transition-all duration-300 ease-spring hover:-translate-y-0.5 active:scale-[0.97]"
                [class.ring-2]="filter === 'iOwe'" [class.ring-red-400]="filter === 'iOwe'"
                (click)="filter = 'iOwe'" [attr.aria-pressed]="filter === 'iOwe'">
          <span class="icon-tile mb-3" style="background: rgba(255,59,48,.13); color: var(--text-red)">
            <i class="fas fa-arrow-up-long text-base"></i>
          </span>
          <p class="caption">You owe</p>
          <p class="money text-[26px] font-bold text-neg leading-tight">₹<span [countUp]="totals.youOwe"></span></p>
          <p class="footnote mt-1">{{ countIOwe }} {{ countIOwe === 1 ? 'person' : 'people' }}</p>
        </button>
      </section>

      <div *ngIf="totals.owedToYou > 0 || totals.youOwe > 0" class="glass px-4 py-3 mb-5 flex items-center justify-between animate-pop" style="animation-delay: 80ms">
        <span class="caption">Net position</span>
        <span class="money font-semibold" [class]="netAll >= 0 ? 'text-pos' : 'text-neg'">
          {{ netAll >= 0 ? '+' : '−' }}₹{{ fmt(Math.abs(netAll)) }}
          <span class="caption font-normal">{{ netAll >= 0 ? 'in your favour' : 'you owe overall' }}</span>
        </span>
      </div>

      <!-- Filter + search -->
      <app-segmented class="block mb-3" [options]="filters" [value]="filter" (valueChange)="filter = $event"
                     label="Filter loans"></app-segmented>
      <div class="search mb-4">
        <i class="fas fa-magnifying-glass"></i>
        <input class="field" [(ngModel)]="query" placeholder="Search people" aria-label="Search people" />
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
                  [attr.title]="p.repaidPercent + '% paid back'">
              <span class="avatar border-2 border-white" [style.background]="color(p.name)">{{ initialsOf(p.name) }}</span>
            </span>
            <span class="flex-1 min-w-0">
              <span class="flex items-center gap-1.5 min-w-0">
                <span class="font-semibold truncate">{{ p.name }}</span>
                <span *ngIf="p.openDays !== null && p.openDays >= overdueDays" class="badge badge-orange flex-none"
                      [title]="'Open for ' + p.openDays + ' days'">
                  <i class="fas fa-clock text-[9px]"></i>{{ daysLabel(p.openDays) }}
                </span>
              </span>
              <span class="block caption truncate">
                {{ p.relation }} · {{ p.loans.length }} {{ p.loans.length === 1 ? 'loan' : 'loans' }}
              </span>
            </span>
            <span class="text-right flex-none">
              <span class="block money font-semibold" [class]="p.net > 0 ? 'text-pos' : (p.net < 0 ? 'text-neg' : 'text-muted')">
                ₹{{ fmt(Math.abs(p.net)) }}
              </span>
              <span class="block footnote">{{ p.net > 0 ? 'owes you' : (p.net < 0 ? 'you owe' : 'settled') }}</span>
            </span>
            <i class="fas fa-chevron-right text-xs transition-transform" style="color: var(--label-3)"
               [style.transform]="expanded === p.key ? 'rotate(90deg)' : 'none'"></i>
          </button>

          <!-- Detail -->
          <div *ngIf="expanded === p.key" class="px-4 pb-4 pt-1 animate-pop" style="background: rgba(255,255,255,.35)">
            <!-- Quick actions -->
            <div class="grid grid-cols-4 gap-2 mb-3">
              <button class="flex flex-col items-center gap-1 py-2 rounded-2xl" style="background: rgba(255,255,255,.7)"
                      [disabled]="!(p.mobile && p.net > 0)" [class.opacity-40]="!(p.mobile && p.net > 0)"
                      (click)="remind(p)" title="Send WhatsApp reminder">
                <i class="fab fa-whatsapp text-lg" style="color: #25d366"></i><span class="text-[11px] font-medium">Remind</span>
              </button>
              <a class="flex flex-col items-center gap-1 py-2 rounded-2xl" style="background: rgba(255,255,255,.7)"
                 [attr.href]="p.mobile ? 'tel:' + p.mobile : null" [class.opacity-40]="!p.mobile"
                 [attr.aria-disabled]="!p.mobile" title="Call">
                <i class="fas fa-phone text-lg" style="color: var(--ios-green)"></i><span class="text-[11px] font-medium">Call</span>
              </a>
              <button class="flex flex-col items-center gap-1 py-2 rounded-2xl" style="background: rgba(255,255,255,.7)"
                      (click)="newLoan(p, 'lent')" [disabled]="!p.personId" [class.opacity-40]="!p.personId">
                <i class="fas fa-arrow-up-long text-lg" style="color: var(--ios-orange)"></i><span class="text-[11px] font-medium">Lend</span>
              </button>
              <button class="flex flex-col items-center gap-1 py-2 rounded-2xl" style="background: rgba(255,255,255,.7)"
                      (click)="newLoan(p, 'borrowed')" [disabled]="!p.personId" [class.opacity-40]="!p.personId">
                <i class="fas fa-arrow-down-long text-lg" style="color: var(--ios-blue)"></i><span class="text-[11px] font-medium">Borrow</span>
              </button>
            </div>

            <!-- Loans -->
            <div class="space-y-2">
              <div *ngFor="let t of p.loans" class="glass-strong p-3 !rounded-2xl" [class.opacity-60]="status(t) === 'settled'">
                <div class="flex items-start justify-between gap-3">
                  <div class="min-w-0">
                    <p class="font-semibold text-[15px]">
                      {{ isLent(t) ? 'You lent' : 'You borrowed' }}
                      <span class="badge ml-1" [class]="badgeClass(t)">{{ statusLabel(t) }}</span>
                    </p>
                    <p class="caption">{{ t.date | date:'d MMM y' }}<span *ngIf="t.note"> · {{ t.note }}</span></p>
                  </div>
                  <div class="text-right flex-none">
                    <p class="money font-semibold" [class]="isLent(t) ? 'text-pos' : 'text-neg'">₹{{ fmt(t.amount) }}</p>
                    <button class="btn-plain text-xs" style="color: var(--ios-blue)" (click)="quickAdd.edit(t)">Edit</button>
                  </div>
                </div>

                <ng-container *ngIf="status(t) !== 'pending'">
                  <div class="progress mt-2"><span [style.width.%]="progress(t)"></span></div>
                  <p class="footnote mt-1">₹{{ fmt(repaid(t)) }} back · ₹{{ fmt(outstanding(t)) }} left</p>
                </ng-container>

                <ul *ngIf="repayments(t).length" class="mt-2 space-y-1">
                  <li *ngFor="let r of repayments(t)" class="flex items-center justify-between text-xs text-muted">
                    <span><i class="fas fa-rotate-left mr-1" style="color: var(--label-3)"></i>
                      ₹{{ fmt(r.amount) }} · {{ r.day | date:'d MMM' }}<span *ngIf="r.note"> · {{ r.note }}</span></span>
                    <button *ngIf="r._id" class="px-2" style="color: var(--text-red)" [disabled]="busyId === t._id"
                            (click)="removeRepayment(t, r._id)" aria-label="Remove repayment">
                      <i class="fas fa-xmark"></i>
                    </button>
                  </li>
                </ul>

                <!-- Actions -->
                <div *ngIf="outstanding(t) > 0 && repayFormId !== t._id" class="flex gap-2 mt-3">
                  <button class="btn btn-tinted btn-sm flex-1" (click)="openRepay(t)">Record repayment</button>
                  <button class="btn btn-tinted-green btn-sm flex-1" [disabled]="busyId === t._id" (click)="payAll(t)">
                    {{ isLent(t) ? 'Got all back' : 'Paid all back' }}
                  </button>
                </div>

                <!-- Repayment form -->
                <form *ngIf="repayFormId === t._id" (ngSubmit)="saveRepay(t)" class="mt-3 grid grid-cols-2 gap-2 animate-pop">
                  <div class="col-span-2 chip-row">
                    <button type="button" class="chip" *ngFor="let q of quickShares(t)" (click)="repayAmount = q.value"
                            [attr.aria-pressed]="repayAmount === q.value">{{ q.label }}</button>
                  </div>
                  <input class="field" name="amount" type="number" step="0.01" min="0.01" inputmode="decimal"
                         [(ngModel)]="repayAmount" [attr.aria-label]="'Amount, max ₹' + fmt(outstanding(t))" />
                  <input class="field" name="date" type="date" [(ngModel)]="repayDate" [max]="today" aria-label="Repayment date" />
                  <input class="field col-span-2" name="note" maxlength="200" [(ngModel)]="repayNote" placeholder="Note (e.g. UPI)" />
                  <p *ngIf="repayError" class="col-span-2 text-sm text-neg" role="alert">{{ repayError }}</p>
                  <button type="button" class="btn btn-tinted btn-sm" (click)="repayFormId = null">Cancel</button>
                  <button type="submit" class="btn btn-primary btn-sm" [disabled]="busyId === t._id">
                    {{ busyId === t._id ? 'Saving…' : 'Save' }}
                  </button>
                </form>
              </div>
            </div>

            <!-- Contact -->
            <div *ngIf="p.personId" class="flex justify-between mt-3">
              <button class="btn-plain btn btn-sm" (click)="editMobile(p)">
                <i class="fas fa-pen text-xs"></i> {{ p.mobile ? 'Edit number' : 'Add number' }}
              </button>
              <button class="btn-plain btn btn-sm" style="color: var(--text-red)" (click)="deletePerson(p)">
                Delete contact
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
          <i class="fas fa-plus"></i> Add a loan
        </button>
      </div>

      <p class="footnote text-center mt-6">The ring around each person shows how much has been paid back.</p>
    </main>
  `
})
export class LoansComponent implements OnInit, OnDestroy {
  readonly filters: SegmentOption<Filter>[] = [
    { id: 'active', label: 'Active' },
    { id: 'owesMe', label: 'Owe me' },
    { id: 'iOwe', label: 'I owe' },
    { id: 'settled', label: 'Settled' }
  ];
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
    private seo: SeoService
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
        this.toast.show('Could not load loans');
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
        name: person?.name || 'Unknown person',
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
    if (this.query) return 'No matches';
    return { active: 'All clear', owesMe: 'Nobody owes you', iOwe: 'You owe nobody', settled: 'Nothing settled yet' }[this.filter];
  }

  get emptyText(): string {
    if (this.query) return `No one called "${this.query}".`;
    return this.filter === 'settled'
      ? 'Fully paid-back loans will show up here.'
      : 'Record money you lend or borrow, and track it as it comes back.';
  }

  toggle(key: string): void {
    this.expanded = this.expanded === key ? null : key;
    this.repayFormId = null;
  }

  trackByKey(_: number, p: PersonView): string { return p.key; }
  fmt(n: number): string { return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(n); }
  color(name: string): string { return avatarColor(name); }
  initialsOf(name: string): string { return initials(name); }

  daysLabel(days: number): string {
    if (days === 0) return 'today';
    if (days < 60) return `${days}d`;
    return `${Math.round(days / 30)}mo`;
  }

  isLent(t: Transaction): boolean { return loanDirection(t) === 'lent'; }
  status(t: Transaction): LoanStatus { return loanStatus(t); }
  repaid(t: Transaction): number { return repaidAmount(t); }
  outstanding(t: Transaction): number { return outstandingAmount(t); }
  repayments(t: Transaction): RepaymentEntry[] { return loanRepayments(t); }
  progress(t: Transaction): number { return t.amount > 0 ? Math.min(100, (repaidAmount(t) / t.amount) * 100) : 0; }

  statusLabel(t: Transaction): string {
    return { pending: 'Pending', partial: 'Part paid', settled: 'Settled' }[loanStatus(t)];
  }

  badgeClass(t: Transaction): string {
    return { pending: 'badge-orange', partial: 'badge-blue', settled: 'badge-gray' }[loanStatus(t)];
  }

  /** One-tap amounts for the repayment form. */
  quickShares(t: Transaction): { label: string; value: number }[] {
    const left = outstandingAmount(t);
    const half = round2(left / 2);
    const shares = [{ label: `All ₹${this.fmt(left)}`, value: left }];
    if (half >= 1 && half !== left) shares.push({ label: `Half ₹${this.fmt(half)}`, value: half });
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
    if (!Number.isFinite(amount) || amount <= 0) { this.repayError = 'Enter an amount greater than 0'; return; }
    if (amount > left) { this.repayError = `Only ₹${this.fmt(left)} is left`; return; }
    if (!this.repayDate) { this.repayError = 'Choose a date'; return; }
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
        this.toast.show(outstandingAmount(updated) === 0 ? 'Fully paid back 🎉' : `₹${this.fmt(body.amount)} recorded`);
        this.quickAdd.notifyChanged();
      },
      error: err => {
        this.busyId = null;
        const msg = err.error?.message || 'Could not save repayment';
        if (this.repayFormId === t._id) this.repayError = msg; else this.toast.show(msg);
      }
    });
  }

  removeRepayment(t: Transaction, repaymentId: string): void {
    if (!t._id || !confirm('Remove this repayment?')) return;
    this.busyId = t._id;
    this.transactionService.deleteRepayment(t._id, repaymentId).subscribe({
      next: () => {
        this.busyId = null;
        this.toast.show('Repayment removed');
        this.quickAdd.notifyChanged();
      },
      error: err => {
        this.busyId = null;
        this.toast.show(err.error?.message || 'Could not remove repayment');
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
        let line = `${i + 1}. ₹${this.fmt(left)} from ${new Date(t.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`;
        if (back > 0) line += ` (₹${this.fmt(back)} of ₹${this.fmt(t.amount)} already returned)`;
        if (t.note) line += ` – ${t.note}`;
        return line;
      });
    const message = [
      `Hi ${p.name.split(' ')[0]} 👋`,
      '',
      `Just a gentle reminder about the money I lent you — ₹${this.fmt(p.net)} is pending:`,
      ...lines,
      '',
      'Please return it whenever convenient. Thank you! 🙏'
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
    const value = prompt(`Mobile number for ${p.name}`, p.mobile);
    if (value === null) return;
    this.peopleService.updatePerson(p.personId, { name: p.name, relation: p.relation, mobile: value.trim() }).subscribe({
      next: () => { this.toast.show('Number saved'); this.load(); },
      error: err => this.toast.show(err.error?.message || 'Could not save number')
    });
  }

  deletePerson(p: PersonView): void {
    if (!p.personId || !confirm(`Delete ${p.name} from your contacts?`)) return;
    this.peopleService.deletePerson(p.personId).subscribe({
      next: () => { this.toast.show('Contact deleted'); this.load(); },
      error: err => this.toast.show(err.error?.message || 'Could not delete contact')
    });
  }
}
