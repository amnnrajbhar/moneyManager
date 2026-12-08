import { Injectable, signal } from '@angular/core';
import { Subject } from 'rxjs';
import { Transaction } from './transaction.service';
import { EntryKind } from './categories';

export interface QuickAddOptions {
  /** Start on this tab (expense / income / lent / borrowed). */
  kind?: EntryKind;
  /** Pre-select a person (for loans). */
  personId?: string;
  /** Edit this transaction instead of creating a new one. */
  transaction?: Transaction;
}

/** Opens the Quick Add sheet from anywhere and tells pages when data changed. */
@Injectable({ providedIn: 'root' })
export class QuickAddService {
  readonly state = signal<QuickAddOptions | null>(null);

  /** Fires after anything is saved or deleted, so pages can reload. */
  readonly changed$ = new Subject<void>();

  open(options: QuickAddOptions = {}): void {
    this.state.set(options);
  }

  edit(transaction: Transaction): void {
    this.state.set({ transaction });
  }

  close(): void {
    this.state.set(null);
  }

  notifyChanged(): void {
    this.changed$.next();
  }
}
