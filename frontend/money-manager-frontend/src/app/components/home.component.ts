import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { SeoService } from '../services/seo.service';
import { AuthService } from '../services/auth.service';
import { I18nService } from '../services/i18n.service';
import { ThemeService } from '../services/theme.service';
import { I18N_PIPES } from '../services/i18n.pipes';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, RouterModule, ...I18N_PIPES],
  template: `
    <div class="min-h-screen">
      <!-- Floating glass nav -->
      <header class="sticky top-3 z-50 px-3">
        <nav class="max-w-6xl mx-auto flex items-center justify-between gap-2 rounded-full pl-2.5 pr-2 py-2 sm:px-4
                    bg-white/70 backdrop-blur-2xl border border-white/80 shadow-[0_8px_30px_rgba(30,41,99,0.1)] animate-fade-up">
          <a routerLink="/" class="flex items-center gap-2 min-w-0">
            <span class="h-8 w-8 sm:h-9 sm:w-9 shrink-0 grid place-items-center rounded-xl bg-gradient-to-br from-blue-500 to-violet-600 text-white shadow-md">
              <i class="fas fa-indian-rupee-sign text-sm"></i>
            </span>
            <span class="font-bold tracking-tight text-slate-900 whitespace-nowrap text-[15px] sm:text-base max-[379px]:hidden">{{ 'Money Manager' | t }}</span>
          </a>
          <div class="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button type="button" (click)="i18n.set(i18n.isHindi() ? 'en' : 'hi')" [attr.aria-label]="'Change language' | t"
                    class="h-9 min-w-9 px-2 sm:px-3 text-sm font-semibold text-slate-700 rounded-full hover:bg-slate-500/10 transition whitespace-nowrap">
              {{ i18n.isHindi() ? 'EN' : 'हिं' }}
            </button>
            <button type="button" (click)="theme.set(theme.resolved() === 'dark' ? 'light' : 'dark')" [attr.aria-label]="'Switch light or dark mode' | t"
                    class="h-9 w-9 grid place-items-center text-slate-700 rounded-full hover:bg-slate-500/10 transition">
              <i class="fas" [ngClass]="theme.resolved() === 'dark' ? 'fa-sun' : 'fa-moon'"></i>
            </button>
            <ng-container *ngIf="!signedIn">
              <a routerLink="/login" class="hidden sm:inline-block px-4 py-2 text-sm font-semibold text-slate-700 rounded-full hover:bg-slate-500/10 transition whitespace-nowrap">{{ 'Login' | t }}</a>
              <a routerLink="/register" class="px-3.5 sm:px-4 py-2 text-sm font-semibold text-white whitespace-nowrap rounded-full bg-gradient-to-r from-blue-500 to-violet-600 shadow-md shadow-indigo-500/30 active:scale-95 transition">{{ 'Get Started' | t }}</a>
            </ng-container>
            <a *ngIf="signedIn" routerLink="/dashboard" class="px-3.5 sm:px-4 py-2 text-sm font-semibold text-white whitespace-nowrap rounded-full bg-gradient-to-r from-blue-500 to-violet-600 shadow-md active:scale-95 transition">{{ 'Open app' | t }}<i class="fas fa-arrow-right text-xs ml-1.5 hidden sm:inline"></i></a>
          </div>
        </nav>
      </header>

      <main class="max-w-6xl mx-auto px-4 sm:px-6">
        <!-- Hero -->
        <section class="grid lg:grid-cols-[1.1fr_1fr] gap-10 items-center pt-14 sm:pt-20 pb-16">
          <div class="text-center lg:text-left">
            <span class="inline-flex items-center gap-2 rounded-full bg-white/70 backdrop-blur px-3 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200 mb-5 animate-fade-up">
              <span class="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse"></span> {{ 'Free · No ads · Made for India' | t }}
            </span>
            <h1 class="text-[34px] sm:text-5xl lg:text-[56px] font-bold tracking-tight leading-[1.08] text-slate-900 mb-5 animate-fade-up" style="animation-delay: 60ms">
              {{ 'Money Manager - Track Expenses &' | t }}
              <span class="bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 bg-clip-text text-transparent">{{ 'Manage Personal Finance' | t }}</span>
            </h1>
            <h2 class="text-lg sm:text-xl text-slate-600 mb-4 animate-fade-up" style="animation-delay: 120ms">{{ 'Your Complete Budget Tracker and Expense Management Solution' | t }}</h2>
            <p class="text-slate-500 max-w-xl mx-auto lg:mx-0 mb-8 animate-fade-up" style="animation-delay: 160ms">
              {{ 'Take control of your finances with our powerful money manager app. Track expenses, manage income, build your investment portfolio, and monitor borrowings all in one place.' | t }}
            </p>
            <div class="flex flex-col sm:flex-row gap-3 justify-center lg:justify-start animate-fade-up" style="animation-delay: 200ms">
              <a [routerLink]="signedIn ? '/dashboard' : '/register'"
                 class="group relative overflow-hidden px-7 py-4 rounded-2xl text-white font-semibold bg-gradient-to-r from-blue-500 via-indigo-500 to-violet-600 shadow-xl shadow-indigo-500/30 active:scale-[0.98] transition">
                <span class="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-white/25 blur-md animate-shine"></span>
                <span class="relative">{{ (signedIn ? 'Open your dashboard' : 'Start Managing Money Free') | t }} <i class="fas fa-arrow-right ml-1 text-sm transition-transform group-hover:translate-x-1"></i></span>
              </a>
              <a *ngIf="!signedIn" routerLink="/login" class="px-7 py-4 rounded-2xl font-semibold text-slate-800 bg-white/70 backdrop-blur border border-white shadow-sm hover:bg-white transition">{{ 'Sign in' | t }}</a>
            </div>
          </div>

          <!-- Phone mock -->
          <div class="relative mx-auto w-[300px] h-[560px] animate-fade-up" style="animation-delay: 160ms" aria-hidden="true">
            <div class="absolute -inset-10 rounded-full bg-gradient-to-br from-blue-400/30 via-violet-400/30 to-pink-400/20 blur-3xl"></div>
            <!-- floating chips -->
            <div class="absolute -right-10 top-44 z-10 rounded-2xl bg-white shadow-xl px-3 py-2 text-xs font-semibold animate-float">✨ "250 swiggy"</div>
            <div class="absolute -left-12 bottom-24 z-10 rounded-2xl bg-slate-900 text-white shadow-xl px-3 py-2 text-xs animate-float" style="animation-delay: -3s">🏠 Prepay → save ₹14.6L</div>
            <div class="relative h-full rounded-[48px] bg-slate-900 p-3 shadow-2xl shadow-indigo-900/30">
              <div class="h-full rounded-[38px] overflow-hidden bg-[#eef1f8] p-4 relative">
                <div class="mx-auto mb-4 h-6 w-24 rounded-full bg-slate-900"></div>
                <p class="text-[10px] text-slate-500">Tuesday, 8 December</p>
                <p class="text-xl font-bold mb-3">Good evening</p>
                <div class="rounded-3xl p-4 text-white bg-gradient-to-br from-blue-500 via-indigo-500 to-violet-500 shadow-lg mb-3">
                  <p class="text-[10px] opacity-90">Cash balance</p>
                  <p class="text-2xl font-bold">₹56,132</p>
                  <div class="grid grid-cols-3 gap-1.5 mt-3 text-[9px]">
                    <span class="rounded-xl bg-white/20 p-1.5">Invested<br><b class="text-[11px]">₹44.6K</b></span>
                    <span class="rounded-xl bg-white/20 p-1.5">Owed<br><b class="text-[11px]">₹3.8K</b></span>
                    <span class="rounded-xl bg-white/20 p-1.5">Owe<br><b class="text-[11px]">₹3K</b></span>
                  </div>
                </div>
                <div class="rounded-2xl bg-white/80 divide-y divide-slate-200/70 text-xs">
                  <div class="flex items-center gap-2 p-2.5"><span class="h-8 w-8 grid place-items-center rounded-lg bg-orange-100">🍔</span><span class="flex-1">Food</span><b>−₹249</b></div>
                  <div class="flex items-center gap-2 p-2.5"><span class="h-8 w-8 grid place-items-center rounded-lg bg-sky-100">🚕</span><span class="flex-1">Uber</span><b>−₹180</b></div>
                  <div class="flex items-center gap-2 p-2.5"><span class="h-8 w-8 grid place-items-center rounded-lg bg-green-100">💼</span><span class="flex-1">Salary</span><b class="text-green-700">+₹62,000</b></div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- Features -->
        <section class="pb-16">
          <h2 class="text-3xl sm:text-4xl font-bold tracking-tight text-center text-slate-900 mb-3">{{ 'Complete Personal Finance Manager' | t }}</h2>
          <p class="text-center text-slate-500 mb-10">{{ "Everything you need, nothing you don't." | t }}</p>
          <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div *ngFor="let f of features; let i = index" class="group glass p-6 transition-all duration-500 ease-spring hover:-translate-y-1.5 hover:shadow-2xl animate-fade-up"
                 [style.animationDelay.ms]="i * 70">
              <span class="h-12 w-12 grid place-items-center rounded-2xl text-white text-lg mb-4 shadow-lg transition-transform duration-500 ease-spring group-hover:scale-110 group-hover:-rotate-6"
                    [style.background]="f.color"><i class="fas" [ngClass]="f.icon"></i></span>
              <h3 class="text-lg font-bold text-slate-900 mb-1.5">{{ f.title | t }}</h3>
              <p class="text-sm text-slate-600">{{ f.text | t }}</p>
            </div>
          </div>
        </section>

        <!-- Benefits -->
        <section class="glass p-6 sm:p-10 mb-16">
          <h2 class="text-2xl sm:text-3xl font-bold tracking-tight text-center text-slate-900 mb-8">{{ 'Why Choose Our Money Manager App?' | t }}</h2>
          <div class="grid md:grid-cols-2 gap-6">
            <div *ngFor="let b of benefits" class="flex items-start gap-3">
              <span class="h-8 w-8 shrink-0 grid place-items-center rounded-full bg-emerald-500/15 text-emerald-600"><i class="fas fa-check text-sm"></i></span>
              <div>
                <h3 class="font-semibold text-slate-900 mb-0.5">{{ b.title | t }}</h3>
                <p class="text-sm text-slate-600">{{ b.text | t }}</p>
              </div>
            </div>
          </div>
        </section>

        <!-- CTA -->
        <section class="relative overflow-hidden text-center rounded-[36px] p-10 sm:p-14 text-white mb-12
                        bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 shadow-2xl shadow-indigo-500/30">
          <div class="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/10"></div>
          <div class="absolute -left-10 -bottom-24 h-56 w-56 rounded-full bg-white/10"></div>
          <h2 class="relative text-3xl sm:text-4xl font-bold tracking-tight mb-3">{{ 'Start Managing Your Personal Finance Today' | t }}</h2>
          <p class="relative text-white/85 mb-7">{{ 'Join thousands using our money manager app to track expenses and build wealth' | t }}</p>
          <a [routerLink]="signedIn ? '/dashboard' : '/register'"
             class="relative inline-flex items-center gap-2 px-8 py-4 rounded-2xl bg-white text-indigo-700 font-bold shadow-xl hover:scale-[1.03] active:scale-[0.98] transition">
            {{ (signedIn ? 'Open dashboard' : 'Create Free Account') | t }} <i class="fas fa-arrow-right text-sm"></i>
          </a>
        </section>
      </main>

      <footer class="text-center pb-10 px-4">
        <p class="text-sm text-slate-600">© {{ '2026' | digits }} {{ 'Money Manager - Best Expense Tracker & Budget Tracker App' | t }}</p>
        <p class="text-xs text-slate-400 mt-1">{{ 'Track expenses • Manage money • Build wealth' | t }}</p>
      </footer>
    </div>
  `
})
export class HomeComponent implements OnInit {
  signedIn = false;

  readonly features = [
    { icon: 'fa-chart-line', color: 'linear-gradient(135deg,#34c759,#00b3a6)', title: 'Track Expenses',
      text: 'Monitor every expense with our intuitive expense tracker. Categorize spending and identify where your money goes.' },
    { icon: 'fa-wallet', color: 'linear-gradient(135deg,#0a84ff,#5e5ce6)', title: 'Manage Money',
      text: 'Complete budget tracker to manage income, expenses, and savings. Make smarter financial decisions.' },
    { icon: 'fa-chart-pie', color: 'linear-gradient(135deg,#bf5af2,#5e5ce6)', title: 'Investment Portfolio',
      text: 'Track your investment portfolio with real-time profit/loss calculations and visual analytics.' },
    { icon: 'fa-building-columns', color: 'linear-gradient(135deg,#1e293b,#5e5ce6)', title: 'EMI Loan Planner',
      text: 'Home, car or personal loan: see your EMI, interest and end date — and exactly how much a prepayment saves.' },
    { icon: 'fa-handshake', color: 'linear-gradient(135deg,#ff9f0a,#ff375f)', title: 'Lend & Borrow',
      text: 'Keep track of money with friends and family, record part-payments and send gentle WhatsApp reminders.' },
    { icon: 'fa-wand-magic-sparkles', color: 'linear-gradient(135deg,#ff2d55,#bf5af2)', title: 'Type It, Done',
      text: 'Add entries in seconds: type "250 swiggy" or "lent 500 to Ravi" and the app fills in the rest.' }
  ];

  readonly benefits = [
    { title: 'Smart Expense Tracking', text: 'Automatically categorize and track expenses with our intelligent budget tracker system.' },
    { title: 'Real-Time Analytics', text: 'Visualize your financial data with interactive charts and comprehensive reports.' },
    { title: 'Secure & Private', text: 'Your financial data is private to your account. Manage money with confidence.' },
    { title: 'Multi-Device Access', text: 'Access your personal finance manager from any device, anywhere, anytime.' }
  ];

  constructor(
    private router: Router,
    private seoService: SeoService,
    private authService: AuthService,
    public i18n: I18nService,
    public theme: ThemeService
  ) {}

  ngOnInit(): void {
    this.signedIn = this.authService.isAuthenticated();
    this.seoService.updateMetaTags({
      title: 'Money Manager - Track Expenses & Manage Personal Finance',
      description: 'Free money manager app to track expenses, manage income, build investment portfolio, and control your personal finances. Budget tracker with real-time analytics.',
      keywords: 'money manager app, expense tracker, budget tracker, personal finance manager, track expenses, manage money, income tracker, financial management, emi calculator, loan prepayment',
      url: 'https://moneymanager-jade.vercel.app/'
    });
  }
}
