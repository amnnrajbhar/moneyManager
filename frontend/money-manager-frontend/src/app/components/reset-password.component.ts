import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AbstractControl, FormBuilder, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';
import { SeoService } from '../services/seo.service';
import { AuthShellComponent } from './auth-shell.component';
import { I18nService } from '../services/i18n.service';
import { I18N_PIPES } from '../services/i18n.pipes';

@Component({
  selector: 'app-reset-password',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule, AuthShellComponent, ...I18N_PIPES],
  template: `
    <app-auth-shell [title]="success ? 'All set!' : 'Reset password'"
                    [subtitle]="success ? 'Your password has been changed.' : 'Enter your email and choose a new password.'">
      <!-- Success -->
      <div *ngIf="success" class="text-center py-4 animate-fade-up">
        <div class="mx-auto mb-5 h-20 w-20 grid place-items-center rounded-full bg-gradient-to-br from-emerald-400 to-teal-500 text-white text-3xl shadow-lg shadow-emerald-500/30 animate-scale-in">
          <i class="fas fa-check"></i>
        </div>
        <button type="button" (click)="router.navigate(['/login'])"
                class="w-full h-[52px] rounded-2xl text-white font-semibold bg-gradient-to-r from-blue-500 via-indigo-500 to-violet-600 shadow-lg shadow-indigo-500/30 active:scale-[0.98] transition">
          {{ 'Go to sign in' | t }}
        </button>
      </div>

      <form *ngIf="!success" [formGroup]="resetForm" (ngSubmit)="onSubmit()" novalidate>
        <label class="block mb-4">
          <span class="block text-sm font-semibold text-slate-700 mb-1.5">{{ 'Email' | t }}</span>
          <span class="relative block">
            <i class="fas fa-envelope absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 text-sm"></i>
            <input formControlName="email" type="email" autocomplete="email" inputmode="email" placeholder="you@example.com"
                   class="ios-input !pl-11" [class.input-error]="invalid('email')" />
          </span>
          <span *ngIf="invalid('email')" class="block text-xs text-red-600 mt-1 animate-fade-up">{{ 'Enter a valid email address' | t }}</span>
        </label>

        <label class="block mb-4">
          <span class="block text-sm font-semibold text-slate-700 mb-1.5">{{ 'New password' | t }}</span>
          <span class="relative block">
            <i class="fas fa-lock absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 text-sm"></i>
            <input formControlName="password" [type]="showPassword ? 'text' : 'password'" autocomplete="new-password" [placeholder]="'At least 6 characters' | t"
                   class="ios-input !pl-11 !pr-12" [class.input-error]="invalid('password')" />
            <button type="button" (click)="showPassword = !showPassword" [attr.aria-label]="(showPassword ? 'Hide password' : 'Show password') | t"
                    class="absolute right-2 top-1/2 -translate-y-1/2 h-9 w-9 grid place-items-center rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-500/10 transition">
              <i class="fas" [ngClass]="showPassword ? 'fa-eye-slash' : 'fa-eye'"></i>
            </button>
          </span>
          <span *ngIf="invalid('password')" class="block text-xs text-red-600 mt-1 animate-fade-up">{{ 'At least 6 characters' | t }}</span>
        </label>

        <label class="block mb-5">
          <span class="block text-sm font-semibold text-slate-700 mb-1.5">{{ 'Confirm password' | t }}</span>
          <span class="relative block">
            <i class="fas fa-shield-halved absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 text-sm"></i>
            <input formControlName="confirmPassword" [type]="showPassword ? 'text' : 'password'" autocomplete="new-password" [placeholder]="'Type it again' | t"
                   class="ios-input !pl-11 !pr-11" [class.input-error]="mismatch" />
            <i *ngIf="matches" class="fas fa-circle-check absolute right-4 top-1/2 -translate-y-1/2 text-emerald-500 animate-scale-in"></i>
          </span>
          <span *ngIf="mismatch" class="block text-xs text-red-600 mt-1 animate-fade-up">{{ "Passwords don't match" | t }}</span>
        </label>

        <div *ngIf="error" class="mb-4 flex items-center gap-2 rounded-2xl bg-red-500/10 px-4 py-3 text-sm text-red-700 animate-shake" role="alert">
          <i class="fas fa-circle-exclamation"></i>{{ error }}
        </div>

        <button type="submit" [disabled]="resetForm.invalid || loading"
                class="relative w-full h-[52px] overflow-hidden rounded-2xl text-white font-semibold text-[16px]
                       bg-gradient-to-r from-blue-500 via-indigo-500 to-violet-600 shadow-lg shadow-indigo-500/30
                       active:scale-[0.98] transition-all duration-300 disabled:opacity-50 disabled:shadow-none">
          <span class="relative inline-flex items-center gap-2">
            <i *ngIf="loading" class="fas fa-circle-notch animate-spin"></i>
            {{ (loading ? 'Resetting…' : 'Reset password') | t }}
          </span>
        </button>
        <p *ngIf="loading" class="text-xs text-slate-500 text-center mt-3 animate-fade-up">
          {{ 'The server may take up to 30 seconds to wake up.' | t }}
        </p>
      </form>

      <p footer>{{ 'Remembered it?' | t }} <a routerLink="/login" class="font-semibold text-blue-600 hover:text-blue-700">{{ 'Sign in' | t }}</a></p>
    </app-auth-shell>
  `
})
export class ResetPasswordComponent implements OnInit {
  resetForm: FormGroup;
  loading = false;
  error = '';
  success = false;
  showPassword = false;

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    public router: Router,
    private toastService: ToastService,
    private seoService: SeoService,
    private i18n: I18nService
  ) {
    this.resetForm = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(6)]],
      confirmPassword: ['', [Validators.required]]
    }, { validators: this.passwordsMatch });
  }

  ngOnInit(): void {
    this.seoService.updateMetaTags({
      title: 'Reset Password - Money Manager App',
      description: 'Reset the password for your Money Manager account.',
      url: 'https://moneymanager-jade.vercel.app/reset-password'
    });
  }

  private passwordsMatch(group: AbstractControl): ValidationErrors | null {
    const password = group.get('password')?.value;
    const confirm = group.get('confirmPassword')?.value;
    return password === confirm ? null : { mismatch: true };
  }

  invalid(name: string): boolean {
    const c = this.resetForm.get(name);
    return !!c && c.invalid && c.touched;
  }

  get mismatch(): boolean {
    const c = this.resetForm.get('confirmPassword');
    return !!c && c.touched && !!c.value && this.resetForm.hasError('mismatch');
  }

  get matches(): boolean {
    const c = this.resetForm.get('confirmPassword');
    return !!c?.value && !this.resetForm.hasError('mismatch') && (this.resetForm.get('password')?.valid ?? false);
  }

  onSubmit(): void {
    if (this.resetForm.invalid) {
      this.resetForm.markAllAsTouched();
      return;
    }
    this.loading = true;
    this.error = '';

    const { email, password } = this.resetForm.value;

    this.authService.resetPassword(email, password).subscribe({
      next: () => {
        this.toastService.show(this.i18n.t('Password reset successfully!'));
        this.success = true;
        this.loading = false;
      },
      error: (err) => {
        this.error = err.error?.message || this.i18n.t('Password reset failed');
        this.loading = false;
      }
    });
  }
}
