import { Directive, ElementRef, Input, OnChanges, OnDestroy } from '@angular/core';

/**
 * Animates a number from its previous value to the new one (Indian grouping).
 * Usage: <span [countUp]="balance"></span>   (put "₹" / sign outside)
 */
@Directive({
  selector: '[countUp]',
  standalone: true
})
export class CountUpDirective implements OnChanges, OnDestroy {
  @Input() countUp = 0;
  @Input() countUpDuration = 900;
  /** Show the absolute value (sign handled by the template). */
  @Input() countUpAbs = true;
  /** Max decimals shown (0 for big headline numbers). */
  @Input() countUpDecimals = 2;

  private current = 0;
  private frame = 0;
  private format = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

  constructor(private el: ElementRef<HTMLElement>) {}

  ngOnChanges(): void {
    this.format = new Intl.NumberFormat('en-IN', { maximumFractionDigits: this.countUpDecimals });
    const target = Number(this.countUp) || 0;
    const from = this.current;
    cancelAnimationFrame(this.frame);

    const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || from === target) {
      this.render(target);
      return;
    }

    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / this.countUpDuration);
      const eased = 1 - Math.pow(1 - t, 4); // ease-out-quart
      this.render(t === 1 ? target : from + (target - from) * eased, t < 1);
      if (t < 1) this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.frame);
  }

  private render(value: number, rounding = false): void {
    this.current = value;
    const v = this.countUpAbs ? Math.abs(value) : value;
    this.el.nativeElement.textContent = this.format.format(rounding ? Math.round(v) : v);
  }
}
