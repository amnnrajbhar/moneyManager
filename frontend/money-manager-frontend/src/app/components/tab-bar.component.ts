import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { QuickAddService } from '../services/quick-add.service';
import { I18N_PIPES } from '../services/i18n.pipes';

/** Floating glass tab bar with the central "+" for Quick Add. */
@Component({
  selector: 'app-tab-bar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, ...I18N_PIPES],
  template: `
    <nav class="tabbar" [attr.aria-label]="'Main' | t">
      <a class="tab" routerLink="/dashboard" routerLinkActive="active" ariaCurrentWhenActive="page">
        <i class="fas fa-house"></i><span>{{ 'Home' | t }}</span>
      </a>
      <a class="tab" routerLink="/loans" routerLinkActive="active" ariaCurrentWhenActive="page">
        <i class="fas fa-handshake"></i><span>{{ 'Loans' | t }}</span>
      </a>
      <button class="tab-add group" type="button" (click)="quickAdd.open()" [attr.aria-label]="'Add transaction' | t" [title]="'Add (N)' | t">
        <i class="fas fa-plus transition-transform duration-300 ease-spring group-hover:rotate-90 group-active:rotate-90"></i>
      </button>
      <a class="tab" routerLink="/portfolio" routerLinkActive="active" ariaCurrentWhenActive="page">
        <i class="fas fa-chart-pie"></i><span>{{ 'Invest' | t }}</span>
      </a>
      <a class="tab" routerLink="/advanced-chart" routerLinkActive="active" ariaCurrentWhenActive="page">
        <i class="fas fa-chart-simple"></i><span>{{ 'Insights' | t }}</span>
      </a>
    </nav>
  `
})
export class TabBarComponent {
  constructor(public quickAdd: QuickAddService) {}
}
