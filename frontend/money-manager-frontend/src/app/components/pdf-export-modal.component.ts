import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatDialogRef } from '@angular/material/dialog';
import { PdfExportService } from '../services/pdf-export.service';
import { TransactionService } from '../services/transaction.service';
import { ToastService } from '../services/toast.service';

import { localDay, todayLocalISO } from '../services/money-calc';
import { SegmentedComponent, SegmentOption } from './segmented.component';
import { I18nService } from '../services/i18n.service';
import { I18N_PIPES } from '../services/i18n.pipes';

@Component({
  selector: 'app-pdf-export-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, SegmentedComponent, ...I18N_PIPES],
  template: `
    <div class="p-5 sm:p-6">
      <div class="flex items-center justify-between mb-5">
        <div class="flex items-center gap-3">
          <span class="h-11 w-11 grid place-items-center rounded-2xl text-white bg-gradient-to-br from-orange-400 to-rose-500 shadow-lg shadow-orange-500/30">
            <i class="fas fa-file-pdf"></i>
          </span>
          <div>
            <h2 class="text-xl font-bold tracking-tight text-slate-900">{{ 'PDF report' | t }}</h2>
            <p class="text-sm text-slate-500">{{ 'Download a statement of your entries' | t }}</p>
          </div>
        </div>
        <button (click)="close()" [attr.aria-label]="'Close' | t"
                class="h-9 w-9 grid place-items-center rounded-full bg-slate-500/10 text-slate-600 hover:bg-slate-500/20 active:scale-90 transition">
          <i class="fas fa-xmark"></i>
        </button>
      </div>

      <app-segmented class="block mb-4" [label]="'Report period' | t" [options]="filterOptions" [value]="filterType"
                     (valueChange)="filterType = $event; onFilterTypeChange()"></app-segmented>

      <div *ngIf="filterType === 'month'" class="animate-fade-up">
        <label class="block text-sm font-semibold text-slate-700 mb-1.5" for="pdf-month">{{ 'Month' | t }}</label>
        <input id="pdf-month" type="month" [(ngModel)]="selectedMonth" (change)="onDateChange()" class="ios-input" />
      </div>

      <div *ngIf="filterType === 'range'" class="space-y-3 animate-fade-up">
        <div class="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
          <button *ngFor="let p of presets" type="button" (click)="setQuickRange(p.id)"
                  class="shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold transition active:scale-95"
                  [ngClass]="rangePreset === p.id ? 'bg-gradient-to-r from-orange-400 to-rose-500 text-white shadow' : 'bg-white/80 text-slate-600'">
            {{ p.label | t }}
          </button>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <label class="block">
            <span class="block text-sm font-semibold text-slate-700 mb-1.5">{{ 'From' | t }}</span>
            <input type="date" [(ngModel)]="startDate" (change)="onDateChange()" [disabled]="rangePreset !== 'custom'"
                   class="ios-input disabled:opacity-60" />
          </label>
          <label class="block">
            <span class="block text-sm font-semibold text-slate-700 mb-1.5">{{ 'To' | t }}</span>
            <input type="date" [(ngModel)]="endDate" (change)="onDateChange()" [disabled]="rangePreset !== 'custom'"
                   class="ios-input disabled:opacity-60" />
          </label>
        </div>
      </div>

      <div *ngIf="transactionCount !== null" class="mt-4 flex items-center gap-3 rounded-2xl px-4 py-3 animate-fade-up"
           [ngClass]="transactionCount > 0 ? 'bg-blue-500/10 text-blue-800' : 'bg-slate-500/10 text-slate-600'">
        <span class="text-2xl font-bold tabular-nums">{{ transactionCount | num:0 }}</span>
        <span class="text-sm">{{ (transactionCount === 1 ? 'entry will be in the report' : 'entries will be in the report') | t }}</span>
      </div>

      <div class="flex gap-2 mt-5">
        <button (click)="close()" class="px-5 h-[52px] rounded-2xl font-semibold bg-slate-500/10 text-slate-700 hover:bg-slate-500/20 transition">{{ 'Cancel' | t }}</button>
        <button (click)="generatePDF()" [disabled]="!canGenerate() || loading"
                class="relative flex-1 h-[52px] overflow-hidden rounded-2xl text-white font-semibold
                       bg-gradient-to-r from-orange-400 to-rose-500 shadow-lg shadow-orange-500/30
                       active:scale-[0.98] transition disabled:opacity-50 disabled:shadow-none">
          <span *ngIf="canGenerate() && !loading" class="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-white/25 blur-md animate-shine"></span>
          <span class="relative inline-flex items-center gap-2">
            <i class="fas" [ngClass]="loading ? 'fa-circle-notch animate-spin' : 'fa-download'"></i>
            {{ (loading ? 'Generating…' : 'Download PDF') | t }}
          </span>
        </button>
      </div>
    </div>
  `
})
export class PdfExportModalComponent {
  filterType: 'month' | 'range' = 'month';
  get filterOptions(): SegmentOption<'month' | 'range'>[] {
    return [
      { id: 'month', label: this.i18n.t('By month') },
      { id: 'range', label: this.i18n.t('Date range') }
    ];
  }
  readonly presets: { id: '3months' | '6months' | 'year' | 'custom'; label: string }[] = [
    { id: '3months', label: 'Last 3 months' },
    { id: '6months', label: 'Last 6 months' },
    { id: 'year', label: 'This year' },
    { id: 'custom', label: 'Custom' }
  ];
  selectedMonth: string = todayLocalISO().substring(0, 7);
  startDate: string = '';
  endDate: string = '';
  rangePreset: '3months' | '6months' | 'year' | 'custom' = '3months';
  transactionCount: number | null = null;
  loading = false;
  transactions: any[] = [];

  constructor(
    public dialogRef: MatDialogRef<PdfExportModalComponent>,
    private pdfExportService: PdfExportService,
    private transactionService: TransactionService,
    private toastService: ToastService,
    public i18n: I18nService
  ) {
    this.loadTransactions();
    this.setQuickRange('3months');
  }

  onFilterTypeChange(): void {
    this.updateTransactionCount();
  }

  onDateChange(): void {
    if (this.filterType === 'range' && this.startDate && this.endDate) {
      this.rangePreset = 'custom';
    }
    this.updateTransactionCount();
  }

  setQuickRange(preset: '3months' | '6months' | 'year' | 'custom'): void {
    this.rangePreset = preset;
    const today = new Date();
    const endDate = new Date(today);
    let startDate = new Date(today);

    switch (preset) {
      case '3months':
        startDate.setMonth(today.getMonth() - 3);
        break;
      case '6months':
        startDate.setMonth(today.getMonth() - 6);
        break;
      case 'year':
        startDate = new Date(today.getFullYear(), 0, 1);
        break;
      case 'custom':
        return;
    }

    this.startDate = localDay(startDate);
    this.endDate = localDay(endDate);
    this.updateTransactionCount();
  }

  loadTransactions(): void {
    this.transactionService.getTransactions().subscribe({
      next: (transactions) => {
        this.transactions = transactions;
        this.updateTransactionCount();
      },
      error: (err) => console.error('Error loading transactions:', err)
    });
  }

  updateTransactionCount(): void {
    if (this.filterType === 'month' && this.selectedMonth) {
      this.transactionCount = this.transactions.filter(t => 
        t.date.substring(0, 7) === this.selectedMonth
      ).length;
    } else if (this.filterType === 'range' && this.startDate && this.endDate) {
      const start = new Date(this.startDate);
      const end = new Date(this.endDate);
      this.transactionCount = this.transactions.filter(t => {
        const tDate = new Date(t.date);
        return tDate >= start && tDate <= end;
      }).length;
    } else {
      this.transactionCount = null;
    }
  }

  canGenerate(): boolean {
    if (this.filterType === 'month') {
      return !!this.selectedMonth && this.transactionCount! > 0;
    }
    return !!this.startDate && !!this.endDate && this.transactionCount! > 0;
  }

  generatePDF(): void {
    if (!this.canGenerate()) return;

    this.loading = true;
    this.toastService.show(this.i18n.t('Generating PDF…'));

    setTimeout(() => {
      try {
        if (this.filterType === 'month') {
          this.pdfExportService.generateTransactionPDF({
            transactions: this.transactions,
            month: this.selectedMonth
          });
        } else {
          this.pdfExportService.generateTransactionPDF({
            transactions: this.transactions,
            startDate: new Date(this.startDate),
            endDate: new Date(this.endDate)
          });
        }
        this.toastService.show(this.i18n.t('PDF downloaded'));
        this.close();
      } catch (error) {
        console.error('Error generating PDF:', error);
        this.toastService.show(this.i18n.t('Failed to generate PDF'));
      } finally {
        this.loading = false;
      }
    }, 500);
  }

  close(): void {
    this.dialogRef.close();
  }
}
