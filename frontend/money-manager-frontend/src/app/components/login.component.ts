import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';
import { SeoService } from '../services/seo.service';
import { AuthShellComponent } from './auth-shell.component';
import { I18nService } from '../services/i18n.service';
import { I18N_PIPES } from '../services/i18n.pipes';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule, AuthShellComponent, ...I18N_PIPES],
  template: `
    <app-auth-shell title="Welcome back" subtitle="Sign in to see your money at a glance.">
      <form [formGroup]="loginForm" (ngSubmit)="onSubmit()" novalidate>
        <label class="block mb-4">
          <span class="block text-sm font-semibold text-slate-700 mb-1.5">{{ 'Email' | t }}</span>
          <span class="relative block">
            <i class="fas fa-envelope absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 text-sm"></i>
            <input formControlName="email" type="email" autocomplete="email" inputmode="email" placeholder="you@example.com"
                   class="ios-input !pl-11" [class.input-error]="invalid('email')" />
          </span>
          <span *ngIf="invalid('email')" class="block text-xs text-red-600 mt-1 animate-fade-up">{{ 'Enter a valid email address' | t }}</span>
        </label>

        <label class="block mb-2">
          <span class="block text-sm font-semibold text-slate-700 mb-1.5">{{ 'Password' | t }}</span>
          <span class="relative block">
            <i class="fas fa-lock absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 text-sm"></i>
            <input formControlName="password" [type]="showPassword ? 'text' : 'password'" autocomplete="current-password" placeholder="••••••••"
                   class="ios-input !pl-11 !pr-12" [class.input-error]="invalid('password')" />
            <button type="button" (click)="showPassword = !showPassword" [attr.aria-label]="(showPassword ? 'Hide password' : 'Show password') | t"
                    class="absolute right-2 top-1/2 -translate-y-1/2 h-9 w-9 grid place-items-center rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-500/10 transition">
              <i class="fas" [ngClass]="showPassword ? 'fa-eye-slash' : 'fa-eye'"></i>
            </button>
          </span>
          <span *ngIf="invalid('password')" class="block text-xs text-red-600 mt-1 animate-fade-up">{{ 'At least 6 characters' | t }}</span>
        </label>

        <div class="flex justify-end mb-5">
          <a routerLink="/reset-password" class="text-sm font-medium text-blue-600 hover:text-blue-700">{{ 'Forgot password?' | t }}</a>
        </div>

        <div *ngIf="error" class="mb-4 flex items-center gap-2 rounded-2xl bg-red-500/10 px-4 py-3 text-sm text-red-700 animate-shake" role="alert">
          <i class="fas fa-circle-exclamation"></i>{{ error }}
        </div>

        <button type="submit" [disabled]="loginForm.invalid || loading"
                class="relative w-full h-[52px] overflow-hidden rounded-2xl text-white font-semibold text-[16px]
                       bg-gradient-to-r from-blue-500 via-indigo-500 to-violet-600 shadow-lg shadow-indigo-500/30
                       active:scale-[0.98] transition-all duration-300 disabled:opacity-50 disabled:shadow-none">
          <span *ngIf="!loginForm.invalid && !loading" class="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-white/25 blur-md animate-shine"></span>
          <span class="relative inline-flex items-center gap-2">
            <i *ngIf="loading" class="fas fa-circle-notch animate-spin"></i>
            {{ (loading ? 'Signing in…' : 'Sign in') | t }}
          </span>
        </button>
        <p *ngIf="loading" class="text-xs text-slate-500 text-center mt-3 animate-fade-up">
          {{ 'The server may take up to 30 seconds to wake up on the first sign-in.' | t }}
        </p>
      </form>

      <p footer>{{ 'New here?' | t }} <a routerLink="/register" class="font-semibold text-blue-600 hover:text-blue-700">{{ 'Create an account' | t }}</a></p>
    </app-auth-shell>
  `
})
export class LoginComponent implements OnInit {
  loginForm: FormGroup;
  loading = false;
  error = '';
  showPassword = false;

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private router: Router,
    private toastService: ToastService,
    private seoService: SeoService,
    private i18n: I18nService
  ) {
    this.loginForm = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(6)]]
    });
  }

  ngOnInit(): void {
    this.seoService.updateMetaTags({
      title: 'Login - Money Manager App',
      description: 'Sign in to your Money Manager account to track expenses, manage income, and control your personal finances.',
      url: 'https://moneymanager-jade.vercel.app/login'
    });
  }

  invalid(name: string): boolean {
    const c = this.loginForm.get(name);
    return !!c && c.invalid && c.touched;
  }

  onSubmit(): void {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }
    this.loading = true;
    this.error = '';

    const { email, password } = this.loginForm.value;

    this.authService.login(email, password).subscribe({
      next: () => {
        this.toastService.show(this.i18n.t('Welcome back 👋'));
        this.router.navigate(['/dashboard']);
      },
      error: (err) => {
        this.error = err.error?.message || this.i18n.t('Login failed');
        this.loading = false;
      }
    });
  }
}
