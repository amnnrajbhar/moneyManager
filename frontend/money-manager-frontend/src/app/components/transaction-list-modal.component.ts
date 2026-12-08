import { Component, Inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Transaction } from '../services/transaction.service';
import { QuickAddService } from '../services/quick-add.service';
import { categoryMeta } from '../services/categories';
import { transactionDay, round2 } from '../services/money-calc';
import { I18nService } from '../services/i18n.service';
import { I18N_PIPES } from '../services/i18n.pipes';

export interface TransactionListData {
  kind: 'expense' | 'income';
  transactions: Transaction[];
}

interface MonthGroup { key: string; label: string; total: number; items: Transaction[]; }

/** All expenses or all income: search, category filter, grouped by month. Tap a row to edit. */
@Component({
  selector: 'app-transaction-list-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, ...I18N_PIPES],
  template: `
    <div class="flex flex-col max-h-[85vh]">
      <header class="p-5 pb-3">
        <div class="flex items-start justify-between gap-3">
          <div class="flex items-center gap-3">
            <span class="h-11 w-11 grid place-items-center rounded-2xl text-white shadow-lg" [style.background]="accent.gradient">
              <i class="fas" [ngClass]="data.kind === 'expense' ? 'fa-arrow-trend-down' : 'fa-arrow-trend-up'"></i>
            </span>
            <div>
              <h2 class="text-xl font-bold tracking-tight text-slate-900">{{ (data.kind === 'expense' ? 'All expenses' : 'All income') | t }}</h2>
              <p class="text-sm text-slate-500">
                {{ i18n.plural(filtered.length, '{n} entry', '{n} entries') }} ·
                <span class="font-semibold" [style.color]="accent.solid">₹{{ fmt(filteredTotal) }}</span>
              </p>
            </div>
          </div>
          <button (click)="close()" [attr.aria-label]="'Close' | t"
                  class="h-9 w-9 grid place-items-center rounded-full bg-slate-500/10 text-slate-600 hover:bg-slate-500/20 active:scale-90 transition">
            <i class="fas fa-xmark"></i>
          </button>
        </div>

        <div class="relative mt-4">
          <i class="fas fa-magnifying-glass absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm"></i>
          <input class="ios-input !pl-10 !py-2.5" [(ngModel)]="query" [placeholder]="'Search notes or categories' | t" [attr.aria-label]="'Search' | t" />
        </div>

        <div class="-mx-5 px-5 mt-3 flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button (click)="category = ''" class="shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold transition active:scale-95"
                  [ngClass]="!category ? 'text-white shadow' : 'bg-white/80 text-slate-600'" [style.background]="!category ? accent.solid : null">{{ 'All' | t }}</button>
          <button *ngFor="let c of categories" (click)="category = category === c.name ? '' : c.name"
                  class="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition active:scale-95"
                  [ngClass]="category === c.name ? 'text-white shadow' : 'bg-white/80 text-slate-600'"
                  [style.background]="category === c.name ? accent.solid : null">
            <span>{{ c.emoji }}</span>{{ c.label | t }} <span class="opacity-70">₹{{ short(c.total) }}</span>
          </button>
        </div>
      </header>

      <div class="flex-1 overflow-y-auto px-5 pb-5">
        <div *ngFor="let g of groups" class="mb-4">
          <div class="flex justify-between text-xs font-semibold uppercase tracking-wide text-slate-500 px-1 mb-1.5">
            <span>{{ g.label }}</span><span>₹{{ fmt(g.total) }}</span>
          </div>
          <div class="rounded-2xl bg-white/75 divide-y divide-slate-200/70 overflow-hidden">
            <button *ngFor="let t of g.items; let i = index" (click)="edit(t)"
                    class="w-full flex items-center gap-3 px-3.5 py-3 text-left hover:bg-white transition animate-fade-up"
                    [style.animationDelay.ms]="Math.min(i, 8) * 30">
              <span class="h-10 w-10 shrink-0 grid place-items-center rounded-xl text-lg" [style.--tint]="meta(t).tint">{{ meta(t).emoji }}</span>
              <span class="flex-1 min-w-0">
                <span class="block text-sm font-semibold text-slate-900 truncate">{{ meta(t).label | t }}</span>
                <span class="block text-xs text-slate-500 truncate">{{ t.date | dt:'dm' }}<ng-container *ngIf="t.note"> · {{ t.note }}</ng-container></span>
              </span>
              <span class="text-sm font-bold tabular-nums" [style.color]="accent.solid">{{ data.kind === 'expense' ? '−' : '+' }}₹{{ fmt(t.amount) }}</span>
            </button>
          </div>
        </div>

        <div *ngIf="filtered.length === 0" class="text-center py-10">
          <div class="text-4xl mb-2">{{ query || category ? '🔍' : '🧾' }}</div>
          <p class="font-semibold text-slate-800">{{ (query || category ? 'No matches' : 'Nothing here yet') | t }}</p>
          <p class="text-sm text-slate-500">{{ (query || category ? 'Try another search or category.' : 'Entries you add will show up here.') | t }}</p>
        </div>

        <button *ngIf="allGroupsCount > shownMonths" (click)="shownMonths = shownMonths + 6"
                class="w-full py-3 rounded-2xl bg-white/70 text-sm font-semibold text-blue-600 hover:bg-white transition">{{ 'Show older months' | t }}</button>
      </div>
    </div>
  `
})
export class TransactionListModalComponent {
  Math = Math;
  query = '';
  category = '';
  shownMonths = 6;

  constructor(
    public dialogRef: MatDialogRef<TransactionListModalComponent>,
    @Inject(MAT_DIALOG_DATA) public data: TransactionListData,
    private quickAdd: QuickAddService,
    public i18n: I18nService
  ) {}

  get accent() {
    return this.data.kind === 'expense'
      ? { solid: '#e0263a', gradient: 'linear-gradient(135deg,#ff6b6b,#ff2d55)' }
      : { solid: '#1f8a3b', gradient: 'linear-gradient(135deg,#34c759,#00b3a6)' };
  }

  get categories() {
    const totals = new Map<string, number>();
    for (const t of this.data.transactions) totals.set(t.category, (totals.get(t.category) || 0) + t.amount);
    return [...totals.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([name, total]) => ({ name, total, ...categoryMeta(name, this.data.kind) }));
  }

  get filtered(): Transaction[] {
    const q = this.query.trim().toLowerCase();
    return this.data.transactions.filter(t =>
      (!this.category || t.category === this.category) &&
      (!q || t.category.toLowerCase().includes(q) || (t.note || '').toLowerCase().includes(q) ||
        categoryMeta(t.category, this.data.kind).label.toLowerCase().includes(q) ||
        this.i18n.t(categoryMeta(t.category, this.data.kind).label).toLowerCase().includes(q)));
  }

  get filteredTotal(): number { return round2(this.filtered.reduce((s, t) => s + t.amount, 0)); }

  private get allGroups(): MonthGroup[] {
    const map = new Map<string, MonthGroup>();
    for (const t of this.filtered) {
      const key = transactionDay(t).slice(0, 7);
      let g = map.get(key);
      if (!g) {
        g = { key, label: this.i18n.date(key + '-01T00:00:00Z', 'my-long'), total: 0, items: [] };
        map.set(key, g);
      }
      g.items.push(t);
      g.total = round2(g.total + t.amount);
    }
    return [...map.values()].sort((a, b) => b.key.localeCompare(a.key));
  }

  get allGroupsCount(): number { return this.allGroups.length; }
  get groups(): MonthGroup[] { return this.allGroups.slice(0, this.shownMonths); }

  meta(t: Transaction) { return categoryMeta(t.category, this.data.kind); }
  fmt(n: number): string { return this.i18n.num(n, 2); }
  short(n: number): string { return this.i18n.short(n); }

  edit(t: Transaction): void {
    this.dialogRef.close();
    this.quickAdd.edit(t);
  }

  close(): void {
    this.dialogRef.close();
  }
}
