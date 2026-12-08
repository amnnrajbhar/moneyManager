import { Component, OnInit } from '@angular/core';
import { I18nService } from '../services/i18n.service';
import { I18N_PIPES } from '../services/i18n.pipes';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { BaseChartDirective } from 'ng2-charts';
import { Chart, ChartData, ChartConfiguration, registerables } from 'chart.js';
import { AddPortfolioModalComponent } from './add-portfolio-modal.component';
import { PortfolioService, Portfolio } from '../services/portfolio.service';
import { ToastService } from '../services/toast.service';
import { SeoService } from '../services/seo.service';
import {
  HoldingStats, holdingStats, portfolioStats, priceAgeDays, isPriceStale, STALE_PRICE_DAYS
} from '../services/money-calc';

Chart.register(...registerables);

@Component({
  selector: 'app-portfolio',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, BaseChartDirective, ...I18N_PIPES],
  template: `
    <div class="min-h-screen" style="padding-bottom: var(--tabbar-space)">
      <!-- Responsive Navigation -->
      <header class="max-w-7xl mx-auto px-4 lg:px-6 pt-6 animate-pop">
        <p class="caption font-medium">{{ 'Your investments' | t }}</p>
        <h1 class="large-title">{{ 'Invest' | t }}</h1>
      </header>

      <!-- Main Content - Responsive Container -->
      <div class="max-w-7xl mx-auto py-4 sm:py-6 lg:py-8 px-3 sm:px-4 lg:px-6">
        <!-- Portfolio Summary - Responsive Grid -->
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 lg:gap-6 mb-4 sm:mb-6 lg:mb-8">
          <!-- Total Investment Card -->
          <div class="glass p-4 sm:p-6">
            <div class="flex items-center justify-between">
              <div class="flex-1 min-w-0">
                <p class="text-xs sm:text-sm font-medium text-gray-600 mb-1">{{ 'Total Investment' | t }}</p>
                <p class="text-lg sm:text-xl lg:text-2xl font-bold text-blue-600 truncate">
                  <i class="fas fa-indian-rupee-sign mr-1 sm:mr-2"></i>{{ formatIndianCurrency(totalInvestment) }}
                </p>
              </div>
              <div class="w-10 h-10 sm:w-12 sm:h-12 bg-blue-500 rounded-lg sm:rounded-xl flex items-center justify-center flex-shrink-0 ml-3">
                <i class="fas fa-coins text-white text-sm sm:text-lg"></i>
              </div>
            </div>
          </div>

          <!-- Current Value Card -->
          <div class="glass p-4 sm:p-6">
            <div class="flex items-center justify-between">
              <div class="flex-1 min-w-0">
                <p class="text-xs sm:text-sm font-medium text-gray-600 mb-1">{{ 'Current Value' | t }}</p>
                <p class="text-lg sm:text-xl lg:text-2xl font-bold text-green-600 truncate">
                  <i class="fas fa-indian-rupee-sign mr-1 sm:mr-2"></i>{{ formatIndianCurrency(currentValue) }}
                </p>
              </div>
              <div class="w-10 h-10 sm:w-12 sm:h-12 bg-green-500 rounded-lg sm:rounded-xl flex items-center justify-center flex-shrink-0 ml-3">
                <i class="fas fa-chart-line text-white text-sm sm:text-lg"></i>
              </div>
            </div>
          </div>

          <!-- P&L Card -->
          <div class="glass p-4 sm:p-6 sm:col-span-2 lg:col-span-1">
            <div class="flex items-center justify-between">
              <div class="flex-1 min-w-0">
                <p class="text-xs sm:text-sm font-medium text-gray-600 mb-1">P&L</p>
                <p class="text-lg sm:text-xl lg:text-2xl font-bold truncate" [class]="profitLoss >= 0 ? 'text-green-600' : 'text-red-600'">
                  {{ profitLoss >= 0 ? '+' : '-' }}<i class="fas fa-indian-rupee-sign mr-1"></i>{{ formatIndianCurrency(Math.abs(profitLoss)) }}
                </p>
                <p *ngIf="profitPercent !== null" class="text-xs sm:text-sm font-medium" [class]="profitLoss >= 0 ? 'text-green-600' : 'text-red-600'">
                  {{ profitLoss >= 0 ? '+' : '' }}{{ profitPercent | num }}%
                </p>
              </div>
              <div class="w-10 h-10 sm:w-12 sm:h-12 rounded-lg sm:rounded-xl flex items-center justify-center flex-shrink-0 ml-3" [class]="profitLoss >= 0 ? 'bg-green-500' : 'bg-red-500'">
                <i class="fas text-white text-sm sm:text-lg" [class]="profitLoss >= 0 ? 'fa-arrow-up' : 'fa-arrow-down'"></i>
              </div>
            </div>
          </div>
        </div>

        <!-- Portfolio Chart - Responsive -->
        <div class="glass p-4 sm:p-6 mb-4 sm:mb-6 lg:mb-8">
          <h3 class="text-base sm:text-lg font-semibold text-gray-900 mb-4">{{ 'Portfolio Allocation' | t }}</h3>
          <div class="h-48 sm:h-56 lg:h-64">
            <canvas baseChart
              [data]="portfolioChartData"
              [type]="'doughnut'"
              [options]="chartOptions">
            </canvas>
          </div>
        </div>

        <!-- Add Portfolio Button - Responsive -->
        <div class="mb-4 sm:mb-6 lg:mb-8 flex justify-center">
          <button
            (click)="openAddPortfolioModal()"
            class="group relative px-6 sm:px-8 py-3 sm:py-4 bg-gradient-to-r from-blue-600 to-purple-600 text-white font-semibold rounded-xl sm:rounded-2xl hover:shadow-xl hover:shadow-blue-500/25 transition-all duration-300 hover:-translate-y-1 flex items-center space-x-2 sm:space-x-3"
          >
            <i class="fas fa-plus group-hover:rotate-90 transition-transform duration-300 text-sm sm:text-base"></i>
            <span class="text-sm sm:text-base">{{ 'Add Investment' | t }}</span>
          </button>
        </div>

        <!-- Stale price reminder -->
        <div *ngIf="staleCount > 0" class="mb-4 flex items-start gap-3 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-800">
          <i class="fas fa-clock mt-0.5"></i>
          <p>
            <span class="font-semibold">{{ i18n.plural(staleCount, '{n} price is older than {d} days.', '{n} prices are older than {d} days.', { d: i18n.num(staleDays, 0) }) }}</span>
            Update them so your portfolio value and net worth stay accurate.
          </p>
        </div>

        <!-- Portfolio List - Responsive -->
        <div class="glass overflow-hidden">
          <div class="px-4 sm:px-6 py-3 sm:py-4 border-b border-gray-200/50">
            <h3 class="text-base sm:text-lg font-semibold text-gray-900">{{ 'My Investments' | t }}</h3>
          </div>
          
          <!-- Investment Items - Responsive List -->
          <div class="divide-y divide-gray-200/50">
            <div *ngFor="let item of portfolioItems; trackBy: trackById" class="px-4 sm:px-6 py-3 sm:py-4 hover:bg-gray-50/50 transition-colors duration-200">
              <div class="flex items-center justify-between">
                <div class="flex items-center space-x-3 sm:space-x-4 flex-1 min-w-0">
                  <div class="w-10 h-10 sm:w-12 sm:h-12 rounded-lg sm:rounded-xl flex items-center justify-center flex-shrink-0" [class]="getTypeColor(item.type)">
                    <i class="fas text-white text-sm sm:text-base" [class]="getTypeIcon(item.type)"></i>
                  </div>
                  <div class="flex-1 min-w-0">
                    <h4 class="text-sm sm:text-base font-semibold text-gray-900 truncate">{{ item.name }}</h4>
                    <p class="text-xs sm:text-sm text-gray-500">{{ typeLabel(item.type) | t }} • {{ '{n} units' | t:{ n: i18n.num(item.quantity, 4) } }}</p>
                    <p class="text-xs text-gray-500">
                      {{ 'Bought ₹{a} → Now ₹{b}' | t:{ a: formatIndianCurrency(item.buyPrice), b: formatIndianCurrency(item.currentPrice) } }}
                    </p>
                    <p class="text-xs" [class]="isStale(item) ? 'text-orange-600 font-medium' : 'text-gray-400'">
                      <i class="fas fa-clock mr-1"></i>{{ priceAgeLabel(item) }}
                    </p>
                  </div>
                </div>
                <div class="text-right flex-shrink-0 ml-3">
                  <div class="text-sm sm:text-lg font-bold" [class]="stats(item).profit >= 0 ? 'text-green-600' : 'text-red-600'">
                    <i class="fas fa-indian-rupee-sign mr-1"></i>{{ formatIndianCurrency(stats(item).value) }}
                  </div>
                  <div class="text-xs sm:text-sm" [class]="stats(item).profit >= 0 ? 'text-green-600' : 'text-red-600'">
                    {{ stats(item).profit >= 0 ? '+' : '-' }}{{ formatIndianCurrency(Math.abs(stats(item).profit)) }}
                    <span *ngIf="stats(item).profitPercent !== null">({{ stats(item).profit >= 0 ? '+' : '' }}{{ stats(item).profitPercent | num }}%)</span>
                  </div>
                  <div class="flex justify-end gap-3 mt-1">
                    <button (click)="startPriceEdit(item)" class="text-xs text-green-600 hover:text-green-800 font-medium transition-colors duration-200">
                      Update price
                    </button>
                    <button (click)="openEditModal(item)" class="text-xs text-blue-500 hover:text-blue-700 transition-colors duration-200">
                      Edit
                    </button>
                    <button (click)="deletePortfolioItem(item._id!)" class="text-xs text-red-500 hover:text-red-700 transition-colors duration-200">
                      Delete
                    </button>
                  </div>
                </div>
              </div>

              <!-- Inline price update -->
              <form *ngIf="editingPriceId === item._id" (ngSubmit)="savePrice(item)"
                    class="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-green-50 border border-green-200 p-3">
                <label [for]="'price-' + item._id" class="text-xs font-medium text-gray-700">{{ 'Current price per unit (₹)' | t }}</label>
                <input
                  [id]="'price-' + item._id"
                  name="price"
                  type="number"
                  step="0.01"
                  min="0"
                  inputmode="decimal"
                  [(ngModel)]="priceInput"
                  (keydown.escape)="cancelPriceEdit()"
                  class="w-32 px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                  autofocus
                />
                <span *ngIf="previewValue(item) !== null" class="text-xs text-gray-600">
                  = ₹{{ formatIndianCurrency(previewValue(item)!) }}
                </span>
                <div class="flex gap-2 ml-auto">
                  <button type="button" (click)="cancelPriceEdit()" class="px-3 py-1.5 text-xs rounded-lg bg-white border border-gray-300 text-gray-700 hover:bg-gray-100">
                    Cancel
                  </button>
                  <button type="submit" [disabled]="savingPrice || previewValue(item) === null"
                          class="px-3 py-1.5 text-xs rounded-lg bg-green-600 text-white hover:bg-green-700 disabled:opacity-50">
                    {{ (savingPrice ? 'Saving…' : 'Save') | t }}
                  </button>
                </div>
              </form>
            </div>
          </div>

          <!-- Empty State - Responsive -->
          <div *ngIf="portfolioItems.length === 0" class="px-4 sm:px-6 py-8 sm:py-12 text-center">
            <div class="w-12 h-12 sm:w-16 sm:h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-3 sm:mb-4">
              <i class="fas fa-chart-pie text-gray-400 text-lg sm:text-2xl"></i>
            </div>
            <h3 class="text-base sm:text-lg font-medium text-gray-900 mb-2">{{ 'No investments yet' | t }}</h3>
            <p class="text-sm text-gray-500 mb-3 sm:mb-4">{{ 'Start building your portfolio by adding your first investment!' | t }}</p>
            <button
              (click)="openAddPortfolioModal()"
              class="inline-flex items-center px-3 sm:px-4 py-2 bg-blue-600 text-white text-xs sm:text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors duration-200"
            >
              Add Investment
            </button>
          </div>
        </div>
      </div>
    </div>
  `
})
export class PortfolioComponent implements OnInit {
  portfolioItems: Portfolio[] = [];
  totalInvestment = 0;
  currentValue = 0;
  profitLoss = 0;
  profitPercent: number | null = null;
  staleCount = 0;
  staleDays = STALE_PRICE_DAYS;
  Math = Math;

  editingPriceId: string | null = null;
  priceInput: number | string | null = null;
  savingPrice = false;

  portfolioChartData: ChartData<'doughnut'> = {
    labels: [],
    datasets: [{
      data: [],
      backgroundColor: ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6'],
      borderWidth: 0
    }]
  };

  chartOptions: ChartConfiguration['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'bottom'
      }
    }
  };

  constructor(
    private router: Router,
    private dialog: MatDialog,
    private portfolioService: PortfolioService,
    private toastService: ToastService,
    private seoService: SeoService,
    public i18n: I18nService
  ) {}

  ngOnInit(): void {
    this.seoService.updateMetaTags({
      title: 'Portfolio - Money Manager App',
      description: 'Track your investment portfolio with real-time profit/loss calculations. Monitor stocks, mutual funds, bonds, and crypto investments in one place.',
      url: 'https://moneymanager-jade.vercel.app/portfolio'
    });
    this.loadPortfolio();
  }

  loadPortfolio(): void {
    this.portfolioService.getPortfolioItems().subscribe({
      next: (items) => {
        this.portfolioItems = items;
        this.calculateTotals();
        this.updateChart();
      },
      error: (err) => console.error('Error loading portfolio:', err)
    });
  }

  calculateTotals(): void {
    const totals = portfolioStats(this.portfolioItems);
    this.totalInvestment = totals.invested;
    this.currentValue = totals.value;
    this.profitLoss = totals.profit;
    this.profitPercent = totals.profitPercent;
    this.staleCount = this.portfolioItems.filter(item => isPriceStale(item)).length;
  }

  stats(item: Portfolio): HoldingStats {
    return holdingStats(item);
  }

  isStale(item: Portfolio): boolean {
    return isPriceStale(item);
  }

  priceAgeLabel(item: Portfolio): string {
    const days = priceAgeDays(item);
    if (days === null) return this.i18n.t('Price never updated');
    if (days === 0) return this.i18n.t('Price updated today');
    if (days === 1) return this.i18n.t('Price updated yesterday');
    return this.i18n.t('Price updated {n} days ago', { n: this.i18n.num(days, 0) });
  }

  trackById(_: number, item: Portfolio): string | undefined {
    return item._id;
  }

  startPriceEdit(item: Portfolio): void {
    this.editingPriceId = item._id ?? null;
    this.priceInput = item.currentPrice;
  }

  cancelPriceEdit(): void {
    this.editingPriceId = null;
    this.priceInput = null;
  }

  /** Parsed price from the input, or null if it isn't a valid price. */
  private parsedPrice(): number | null {
    if (this.priceInput === null || this.priceInput === '') return null;
    const n = Number(this.priceInput);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }

  previewValue(item: Portfolio): number | null {
    const price = this.parsedPrice();
    return price === null ? null : holdingStats({ ...item, currentPrice: price }).value;
  }

  savePrice(item: Portfolio): void {
    const price = this.parsedPrice();
    if (price === null || !item._id) return;
    this.savingPrice = true;
    this.portfolioService.updatePrice(item._id, price).subscribe({
      next: (updated) => {
        this.replaceItem(updated);
        this.savingPrice = false;
        this.cancelPriceEdit();
        this.toastService.show(`${updated.name} price updated`);
      },
      error: (err) => {
        console.error('Error updating price:', err);
        this.savingPrice = false;
        this.toastService.show(err.error?.message || this.i18n.t('Failed to update price'));
      }
    });
  }

  openEditModal(item: Portfolio): void {
    this.cancelPriceEdit();
    this.dialog.open(AddPortfolioModalComponent, {
      width: '95%',
      maxWidth: '500px',
      panelClass: 'custom-dialog-container',
      data: { item }
    }).afterClosed().subscribe(result => {
      if (!result || !item._id) return;
      this.portfolioService.updatePortfolioItem(item._id, result).subscribe({
        next: (updated) => {
          this.replaceItem(updated);
          this.toastService.show(this.i18n.t('Investment updated'));
        },
        error: (err) => {
          console.error('Error updating investment:', err);
          this.toastService.show(err.error?.message || this.i18n.t('Failed to update investment'));
        }
      });
    });
  }

  private replaceItem(updated: Portfolio): void {
    this.portfolioItems = this.portfolioItems.map(i => i._id === updated._id ? updated : i);
    this.calculateTotals();
    this.updateChart();
  }

  updateChart(): void {
    const typeData = this.portfolioItems.reduce((acc, item) => {
      const value = holdingStats(item).value;
      acc[item.type] = (acc[item.type] || 0) + value;
      return acc;
    }, {} as Record<string, number>);

    this.portfolioChartData = {
      ...this.portfolioChartData,
      labels: Object.keys(typeData).map(type => this.i18n.t(this.typeLabel(type))),
      datasets: [{
        ...this.portfolioChartData.datasets[0],
        data: Object.values(typeData)
      }]
    };
  }

  openAddPortfolioModal(): void {
    const dialogRef = this.dialog.open(AddPortfolioModalComponent, {
      width: '95%',
      maxWidth: '500px',
      panelClass: 'custom-dialog-container',
      hasBackdrop: true,
      disableClose: false
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        this.addPortfolioItem(result);
      }
    });
  }

  addPortfolioItem(item: Portfolio): void {
    this.portfolioService.addPortfolioItem(item).subscribe({
      next: (newItem) => {
        this.portfolioItems = [...this.portfolioItems, newItem];
        this.calculateTotals();
        this.updateChart();
        this.toastService.show(this.i18n.t('Investment added'));
      },
      error: (err) => {
        console.error('Error adding portfolio item:', err);
        this.toastService.show(err.error?.message || this.i18n.t('Failed to add investment'));
      }
    });
  }

  getTypeColor(type: string): string {
    const colors = {
      stocks: 'bg-blue-500',
      mutual_funds: 'bg-green-500',
      bonds: 'bg-yellow-500',
      crypto: 'bg-purple-500',
      other: 'bg-gray-500'
    };
    return colors[type as keyof typeof colors] || 'bg-gray-500';
  }

  getTypeIcon(type: string): string {
    const icons = {
      stocks: 'fa-chart-line',
      mutual_funds: 'fa-piggy-bank',
      bonds: 'fa-certificate',
      crypto: 'fa-bitcoin',
      other: 'fa-coins'
    };
    return icons[type as keyof typeof icons] || 'fa-coins';
  }

  deletePortfolioItem(id: string): void {
    if (confirm(this.i18n.t('Delete this investment?'))) {
      this.portfolioService.deletePortfolioItem(id).subscribe({
        next: () => {
          this.portfolioItems = this.portfolioItems.filter(item => item._id !== id);
          this.calculateTotals();
          this.updateChart();
          this.toastService.show(this.i18n.t('Investment deleted'));
        },
        error: (err) => {
          console.error('Error deleting portfolio item:', err);
          this.toastService.show(err.error?.message || this.i18n.t('Failed to delete investment'));
        }
      });
    }
  }

  formatIndianCurrency(amount: number): string {
    return this.i18n.num(amount, 2);
  }

  typeLabel(type: string): string {
    return ({ stocks: 'Stocks', mutual_funds: 'Mutual Funds', bonds: 'Bonds', crypto: 'Crypto', other: 'Other' } as Record<string, string>)[type] || 'Other';
  }
}