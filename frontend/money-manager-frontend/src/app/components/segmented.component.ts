import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';

export interface SegmentOption<T extends string = string> {
  id: T;
  label: string;
  disabled?: boolean;
}

/** iOS segmented control with a pill that springs to the selected option. */
@Component({
  selector: 'app-segmented',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="relative grid p-1 rounded-2xl bg-slate-500/10" role="group" [attr.aria-label]="label"
         [style.gridTemplateColumns]="'repeat(' + options.length + ', minmax(0, 1fr))'">
      <!-- sliding pill -->
      <span class="absolute top-1 bottom-1 left-1 rounded-xl bg-white shadow-[0_3px_10px_rgba(0,0,0,0.12)]
                   transition-transform duration-500 ease-spring"
            [style.width]="'calc((100% - 0.5rem) / ' + options.length + ')'"
            [style.transform]="'translateX(' + selectedIndex * 100 + '%)'"
            [style.background]="pillColor || '#fff'"
            aria-hidden="true"></span>
      <button *ngFor="let o of options" type="button"
              class="relative z-[1] py-2 px-1 text-[13px] font-semibold rounded-xl transition-colors duration-300
                     disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap"
              [class.text-white]="o.id === value && !!pillColor"
              [class.text-slate-900]="o.id === value && !pillColor"
              [class.text-slate-500]="o.id !== value"
              [disabled]="o.disabled"
              [attr.aria-pressed]="o.id === value"
              (click)="select(o.id)">
        {{ o.label }}
      </button>
    </div>
  `
})
export class SegmentedComponent<T extends string = string> {
  @Input() options: SegmentOption<T>[] = [];
  @Input() value!: T;
  @Input() label = '';
  /** Optional coloured pill (e.g. a gradient) instead of white. */
  @Input() pillColor: string | null = null;
  @Output() valueChange = new EventEmitter<T>();

  get selectedIndex(): number {
    return Math.max(0, this.options.findIndex(o => o.id === this.value));
  }

  select(id: T): void {
    if (id !== this.value) this.valueChange.emit(id);
  }
}
