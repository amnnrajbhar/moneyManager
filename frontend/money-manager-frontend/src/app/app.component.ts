import { Component, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs/operators';
import { ToastComponent } from './components/toast.component';
import { TabBarComponent } from './components/tab-bar.component';
import { QuickAddSheetComponent } from './components/quick-add-sheet.component';
import { QuickAddService } from './services/quick-add.service';
import { ThemeService } from './services/theme.service';
import { I18nService } from './services/i18n.service';

/** Pages that show the tab bar and can open Quick Add. */
const APP_PAGES = ['/dashboard', '/loans', '/emi-loans', '/portfolio', '/advanced-chart'];

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterOutlet, ToastComponent, TabBarComponent, QuickAddSheetComponent],
  template: `
    <router-outlet></router-outlet>
    <ng-container *ngIf="inApp">
      <app-tab-bar></app-tab-bar>
      <app-quick-add-sheet></app-quick-add-sheet>
    </ng-container>
    <app-toast></app-toast>
  `
})
export class AppComponent {
  title = 'Money Manager';
  inApp = false;

  constructor(router: Router, private quickAdd: QuickAddService, theme: ThemeService, i18n: I18nService) {
    // theme + language services start here so they apply on every page
    router.events.pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd)).subscribe(e => {
      const path = e.urlAfterRedirects.split(/[?#]/)[0];
      this.inApp = APP_PAGES.some(p => path === p || path.startsWith(p + '/'));
    });
  }

  /** Keyboard shortcut: press "N" anywhere in the app to add. */
  @HostListener('document:keydown', ['$event'])
  onKey(event: KeyboardEvent): void {
    if (!this.inApp || this.quickAdd.state() || event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target as HTMLElement;
    if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
    if (event.key === 'n' || event.key === 'N') {
      event.preventDefault();
      this.quickAdd.open();
    }
  }
}
