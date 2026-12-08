import { Pipe, PipeTransform } from '@angular/core';
import { I18nService } from './i18n.service';

/** {{ 'Cash balance' | t }}  ·  {{ 'Next EMI {date}' | t:{ date: x } }} */
@Pipe({ name: 't', standalone: true, pure: false })
export class TranslatePipe implements PipeTransform {
  constructor(private i18n: I18nService) {}
  transform(text: string, params?: Record<string, string | number | null | undefined>): string {
    return this.i18n.t(text, params);
  }
}

/** {{ amount | num }} or {{ amount | num:0 }} — Indian grouping, Devanagari digits in Hindi. */
@Pipe({ name: 'num', standalone: true, pure: false })
export class NumPipe implements PipeTransform {
  constructor(private i18n: I18nService) {}
  transform(value: number | null | undefined, maxDecimals = 2): string {
    return this.i18n.num(Number(value) || 0, maxDecimals);
  }
}

/** {{ '24/221' | digits }} — converts 0-9 inside text. */
@Pipe({ name: 'digits', standalone: true, pure: false })
export class DigitsPipe implements PipeTransform {
  constructor(private i18n: I18nService) {}
  transform(value: string | number | null | undefined): string {
    return this.i18n.digits(value ?? '');
  }
}

/** {{ date | dt:'dm' }} — localized date (UTC calendar dates by default). */
@Pipe({ name: 'dt', standalone: true, pure: false })
export class DatePipeI18n implements PipeTransform {
  constructor(private i18n: I18nService) {}
  transform(value: Date | string | number | null | undefined, style: 'dm' | 'dmy' | 'my' | 'm' | 'my-long' | 'wdm' | 'full' = 'dmy', utc = true): string {
    return this.i18n.date(value, style, utc);
  }
}

export const I18N_PIPES = [TranslatePipe, NumPipe, DigitsPipe, DatePipeI18n] as const;
