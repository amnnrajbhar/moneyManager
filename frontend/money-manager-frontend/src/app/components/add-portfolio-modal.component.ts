import { Component, Inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { Portfolio } from '../services/portfolio.service';

import { todayLocalISO } from '../services/money-calc';
import { I18N_PIPES } from '../services/i18n.pipes';

@Component({
  selector: 'app-add-portfolio-modal',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, ...I18N_PIPES],
  template: `
    <div class="w-full">
      <div class="px-5 pt-5 pb-2 sm:px-6">
        <div class="flex items-center justify-between">
          <h2 class="text-xl font-bold tracking-tight text-slate-900"><span class="mr-1">📈</span>{{ (isEdit ? 'Edit Investment' : 'Add Investment') | t }}</h2>
          <button
            type="button"
            (click)="onCancel()"
            class="h-9 w-9 grid place-items-center rounded-full bg-slate-500/10 text-slate-600 hover:bg-slate-500/20 active:scale-90 transition" [attr.aria-label]="'Close' | t"
          >
            <svg class="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
            </svg>
          </button>
        </div>
      </div>
      
      <div class="px-5 pb-5 pt-3 sm:px-6">
        <form [formGroup]="portfolioForm" (ngSubmit)="onSubmit()" class="space-y-4">
          <div>
            <label class="block text-sm font-semibold text-slate-700 mb-1.5">{{ 'Investment Name' | t }}</label>
            <input
              formControlName="name"
              type="text"
              class="ios-input"
              [placeholder]="'e.g., RELIANCE, SBI Bluechip Fund' | t"
            />
          </div>

          <div>
            <label class="block text-sm font-semibold text-slate-700 mb-1.5">{{ 'Type' | t }}</label>
            <select
              formControlName="type"
              class="ios-input"
            >
              <option value="stocks">📈 {{ 'Stocks' | t }}</option>
              <option value="mutual_funds">🐷 {{ 'Mutual Funds' | t }}</option>
              <option value="bonds">📜 {{ 'Bonds' | t }}</option>
              <option value="crypto">₿ {{ 'Crypto' | t }}</option>
              <option value="other">🪙 {{ 'Other' | t }}</option>
            </select>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-sm font-semibold text-slate-700 mb-1.5">{{ 'Quantity' | t }}</label>
              <input
                formControlName="quantity"
                type="number"
                class="ios-input"
                [placeholder]="'Units' | t"
              />
            </div>

            <div>
              <label class="block text-sm font-semibold text-slate-700 mb-1.5">{{ 'Purchase Date' | t }}</label>
              <input
                formControlName="date"
                type="date"
                class="ios-input"
              />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-sm font-semibold text-slate-700 mb-1.5">{{ 'Buy Price (₹)' | t }}</label>
              <input
                formControlName="buyPrice"
                type="number"
                step="0.01"
                class="ios-input"
                placeholder="0.00"
              />
            </div>

            <div>
              <label class="block text-sm font-semibold text-slate-700 mb-1.5">{{ 'Current Price (₹)' | t }}</label>
              <input
                formControlName="currentPrice"
                type="number"
                step="0.01"
                class="ios-input"
                placeholder="0.00"
              />
            </div>
          </div>

          <div class="flex gap-2 pt-4">
            <button
              type="button"
              (click)="onCancel()"
              class="flex-1 h-[52px] rounded-2xl font-semibold bg-slate-500/10 text-slate-700 hover:bg-slate-500/20 transition"
            >
              {{ 'Cancel' | t }}
            </button>
            <button
              type="submit"
              [disabled]="portfolioForm.invalid"
              class="flex-1 h-[52px] rounded-2xl font-semibold text-white bg-gradient-to-r from-blue-500 via-indigo-500 to-violet-600 shadow-lg shadow-indigo-500/30 active:scale-[0.98] transition disabled:opacity-50 disabled:shadow-none"
            >
              {{ (isEdit ? 'Save changes' : 'Add Investment') | t }}
            </button>
          </div>
        </form>
      </div>
    </div>
  `
})
export class AddPortfolioModalComponent {
  portfolioForm: FormGroup;
  isEdit = false;

  constructor(
    private fb: FormBuilder,
    private dialogRef: MatDialogRef<AddPortfolioModalComponent>,
    @Inject(MAT_DIALOG_DATA) public data: { item?: Portfolio } | null
  ) {
    const item = data?.item;
    this.isEdit = !!item;
    this.portfolioForm = this.fb.group({
      name: [item?.name ?? '', Validators.required],
      type: [item?.type ?? 'stocks', Validators.required],
      quantity: [item?.quantity ?? 1, [Validators.required, Validators.min(0.0001)]],
      buyPrice: [item?.buyPrice ?? '', [Validators.required, Validators.min(0)]],
      currentPrice: [item?.currentPrice ?? '', [Validators.required, Validators.min(0)]],
      // Stored dates are calendar days at UTC midnight
      date: [item ? new Date(item.date).toISOString().slice(0, 10) : todayLocalISO(), Validators.required]
    });
  }

  onSubmit(): void {
    if (this.portfolioForm.valid) {
      this.dialogRef.close(this.portfolioForm.value);
    }
  }

  onCancel(): void {
    this.dialogRef.close();
  }
}