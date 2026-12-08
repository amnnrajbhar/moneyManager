import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { EmiLoan, PrepayMode, RateMode } from './emi-calc';

@Injectable({ providedIn: 'root' })
export class EmiLoanService {
  private apiUrl = `${environment.apiBaseUrl}/emi-loans`;

  constructor(private http: HttpClient) {}

  list(): Observable<EmiLoan[]> {
    return this.http.get<EmiLoan[]>(this.apiUrl);
  }

  create(loan: Omit<EmiLoan, '_id' | 'entries'>): Observable<EmiLoan> {
    return this.http.post<EmiLoan>(this.apiUrl, loan);
  }

  update(id: string, changes: Pick<Partial<EmiLoan>, 'name' | 'lender' | 'type'>): Observable<EmiLoan> {
    return this.http.put<EmiLoan>(`${this.apiUrl}/${id}`, changes);
  }

  remove(id: string): Observable<unknown> {
    return this.http.delete(`${this.apiUrl}/${id}`);
  }

  payEmi(id: string, date: string): Observable<EmiLoan> {
    return this.http.post<EmiLoan>(`${this.apiUrl}/${id}/emi`, { date });
  }

  prepay(id: string, body: { amount: number; date: string; mode: PrepayMode; note?: string }): Observable<EmiLoan> {
    return this.http.post<EmiLoan>(`${this.apiUrl}/${id}/prepay`, body);
  }

  /** Subsidy / credit (e.g. PMAY): lowers principal, not an expense. */
  credit(id: string, body: { amount: number; date: string; mode: PrepayMode; note?: string }): Observable<EmiLoan> {
    return this.http.post<EmiLoan>(`${this.apiUrl}/${id}/credit`, body);
  }

  changeRate(id: string, body: { annualRate: number; date: string; mode: RateMode }): Observable<EmiLoan> {
    return this.http.post<EmiLoan>(`${this.apiUrl}/${id}/rate`, body);
  }

  /** Match the bank's figures exactly. */
  sync(id: string, body: {
    balance: number; annualRate: number; emi?: number; remaining?: number;
    nextDue?: string; emisPaid?: number; interestPaid?: number; date: string;
  }): Observable<EmiLoan> {
    return this.http.post<EmiLoan>(`${this.apiUrl}/${id}/sync`, body);
  }

  undo(id: string, entryId: string): Observable<EmiLoan> {
    return this.http.delete<EmiLoan>(`${this.apiUrl}/${id}/entries/${entryId}`);
  }
}
