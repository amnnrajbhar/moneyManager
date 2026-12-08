import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class ToastService {
  private toastSubject = new BehaviorSubject<string | null>(null);
  toast$ = this.toastSubject.asObservable();

  private timer?: ReturnType<typeof setTimeout>;

  show(message: string, duration: number = 2200) {
    // A new message replaces the old one and gets its own full duration
    clearTimeout(this.timer);
    this.toastSubject.next(message);
    this.timer = setTimeout(() => this.hide(), duration);
  }

  hide() {
    this.toastSubject.next(null);
  }
}