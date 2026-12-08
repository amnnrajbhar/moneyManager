import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ToastService } from '../services/toast.service';

/** Small "Dynamic Island" style message at the top; never blocks the screen. */
@Component({
  selector: 'app-toast',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div aria-live="polite" aria-atomic="true">
      <div *ngIf="toastService.toast$ | async as message" class="toast-pill">{{ message }}</div>
    </div>
  `
})
export class ToastComponent {
  constructor(public toastService: ToastService) {}
}
