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
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule, AuthShellComponent, ...I18N_PIPES],
  template: `
    <app-auth-shell title="Create your account" subtitle="Free forever. Start tracking in under a minute.">
      <form [formGroup]="registerForm" (ngSubmit)="onSubmit()" novalidate>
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
            <input formControlName="password" [type]="showPassword ? 'text' : 'password'" autocomplete="new-password" [placeholder]="'At least 6 characters' | t"
                   class="ios-input !pl-11 !pr-12" [class.input-error]="invalid('password')" />
            <button type="button" (click)="showPassword = !showPassword" [attr.aria-label]="(showPassword ? 'Hide password' : 'Show password') | t"
                    class="absolute right-2 top-1/2 -translate-y-1/2 h-9 w-9 grid place-items-center rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-500/10 transition">
              <i class="fas" [ngClass]="showPassword ? 'fa-eye-slash' : 'fa-eye'"></i>
            </button>
          </span>
        </label>

        <!-- Strength meter -->
        <div class="mb-5" aria-live="polite">
          <div class="grid grid-cols-4 gap-1.5 mb-1">
            <span *ngFor="let i of [0,1,2,3]" class="h-1.5 rounded-full transition-all duration-500 ease-spring"
                  [ngClass]="i < strength.score ? strength.bar : 'bg-slate-500/15'"></span>
          </div>
          <p class="text-xs" [ngClass]="strength.text">{{ strength.label | t }}</p>
        </div>

        <div *ngIf="error" class="mb-4 flex items-center gap-2 rounded-2xl bg-red-500/10 px-4 py-3 text-sm text-red-700 animate-shake" role="alert">
          <i class="fas fa-circle-exclamation"></i>{{ error }}
        </div>

        <button type="submit" [disabled]="registerForm.invalid || loading"
                class="relative w-full h-[52px] overflow-hidden rounded-2xl text-white font-semibold text-[16px]
                       bg-gradient-to-r from-blue-500 via-indigo-500 to-violet-600 shadow-lg shadow-indigo-500/30
                       active:scale-[0.98] transition-all duration-300 disabled:opacity-50 disabled:shadow-none">
          <span *ngIf="!registerForm.invalid && !loading" class="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-white/25 blur-md animate-shine"></span>
          <span class="relative inline-flex items-center gap-2">
            <i *ngIf="loading" class="fas fa-circle-notch animate-spin"></i>
            {{ (loading ? 'Creating account…' : 'Create account') | t }}
          </span>
        </button>

        <ul class="mt-5 space-y-1.5 text-xs text-slate-500">
          <li><i class="fas fa-check text-emerald-500 mr-2"></i>{{ 'Track spending, income and loans' | t }}</li>
          <li><i class="fas fa-check text-emerald-500 mr-2"></i>{{ 'EMI calculator with prepayment savings' | t }}</li>
          <li><i class="fas fa-check text-emerald-500 mr-2"></i>{{ 'Your data stays private to your account' | t }}</li>
        </ul>
      </form>

      <p footer>{{ 'Already have an account?' | t }} <a routerLink="/login" class="font-semibold text-blue-600 hover:text-blue-700">{{ 'Sign in' | t }}</a></p>
    </app-auth-shell>
  `
})
export class RegisterComponent implements OnInit {
  registerForm: FormGroup;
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
    this.registerForm = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(6)]]
    });
  }

  ngOnInit(): void {
    this.seoService.updateMetaTags({
      title: 'Register - Money Manager App',
      description: 'Create your free Money Manager account. Start tracking expenses, managing income, and building your investment portfolio today.',
      url: 'https://moneymanager-jade.vercel.app/register'
    });
  }

  invalid(name: string): boolean {
    const c = this.registerForm.get(name);
    return !!c && c.invalid && c.touched;
  }

  /** Simple, honest strength hint (length + variety). */
  get strength(): { score: number; label: string; bar: string; text: string } {
    const p: string = this.registerForm.get('password')?.value || '';
    if (!p) return { score: 0, label: 'Use 6+ characters', bar: '', text: 'text-slate-500' };
    let score = p.length >= 6 ? 1 : 0;
    if (p.length >= 10) score++;
    if (/[A-Z]/.test(p) && /[a-z]/.test(p)) score++;
    if (/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) score++;
    const levels = [
      { label: 'Too short', bar: 'bg-red-500', text: 'text-red-600' },
      { label: 'Weak', bar: 'bg-orange-400', text: 'text-orange-600' },
      { label: 'Okay', bar: 'bg-yellow-400', text: 'text-yellow-700' },
      { label: 'Good', bar: 'bg-emerald-400', text: 'text-emerald-600' },
      { label: 'Strong', bar: 'bg-emerald-500', text: 'text-emerald-700' }
    ];
    const level = levels[Math.min(score, 4)];
    return { score: Math.max(score, 1), ...level };
  }

  onSubmit(): void {
    if (this.registerForm.invalid) {
      this.registerForm.markAllAsTouched();
      return;
    }
    this.loading = true;
    this.error = '';

    const { email, password } = this.registerForm.value;

    this.authService.register(email, password).subscribe({
      next: () => {
        this.toastService.show(this.i18n.t('Account created 🎉'));
        this.router.navigate(['/dashboard']);
      },
      error: (err) => {
        this.error = err.error?.message || this.i18n.t('Registration failed');
        this.loading = false;
      }
    });
  }
}
