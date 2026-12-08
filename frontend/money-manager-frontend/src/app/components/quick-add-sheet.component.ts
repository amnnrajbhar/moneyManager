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
import { SegmentedComponent, SegmentOption } from './segmented.component';
import { I18nService } from '../services/i18n.service';
import { I18N_PIPES } from '../services/i18n.pipes';

const RECENT_KEY = 'mm.recentCategories';
const MAX_INTEGER_DIGITS = 9;

interface KindStyle { solid: string; gradient: string; shadow: string; hint: string; }

const KIND_STYLES: Record<EntryKind, KindStyle> = {
  expense: { solid: '#ff3b30', gradient: 'linear-gradient(135deg,#ff6b6b 0%,#ff2d55 100%)', shadow: 'rgba(255,45,85,.35)', hint: 'Money out' },
  income: { solid: '#1f9d4a', gradient: 'linear-gradient(135deg,#34c759 0%,#00b3a6 100%)', shadow: 'rgba(52,199,89,.35)', hint: 'Money in' },
  lent: { solid: '#f08000', gradient: 'linear-gradient(135deg,#ffb340 0%,#ff7a00 100%)', shadow: 'rgba(255,149,0,.35)', hint: "You'll get it back" },
  borrowed: { solid: '#007aff', gradient: 'linear-gradient(135deg,#40a9ff 0%,#5856d6 100%)', shadow: 'rgba(0,122,255,.35)', hint: "You'll pay it back" }
};

/**
 * One sheet for adding and editing everything: expenses, income and loans.
 * Custom keypad (no phone keyboard), animated amount, smart text entry.
 */
@Component({
  selector: 'app-quick-add-sheet',
  standalone: true,
  imports: [CommonModule, FormsModule, SegmentedComponent, ...I18N_PIPES],
  template: `
    <div *ngIf="open" class="fixed inset-0 z-[100] flex items-end sm:items-center justify-center" role="presentation">
      <!-- Backdrop -->
      <div class="absolute inset-0 bg-slate-950/30 backdrop-blur-[6px] transition-opacity duration-300"
           [class.opacity-0]="closing" [class.animate-fade-in]="!closing" (click)="close()"></div>

      <!-- Sheet -->
      <form class="relative w-full sm:max-w-[440px] max-h-[96dvh] overflow-y-auto overscroll-contain
                   rounded-t-[32px] sm:rounded-[32px] bg-white/80 backdrop-blur-2xl backdrop-saturate-200
                   border border-white/70 shadow-[0_-12px_50px_rgba(15,23,42,0.25)]
                   px-4 pt-2 pb-[calc(16px+env(safe-area-inset-bottom))]
                   transition-all duration-200 ease-in"
            [ngClass]="closing ? 'translate-y-full sm:translate-y-8 sm:opacity-0' : 'sheet-enter'"
            (click)="$event.stopPropagation()" (ngSubmit)="save(false)"
            role="dialog" aria-modal="true" [attr.aria-label]="sheetTitle">

        <!-- Grabber + header -->
        <div class="flex justify-center pb-3 sm:hidden"><span class="h-1.5 w-10 rounded-full bg-slate-400/40"></span></div>
        <div class="flex items-center justify-between mb-4 sm:mt-2">
          <button type="button" (click)="close()" [attr.aria-label]="'Close' | t"
                  class="h-9 w-9 grid place-items-center rounded-full bg-slate-500/10 text-slate-600 hover:bg-slate-500/20 active:scale-90 transition">
            <i class="fas fa-xmark"></i>
          </button>
          <div class="text-center">
            <h2 class="text-[17px] font-semibold text-slate-900 leading-tight">{{ sheetTitle }}</h2>
            <p class="text-xs text-slate-500">{{ dateLabel }}</p>
          </div>
          <button *ngIf="editing" type="button" (click)="remove()" [disabled]="saving" [attr.aria-label]="'Delete transaction' | t"
                  class="h-9 w-9 grid place-items-center rounded-full bg-red-500/10 text-red-600 hover:bg-red-500/20 active:scale-90 transition">
            <i class="fas fa-trash-can text-sm"></i>
          </button>
          <button *ngIf="!editing" type="button" (click)="toggleSmart()" [attr.aria-pressed]="showSmart"
                  [attr.aria-label]="'Type it in words' | t" [title]="'Type it in words' | t"
                  class="h-9 w-9 grid place-items-center rounded-full transition active:scale-90"
                  [ngClass]="showSmart ? 'bg-purple-500 text-white shadow-lg shadow-purple-500/30' : 'bg-purple-500/10 text-purple-600 hover:bg-purple-500/20'">
            <i class="fas fa-wand-magic-sparkles text-sm"></i>
          </button>
        </div>

        <!-- Smart entry -->
        <div *ngIf="showSmart" class="mb-3 animate-fade-up">
          <div class="relative">
            <i class="fas fa-wand-magic-sparkles absolute left-3.5 top-1/2 -translate-y-1/2 text-purple-500 text-sm"></i>
            <input #smartInput name="smart" [(ngModel)]="smartText" (ngModelChange)="applySmart($event)" autocomplete="off"
                   [placeholder]="'&quot;250 swiggy&quot; · &quot;salary 52k&quot; · &quot;lent 500 to Ravi&quot;' | t"
                   class="w-full rounded-2xl bg-white/90 pl-10 pr-3 py-3 text-[15px] text-slate-900 placeholder:text-slate-400
                          ring-1 ring-purple-200 focus:ring-2 focus:ring-purple-400 outline-none transition" />
          </div>
        </div>

        <!-- Kind -->
        <app-segmented [options]="kindOptions" [value]="kind" (valueChange)="setKind($event)"
                       [pillColor]="style.gradient" [label]="'Type' | t"></app-segmented>

        <!-- Amount -->
        <div class="relative mt-6 mb-1 flex items-end justify-center h-[72px] select-none" [class.animate-shake]="shake"
             (click)="showSmart = false" aria-live="polite" [attr.aria-label]="('Amount' | t) + ' ' + (amountText || '0')">
          <span class="mb-2 mr-1 text-[32px] font-semibold transition-colors duration-300" [style.color]="style.solid">₹</span>
          <span class="font-bold tracking-tight tabular-nums leading-none transition-[font-size] duration-300 ease-smooth"
                [style.fontSize.px]="amountFontSize" [style.color]="style.solid">
            <ng-container *ngIf="displayChars.length; else zero">
              <span *ngFor="let c of displayChars; trackBy: trackIndex" class="inline-block animate-digit"
                    [class.opacity-40]="c === ','">{{ c }}</span>
            </ng-container>
            <ng-template #zero><span class="text-slate-300">{{ 0 | num }}</span></ng-template>
          </span>
          <span class="mb-2 ml-1 w-[3px] rounded-full animate-caret" [style.height.px]="amountFontSize * 0.75"
                [style.background]="style.solid"></span>
        </div>
        <p class="text-center text-xs font-medium text-slate-500 mb-4 h-4">{{ amountHint }}</p>

        <!-- Category bubbles -->
        <div *ngIf="kind === 'expense' || kind === 'income'"
             class="-mx-4 px-4 pt-2 pb-1 flex gap-2.5 overflow-x-auto snap-x snap-mandatory scroll-px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <ng-container *ngFor="let k of [kind]">
            <button *ngFor="let c of orderedCategories; let i = index" type="button" (click)="pickCategory(c.name)"
                    class="snap-start shrink-0 w-[62px] flex flex-col items-center gap-1.5 pt-1 animate-fade-up"
                    [style.animationDelay.ms]="i * 22" [attr.aria-pressed]="category === c.name" [attr.aria-label]="c.label | t">
              <span class="relative h-[52px] w-[52px] grid place-items-center rounded-full text-[24px] transition-all duration-300 ease-spring"
                    [style.--tint]="c.tint" [class.scale-110]="category === c.name"
                    [style.boxShadow]="category === c.name ? '0 0 0 2.5px #fff, 0 0 0 5px ' + style.solid : 'none'">
                {{ c.emoji }}
                <span *ngIf="category === c.name"
                      class="absolute -right-1 -bottom-1 h-5 w-5 grid place-items-center rounded-full text-white text-[9px] ring-2 ring-white animate-scale-in"
                      [style.background]="style.solid"><i class="fas fa-check"></i></span>
              </span>
              <span class="w-full truncate text-center text-[11px] font-medium transition-colors"
                    [ngClass]="category === c.name ? 'text-slate-900' : 'text-slate-500'">{{ c.label | t }}</span>
            </button>
          </ng-container>
        </div>

        <!-- People bubbles (loans) -->
        <ng-container *ngIf="isLoan">
          <div class="-mx-4 px-4 pt-2 pb-1 flex gap-2.5 overflow-x-auto snap-x scroll-px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <button type="button" (click)="showNewPerson = !showNewPerson" class="snap-start shrink-0 w-[62px] flex flex-col items-center gap-1.5 pt-1 animate-fade-up"
                    [attr.aria-pressed]="showNewPerson" [attr.aria-label]="'Add a new person' | t">
              <span class="h-[52px] w-[52px] grid place-items-center rounded-full border-2 border-dashed text-lg transition-all duration-300 ease-spring"
                    [ngClass]="showNewPerson ? 'rotate-45 border-transparent text-white' : 'border-slate-300 text-slate-500'"
                    [style.background]="showNewPerson ? style.solid : 'transparent'">
                <i class="fas fa-plus"></i>
              </span>
              <span class="text-[11px] font-medium text-slate-500">{{ 'New' | t }}</span>
            </button>
            <button *ngFor="let p of people; let i = index" type="button" (click)="pickPerson(p)"
                    class="snap-start shrink-0 w-[62px] flex flex-col items-center gap-1.5 pt-1 animate-fade-up"
                    [style.animationDelay.ms]="(i + 1) * 30" [attr.aria-pressed]="personId === p._id">
              <span class="relative h-[52px] w-[52px] grid place-items-center rounded-full text-white font-semibold transition-all duration-300 ease-spring"
                    [style.background]="color(p.name)" [class.scale-110]="personId === p._id"
                    [style.boxShadow]="personId === p._id ? '0 0 0 2.5px #fff, 0 0 0 5px ' + style.solid : 'none'">
                {{ initialsOf(p.name) }}
                <span *ngIf="personId === p._id"
                      class="absolute -right-1 -bottom-1 h-5 w-5 grid place-items-center rounded-full text-white text-[9px] ring-2 ring-white animate-scale-in"
                      [style.background]="style.solid"><i class="fas fa-check"></i></span>
              </span>
              <span class="w-full truncate text-center text-[11px] font-medium"
                    [ngClass]="personId === p._id ? 'text-slate-900' : 'text-slate-500'">{{ p.name.split(' ')[0] }}</span>
            </button>
          </div>

          <div *ngIf="showNewPerson" class="mt-2 p-3 rounded-2xl bg-white/80 ring-1 ring-slate-200 grid grid-cols-2 gap-2 animate-fade-up">
            <input name="newName" [(ngModel)]="newName" [placeholder]="'Name' | t" autocomplete="off"
                   class="col-span-2 rounded-xl bg-slate-500/10 px-3 py-2.5 text-[15px] outline-none focus:bg-white focus:ring-2 focus:ring-blue-400/50 transition" />
            <input name="newMobile" [(ngModel)]="newMobile" [placeholder]="'Mobile (optional)' | t" inputmode="tel"
                   class="rounded-xl bg-slate-500/10 px-3 py-2.5 text-[15px] outline-none focus:bg-white focus:ring-2 focus:ring-blue-400/50 transition" />
            <select name="newRelation" [(ngModel)]="newRelation"
                    class="rounded-xl bg-slate-500/10 px-3 py-2.5 text-[15px] outline-none focus:bg-white focus:ring-2 focus:ring-blue-400/50 transition">
              <option *ngFor="let r of relations" [value]="r">{{ r | t }}</option>
            </select>
            <button type="button" (click)="addPerson()" [disabled]="!newName.trim() || addingPerson"
                    class="col-span-2 rounded-xl py-2.5 text-sm font-semibold text-white active:scale-[0.98] transition disabled:opacity-40"
                    [style.background]="style.gradient">
              {{ (addingPerson ? 'Adding…' : 'Add person') | t }}
            </button>
          </div>
        </ng-container>

        <!-- Date + note -->
        <div class="flex gap-2 mt-3">
          <div class="flex shrink-0 p-1 rounded-2xl bg-slate-500/10">
            <button type="button" (click)="dateMode = 'today'"
                    class="px-3 py-1.5 rounded-xl text-[13px] font-semibold transition-all duration-300"
                    [ngClass]="dateMode === 'today' ? 'bg-white text-slate-900 shadow' : 'text-slate-500'">{{ 'Today' | t }}</button>
            <button type="button" (click)="dateMode = 'yesterday'"
                    class="px-3 py-1.5 rounded-xl text-[13px] font-semibold transition-all duration-300"
                    [ngClass]="dateMode === 'yesterday' ? 'bg-white text-slate-900 shadow' : 'text-slate-500'">{{ 'Yest.' | t }}</button>
            <button type="button" (click)="openDatePicker()" [attr.aria-label]="'Pick a date' | t"
                    class="relative px-3 py-1.5 rounded-xl text-[13px] font-semibold transition-all duration-300"
                    [ngClass]="dateMode === 'custom' ? 'bg-white text-slate-900 shadow' : 'text-slate-500'">
              <i class="far fa-calendar"></i><span *ngIf="dateMode === 'custom'" class="ml-1">{{ customDateLabel }}</span>
              <input #dateInput type="date" name="customDate" [(ngModel)]="customDate" (ngModelChange)="dateMode = 'custom'"
                     [max]="today" tabindex="-1" aria-hidden="true" class="absolute inset-0 opacity-0 pointer-events-none" />
            </button>
          </div>
          <div class="relative flex-1 min-w-0">
            <i class="fas fa-pen absolute left-3 top-1/2 -translate-y-1/2 text-[11px] text-slate-400"></i>
            <input name="note" [(ngModel)]="note" maxlength="500" [placeholder]="'Add note' | t" autocomplete="off"
                   class="w-full h-full rounded-2xl bg-slate-500/10 pl-8 pr-3 text-[15px] text-slate-900 placeholder:text-slate-400
                          outline-none focus:bg-white focus:ring-2 focus:ring-blue-400/50 transition" />
          </div>
        </div>

        <p *ngIf="error" class="mt-3 text-sm font-medium text-red-600 text-center animate-fade-up" role="alert">{{ error }}</p>

        <!-- Keypad -->
        <div class="grid grid-cols-3 gap-2 mt-4 select-none">
          <button *ngFor="let k of keys" type="button" (click)="press(k)"
                  (pointerdown)="k === 'del' && startClearTimer()" (pointerup)="stopClearTimer()" (pointerleave)="stopClearTimer()"
                  class="h-[52px] rounded-2xl bg-white/75 text-[24px] font-medium text-slate-900
                         shadow-[0_1px_0_rgba(15,23,42,0.06)] hover:bg-white active:scale-[0.9] active:bg-slate-100
                         transition-transform duration-150 ease-spring"
                  [attr.aria-label]="k === 'del' ? ('Delete digit (hold to clear)' | t) : k">
            <i *ngIf="k === 'del'; else digit" class="fas fa-delete-left text-xl text-slate-600"></i>
            <ng-template #digit>{{ k | digits }}</ng-template>
          </button>
        </div>

        <!-- Actions -->
        <div class="flex gap-2 mt-3">
          <button *ngIf="!editing" type="button" (click)="save(true)" [disabled]="saving"
                  [title]="'Save & add another' | t" [attr.aria-label]="'Save & add another' | t"
                  class="h-14 w-14 shrink-0 grid place-items-center rounded-2xl bg-slate-500/10 text-slate-700 hover:bg-slate-500/20 active:scale-90 transition">
            <i class="fas fa-layer-group"></i>
          </button>
          <button type="submit" [disabled]="saving"
                  class="relative flex-1 h-14 overflow-hidden rounded-2xl text-white text-[17px] font-semibold
                         active:scale-[0.97] transition-all duration-300 ease-smooth"
                  [style.background]="canSave ? style.gradient : '#cbd5e1'"
                  [style.boxShadow]="canSave ? '0 10px 24px ' + style.shadow : 'none'">
            <span *ngIf="canSave && !saving" class="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-white/30 blur-md animate-shine"></span>
            <span class="relative inline-flex items-center gap-2">
              <i *ngIf="saving" class="fas fa-circle-notch animate-spin"></i>
              {{ saving ? ('Saving…' | t) : primaryLabel }}
            </span>
          </button>
        </div>
      </form>
    </div>
  `
})
export class QuickAddSheetComponent {
  @ViewChild('smartInput') smartInput?: ElementRef<HTMLInputElement>;
  @ViewChild('dateInput') dateInput?: ElementRef<HTMLInputElement>;

  readonly keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'];
  readonly relations = ['Friend', 'Family', 'Colleague', 'Relative', 'Other'];

  open = false;
  closing = false;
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
  showSmart = false;
  error = '';
  saving = false;
  shake = false;

  people: Person[] = [];
  showNewPerson = false;
  newName = '';
  newMobile = '';
  newRelation = 'Friend';
  addingPerson = false;

  today = todayLocalISO();

  private clearTimer?: ReturnType<typeof setTimeout>;
  private closeTimer?: ReturnType<typeof setTimeout>;

  constructor(
    private quickAdd: QuickAddService,
    private transactionService: TransactionService,
    private peopleService: PeopleService,
    private toast: ToastService,
    private i18n: I18nService
  ) {
    effect(() => {
      const options = this.quickAdd.state();
      if (options) this.start(options);
      else { this.open = false; this.closing = false; }
      document.body.style.overflow = options ? 'hidden' : '';
    }, { allowSignalWrites: true });
  }

  // ---------- Keyboard (desktop) ----------

  @HostListener('document:keydown', ['$event'])
  onKey(e: KeyboardEvent): void {
    if (!this.open || this.closing) return;
    if (e.key === 'Escape') { this.close(); return; }
    const target = e.target as HTMLElement;
    if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (/^[0-9]$/.test(e.key) || e.key === '.') { e.preventDefault(); this.press(e.key); }
    else if (e.key === 'Backspace') { e.preventDefault(); this.press('del'); }
    else if (e.key === 'Enter') { e.preventDefault(); this.save(false); }
  }

  // ---------- Derived ----------

  get style(): KindStyle { return KIND_STYLES[this.kind]; }

  get kindOptions(): SegmentOption<EntryKind>[] {
    const lock = (id: EntryKind) => this.lockedToLoan && id !== this.kind;
    return [
      { id: 'expense', label: this.i18n.t('Expense'), disabled: lock('expense') },
      { id: 'income', label: this.i18n.t('Income'), disabled: lock('income') },
      { id: 'lent', label: this.i18n.t('Lent'), disabled: lock('lent') },
      { id: 'borrowed', label: this.i18n.t('Borrowed'), disabled: lock('borrowed') }
    ];
  }

  get sheetTitle(): string {
    if (this.editing) return this.i18n.t({ expense: 'Edit expense', income: 'Edit income', lent: 'Edit loan given', borrowed: 'Edit loan taken' }[this.kind]);
    return this.i18n.t({ expense: 'New expense', income: 'New income', lent: 'Lend money', borrowed: 'Borrow money' }[this.kind]);
  }

  get kindTitle(): string {
    return this.i18n.t({ expense: 'Expense', income: 'Income', lent: 'Loan given', borrowed: 'Loan taken' }[this.kind]);
  }

  get dateLabel(): string {
    const iso = this.dateValue() + 'T00:00:00Z';
    if (this.dateMode === 'today') return this.i18n.t('Today, {date}', { date: this.i18n.date(iso, 'dm') });
    if (this.dateMode === 'yesterday') return this.i18n.t('Yesterday, {date}', { date: this.i18n.date(iso, 'dm') });
    return this.i18n.date(iso, 'wdm');
  }

  get customDateLabel(): string {
    return this.i18n.date(this.customDate + 'T00:00:00Z', 'dm');
  }

  get amount(): number | null {
    const n = Number(this.amountText);
    return this.amountText !== '' && Number.isFinite(n) && n > 0 ? round2(n) : null;
  }

  /** Typed amount with Indian grouping, keeping a trailing "." or typed decimals. */
  get displayChars(): string[] {
    if (!this.amountText) return [];
    const [int, dec] = this.amountText.split('.');
    const grouped = this.i18n.num(Number(int || '0'), 0);
    return [...(dec !== undefined ? `${grouped}.${this.i18n.digits(dec)}` : grouped)];
  }

  get amountFontSize(): number {
    const len = this.displayChars.length;
    if (len <= 5) return 64;
    if (len <= 7) return 54;
    if (len <= 9) return 46;
    return 38;
  }

  get amountHint(): string {
    if (this.editing && this.lockedToLoan) {
      return this.i18n.t('₹{n} already repaid', { n: this.fmt(repaidAmount(this.editing)) });
    }
    return this.i18n.t(this.style.hint);
  }

  get primaryLabel(): string {
    if (this.editing) return this.i18n.t('Save changes');
    if (this.amount === null) return this.i18n.t('Enter amount');
    if (this.isLoan && !this.personId) return this.i18n.t('Choose a person');
    return this.i18n.t('Add ₹{n}', { n: this.fmt(this.amount) });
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
  trackIndex(i: number): number { return i; }
  private fmt(n: number): string { return this.i18n.num(n, 2); }

  // ---------- Lifecycle ----------

  private start(options: QuickAddOptions): void {
    clearTimeout(this.closeTimer);
    this.reset();
    this.open = true;
    this.closing = false;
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
    this.showSmart = false;
    this.error = '';
    this.saving = false;
    this.showNewPerson = false;
    this.newName = '';
    this.newMobile = '';
    this.newRelation = 'Friend';
  }

  /** Plays the slide-down, then really closes. */
  close(): void {
    if (this.closing) return;
    this.closing = true;
    this.closeTimer = setTimeout(() => this.quickAdd.close(), 200);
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

  pickCategory(name: string): void {
    this.category = name;
    this.tap();
  }

  pickPerson(p: Person): void {
    this.personId = p._id!;
    this.showNewPerson = false;
    this.error = '';
    this.tap();
  }

  openDatePicker(): void {
    const input = this.dateInput?.nativeElement as (HTMLInputElement & { showPicker?: () => void }) | undefined;
    try {
      if (input?.showPicker) input.showPicker();
      else input?.focus();
    } catch {
      input?.focus();
    }
  }

  // ---------- Keypad ----------

  press(key: string): void {
    this.error = '';
    let text = this.amountText;
    if (key === 'del') {
      text = text.slice(0, -1);
    } else if (key === '.') {
      if (text.includes('.')) return this.bump();
      text = (text || '0') + '.';
    } else {
      const [int, dec] = text.split('.');
      if (dec !== undefined && dec.length >= 2) return this.bump();
      if (dec === undefined && int.length >= MAX_INTEGER_DIGITS) return this.bump();
      text = text === '0' ? key : text + key;
    }
    this.amountText = text;
    this.tap();
  }

  startClearTimer(): void {
    this.clearTimer = setTimeout(() => { this.amountText = ''; this.tap(20); }, 550);
  }

  stopClearTimer(): void {
    clearTimeout(this.clearTimer);
  }

  /** Small vibration on Android (ignored elsewhere). */
  private tap(ms = 8): void {
    try { navigator.vibrate?.(ms); } catch { /* not supported */ }
  }

  /** Shake the amount to say "no". */
  private bump(): void {
    this.shake = false;
    setTimeout(() => { this.shake = true; setTimeout(() => this.shake = false, 450); });
    this.tap(30);
  }

  // ---------- Smart entry ----------

  toggleSmart(): void {
    this.showSmart = !this.showSmart;
    if (this.showSmart) setTimeout(() => this.smartInput?.nativeElement.focus(), 50);
  }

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
        this.error = err.error?.message || this.i18n.t('Could not add person');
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
    return this.customDate || todayLocalISO();
  }

  save(keepOpen: boolean): void {
    if (this.saving) return;
    if (!this.canSave) {
      this.error = this.i18n.t(this.amount === null ? 'Enter an amount' : this.isLoan && !this.personId ? 'Choose who the loan is with' : 'Pick a date');
      this.bump();
      return;
    }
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
        this.toast.show(this.editing ? this.i18n.t('Saved') : this.i18n.t('{kind} added · ₹{n}', { kind: this.kindTitle, n: this.fmt(payload.amount) }));
        this.tap(15);
        if (keepOpen) {
          const kind = this.kind;
          const personId = this.personId;
          this.reset();
          this.kind = kind;
          this.personId = this.isLoan ? personId : '';
          this.category = this.recent(kind)[0] || '';
        } else {
          this.close();
        }
      },
      error: err => {
        this.saving = false;
        this.error = err.error?.message || this.i18n.t('Could not save. Please try again.');
        this.bump();
      }
    });
  }

  remove(): void {
    const t = this.editing;
    if (!t?._id || !confirm(this.i18n.t('Delete this transaction?'))) return;
    this.saving = true;
    this.transactionService.deleteTransaction(t._id).subscribe({
      next: () => {
        this.quickAdd.notifyChanged();
        this.toast.show(this.i18n.t('Deleted'));
        this.close();
      },
      error: err => {
        this.saving = false;
        this.error = err.error?.message || this.i18n.t('Could not delete. Please try again.');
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
