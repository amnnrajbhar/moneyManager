import { Component, ElementRef, HostListener, ViewChild, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { QuickAddService, QuickAddOptions } from '../services/quick-add.service';
import { TransactionService, Transaction } from '../services/transaction.service';
import { PeopleService, Person } from '../services/people.service';
import { ToastService } from '../services/toast.service';
import {
  CategoryDef, EntryKind, categoriesFor, parseQuickEntry, avatarColor, initials
} from '../services/categories';
import { todayLocalISO, localDay, round2, repaidAmount } from '../services/money-calc';

const RECENT_KEY = 'mm.recentCategories';

/**
 * One sheet for adding and editing everything: expenses, income and loans.
 * Opened via QuickAddService (tab bar "+" button, list rows, Loans page).
 */
@Component({
  selector: 'app-quick-add-sheet',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div *ngIf="open" class="sheet-backdrop" (click)="close()" role="presentation">
      <form class="sheet" (click)="$event.stopPropagation()" (ngSubmit)="save(false)"
            role="dialog" aria-modal="true" [attr.aria-label]="editing ? 'Edit transaction' : 'Add transaction'">
        <div class="grabber"></div>

        <!-- Header -->
        <div class="flex items-center justify-between mb-3">
          <button type="button" class="btn-plain btn" (click)="close()">Cancel</button>
          <h2 class="text-[17px] font-semibold">{{ sheetTitle }}</h2>
          <button type="submit" class="btn-plain btn font-semibold" [disabled]="!canSave || saving">
            {{ saving ? 'Saving…' : (editing ? 'Save' : 'Add') }}
          </button>
        </div>

        <!-- Smart entry -->
        <div *ngIf="!editing" class="search mb-3">
          <i class="fas fa-wand-magic-sparkles" style="color: var(--ios-purple)"></i>
          <input class="field" name="smart" [(ngModel)]="smartText" (ngModelChange)="applySmart($event)"
                 autocomplete="off" placeholder='Type it: "250 swiggy" or "lent 500 to Ravi"' />
        </div>

        <!-- Kind -->
        <div class="seg mb-4" role="group" aria-label="Type">
          <button type="button" *ngFor="let k of kinds" [attr.aria-pressed]="kind === k.id"
                  [disabled]="lockedToLoan && k.id !== kind"
                  (click)="setKind(k.id)">{{ k.label }}</button>
        </div>

        <!-- Amount -->
        <div class="text-center mb-1">
          <div class="flex items-center justify-center">
            <span class="text-[34px] font-semibold" [style.color]="kindColor">₹</span>
            <input #amountInput class="amount-input" name="amount" [(ngModel)]="amountText"
                   inputmode="decimal" autocomplete="off" placeholder="0" aria-label="Amount"
                   [style.color]="kindColor" [style.width.ch]="amountWidth" />
          </div>
          <p class="caption" *ngIf="amountHint">{{ amountHint }}</p>
        </div>

        <!-- Category (expense / income) -->
        <ng-container *ngIf="kind === 'expense' || kind === 'income'">
          <p class="list-header !px-1">Category</p>
          <div class="grid grid-cols-4 sm:grid-cols-6 gap-2">
            <button type="button" *ngFor="let c of orderedCategories"
                    class="flex flex-col items-center gap-1 rounded-2xl py-2 px-1 transition-transform active:scale-95"
                    [style.background]="category === c.name ? 'rgba(0,122,255,0.12)' : 'rgba(255,255,255,0.6)'"
                    [style.boxShadow]="category === c.name ? 'inset 0 0 0 2px var(--ios-blue)' : 'none'"
                    [attr.aria-pressed]="category === c.name" (click)="category = c.name">
              <span class="icon-tile" [style.background]="c.tint">{{ c.emoji }}</span>
              <span class="text-[11px] font-medium leading-tight text-center">{{ c.label }}</span>
            </button>
          </div>
        </ng-container>

        <!-- Person (loans) -->
        <ng-container *ngIf="kind === 'lent' || kind === 'borrowed'">
          <p class="list-header !px-1">{{ kind === 'lent' ? 'Lent to' : 'Borrowed from' }}</p>
          <div class="chip-row">
            <button type="button" class="chip" (click)="showNewPerson = !showNewPerson"
                    [attr.aria-pressed]="showNewPerson">
              <i class="fas fa-plus"></i> New
            </button>
            <button type="button" class="chip" *ngFor="let p of people" [attr.aria-pressed]="personId === p._id"
                    (click)="personId = p._id!; showNewPerson = false">
              <span class="avatar !w-6 !h-6 !text-[10px]" [style.background]="color(p.name)">{{ initialsOf(p.name) }}</span>
              {{ p.name }}
            </button>
          </div>
          <p *ngIf="people.length === 0 && !showNewPerson" class="caption px-1">Add the person with "New".</p>

          <div *ngIf="showNewPerson" class="glass-strong p-3 mt-2 grid grid-cols-2 gap-2 animate-pop">
            <input class="field col-span-2" name="newName" [(ngModel)]="newName" placeholder="Name" autocomplete="off" />
            <input class="field" name="newMobile" [(ngModel)]="newMobile" placeholder="Mobile (optional)" inputmode="tel" />
            <select class="field" name="newRelation" [(ngModel)]="newRelation">
              <option *ngFor="let r of relations" [value]="r">{{ r }}</option>
            </select>
            <button type="button" class="btn btn-tinted btn-sm col-span-2" [disabled]="!newName.trim() || addingPerson"
                    (click)="addPerson()">
              {{ addingPerson ? 'Adding…' : 'Add person' }}
            </button>
          </div>
        </ng-container>

        <!-- Date -->
        <p class="list-header !px-1">Date</p>
        <div class="chip-row">
          <button type="button" class="chip" [attr.aria-pressed]="dateMode === 'today'" (click)="dateMode = 'today'">Today</button>
          <button type="button" class="chip" [attr.aria-pressed]="dateMode === 'yesterday'" (click)="dateMode = 'yesterday'">Yesterday</button>
          <label class="chip" [attr.aria-pressed]="dateMode === 'custom'">
            <i class="far fa-calendar"></i>
            <input type="date" name="customDate" [(ngModel)]="customDate" (ngModelChange)="dateMode = 'custom'"
                   [max]="today" class="bg-transparent outline-none text-sm" aria-label="Pick a date" />
          </label>
        </div>

        <!-- Note -->
        <p class="list-header !px-1">Note</p>
        <input class="field" name="note" [(ngModel)]="note" maxlength="500" placeholder="Optional" autocomplete="off" />

        <p *ngIf="error" class="text-sm mt-3 text-neg" role="alert">{{ error }}</p>

        <!-- Actions -->
        <div class="mt-5 flex gap-2">
          <button *ngIf="editing" type="button" class="btn btn-tinted-red" (click)="remove()" [disabled]="saving"
                  aria-label="Delete transaction">
            <i class="fas fa-trash"></i>
          </button>
          <button *ngIf="!editing" type="button" class="btn btn-tinted flex-1" [disabled]="!canSave || saving"
                  (click)="save(true)" title="Save and keep adding">
            <i class="fas fa-plus text-sm"></i> Save &amp; new
          </button>
          <button type="submit" class="btn btn-primary flex-1" [disabled]="!canSave || saving">
            {{ saving ? 'Saving…' : (editing ? 'Save changes' : 'Add') }}
          </button>
        </div>
      </form>
    </div>
  `
})
export class QuickAddSheetComponent {
  @ViewChild('amountInput') amountInput?: ElementRef<HTMLInputElement>;

  readonly kinds: { id: EntryKind; label: string }[] = [
    { id: 'expense', label: 'Expense' },
    { id: 'income', label: 'Income' },
    { id: 'lent', label: 'Lent' },
    { id: 'borrowed', label: 'Borrowed' }
  ];
  readonly relations = ['Friend', 'Family', 'Colleague', 'Relative', 'Other'];

  open = false;
  editing: Transaction | null = null;
  lockedToLoan = false;

  kind: EntryKind = 'expense';
  amountText = '';
  category = '';
  personId = '';
  dateMode: 'today' | 'yesterday' | 'custom' = 'today';
  customDate = todayLocalISO();
  note = '';
  smartText = '';
  error = '';
  saving = false;

  people: Person[] = [];
  showNewPerson = false;
  newName = '';
  newMobile = '';
  newRelation = 'Friend';
  addingPerson = false;

  today = todayLocalISO();

  constructor(
    private quickAdd: QuickAddService,
    private transactionService: TransactionService,
    private peopleService: PeopleService,
    private toast: ToastService
  ) {
    effect(() => {
      const options = this.quickAdd.state();
      if (options) this.start(options);
      else this.open = false;
      document.body.style.overflow = options ? 'hidden' : '';
    }, { allowSignalWrites: true });
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.open) this.close();
  }

  // ---------- Derived ----------

  get sheetTitle(): string {
    if (this.editing) return `Edit ${this.kindTitle.toLowerCase()}`;
    return { expense: 'New expense', income: 'New income', lent: 'Lend money', borrowed: 'Borrow money' }[this.kind];
  }

  get kindTitle(): string {
    return { expense: 'Expense', income: 'Income', lent: 'Loan given', borrowed: 'Loan taken' }[this.kind];
  }

  get kindColor(): string {
    return { expense: 'var(--text-red)', income: 'var(--text-green)', lent: 'var(--text-orange)', borrowed: 'var(--text-blue)' }[this.kind];
  }

  get amount(): number | null {
    const n = Number(String(this.amountText).replace(/,/g, '').trim());
    return this.amountText !== '' && Number.isFinite(n) && n > 0 ? round2(n) : null;
  }

  get amountWidth(): number {
    return Math.max(1, String(this.amountText || '0').length) + 0.3;
  }

  get amountHint(): string {
    if (this.editing && this.lockedToLoan) {
      return `₹${new Intl.NumberFormat('en-IN').format(repaidAmount(this.editing))} already repaid`;
    }
    return '';
  }

  get isLoan(): boolean {
    return this.kind === 'lent' || this.kind === 'borrowed';
  }

  get canSave(): boolean {
    if (this.amount === null) return false;
    if (this.isLoan && !this.personId) return false;
    if (this.dateMode === 'custom' && !this.customDate) return false;
    return true;
  }

  /** Recently used categories first, then the rest in catalogue order. */
  get orderedCategories(): CategoryDef[] {
    const list = categoriesFor(this.kind);
    const recent = this.recent(this.kind);
    return [...list].sort((a, b) => {
      const ra = recent.indexOf(a.name), rb = recent.indexOf(b.name);
      return (ra === -1 ? 99 : ra) - (rb === -1 ? 99 : rb);
    });
  }

  color(name: string): string { return avatarColor(name); }
  initialsOf(name: string): string { return initials(name); }

  // ---------- Lifecycle ----------

  private start(options: QuickAddOptions): void {
    this.reset();
    this.open = true;
    const t = options.transaction;

    if (t) {
      this.editing = t;
      this.kind = t.type === 'Borrowed'
        ? (t.category === 'Lent Money' ? 'lent' : 'borrowed')
        : (t.type as EntryKind);
      this.lockedToLoan = t.type === 'Borrowed' && repaidAmount(t) > 0;
      this.amountText = String(t.amount);
      this.category = t.type === 'Borrowed' ? '' : t.category;
      this.personId = t.person || '';
      const day = new Date(t.date).toISOString().slice(0, 10);
      this.dateMode = day === this.today ? 'today' : day === this.yesterday() ? 'yesterday' : 'custom';
      this.customDate = day;
      this.note = t.note || '';
    } else {
      this.kind = options.kind || 'expense';
      this.personId = options.personId || '';
      this.category = this.recent(this.kind)[0] || '';
    }

    this.loadPeople();
    setTimeout(() => this.amountInput?.nativeElement.focus(), 350);
  }

  private reset(): void {
    this.editing = null;
    this.lockedToLoan = false;
    this.amountText = '';
    this.category = '';
    this.personId = '';
    this.dateMode = 'today';
    this.today = todayLocalISO();
    this.customDate = this.today;
    this.note = '';
    this.smartText = '';
    this.error = '';
    this.saving = false;
    this.showNewPerson = false;
    this.newName = '';
    this.newMobile = '';
    this.newRelation = 'Friend';
  }

  close(): void {
    this.quickAdd.close();
  }

  setKind(kind: EntryKind): void {
    if (this.kind === kind) return;
    this.kind = kind;
    this.error = '';
    if (kind === 'expense' || kind === 'income') {
      const valid = categoriesFor(kind).some(c => c.name === this.category);
      if (!valid) this.category = this.recent(kind)[0] || '';
    }
  }

  // ---------- Smart entry ----------

  applySmart(text: string): void {
    const parsed = parseQuickEntry(text, this.people);
    if (parsed.amount !== undefined) this.amountText = String(parsed.amount);
    if (parsed.kind) this.setKind(parsed.kind);
    if (parsed.category) this.category = parsed.category;
    if (parsed.personId) this.personId = parsed.personId;
    this.note = parsed.note;
  }

  // ---------- People ----------

  private loadPeople(): void {
    this.peopleService.getPeople().subscribe({
      next: people => this.people = people,
      error: () => this.people = []
    });
  }

  addPerson(): void {
    const name = this.newName.trim();
    if (!name) return;
    this.addingPerson = true;
    this.peopleService.addPerson({ name, relation: this.newRelation, mobile: this.newMobile.trim() }).subscribe({
      next: person => {
        this.people = [person, ...this.people];
        this.personId = person._id!;
        this.showNewPerson = false;
        this.newName = this.newMobile = '';
        this.addingPerson = false;
      },
      error: err => {
        this.addingPerson = false;
        this.error = err.error?.message || 'Could not add person';
      }
    });
  }

  // ---------- Save / delete ----------

  private yesterday(): string {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return localDay(d);
  }

  private dateValue(): string {
    if (this.dateMode === 'today') return todayLocalISO();
    if (this.dateMode === 'yesterday') return this.yesterday();
    return this.customDate;
  }

  save(keepOpen: boolean): void {
    if (!this.canSave || this.saving) return;
    this.error = '';

    const payload: Omit<Transaction, '_id'> = this.isLoan
      ? {
          type: 'Borrowed',
          category: this.kind === 'lent' ? 'Lent Money' : 'Borrowed Money',
          person: this.personId,
          amount: this.amount!,
          date: this.dateValue(),
          note: this.note.trim()
        }
      : {
          type: this.kind as 'expense' | 'income',
          category: this.category || (this.kind === 'income' ? 'Other Income' : 'Other Expense'),
          amount: this.amount!,
          date: this.dateValue(),
          note: this.note.trim()
        };

    this.saving = true;
    const request = this.editing?._id
      ? this.transactionService.updateTransaction(this.editing._id, payload)
      : this.transactionService.addTransaction(payload);

    request.subscribe({
      next: () => {
        if (!this.isLoan) this.remember(this.kind, payload.category);
        this.quickAdd.notifyChanged();
        this.toast.show(this.editing ? 'Saved' : `${this.kindTitle} added · ₹${new Intl.NumberFormat('en-IN').format(payload.amount)}`);
        if (keepOpen) {
          const kind = this.kind;
          this.reset();
          this.kind = kind;
          this.category = this.recent(kind)[0] || '';
          this.amountInput?.nativeElement.focus();
        } else {
          this.close();
        }
      },
      error: err => {
        this.saving = false;
        this.error = err.error?.message || 'Could not save. Please try again.';
      }
    });
  }

  remove(): void {
    const t = this.editing;
    if (!t?._id || !confirm('Delete this transaction?')) return;
    this.saving = true;
    this.transactionService.deleteTransaction(t._id).subscribe({
      next: () => {
        this.quickAdd.notifyChanged();
        this.toast.show('Deleted');
        this.close();
      },
      error: err => {
        this.saving = false;
        this.error = err.error?.message || 'Could not delete. Please try again.';
      }
    });
  }

  // ---------- Recent categories (per device) ----------

  private recent(kind: EntryKind): string[] {
    try {
      const all = JSON.parse(localStorage.getItem(RECENT_KEY) || '{}');
      return Array.isArray(all[kind]) ? all[kind] : [];
    } catch {
      return [];
    }
  }

  private remember(kind: EntryKind, category: string): void {
    try {
      const all = JSON.parse(localStorage.getItem(RECENT_KEY) || '{}');
      all[kind] = [category, ...(all[kind] || []).filter((c: string) => c !== category)].slice(0, 8);
      localStorage.setItem(RECENT_KEY, JSON.stringify(all));
    } catch {
      /* storage unavailable: ordering just stays default */
    }
  }
}
