import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { Observable } from 'rxjs';

export interface Repayment {
  _id?: string;
  amount: number;
  date: string;
  note?: string;
}

export interface Transaction {
  _id?: string;
  amount: number;
  category: string;
  type: 'income' | 'expense' | 'Borrowed';
  person?: string;
  date: string;
  note?: string;
  /** Loans only: money paid back so far. */
  repayments?: Repayment[];
  /** Loans only: fully paid back (worked out by the server from repayments). */
  settled?: boolean;
  settledAt?: string;
}

@Injectable({
  providedIn: 'root'
})
export class TransactionService {
  private apiUrl = `${environment.apiBaseUrl}/transactions`;

  constructor(private http: HttpClient) {}

  getTransactions(month?: number, year?: number): Observable<Transaction[]> {
    let url = this.apiUrl;
    if (month && year) {
      url += `?month=${month}&year=${year}`;
    }
    return this.http.get<Transaction[]>(url);
  }

  addTransaction(transaction: Omit<Transaction, '_id'>): Observable<Transaction> {
    return this.http.post<Transaction>(this.apiUrl, transaction);
  }

  updateTransaction(id: string, transaction: Partial<Transaction>): Observable<Transaction> {
    return this.http.put<Transaction>(`${this.apiUrl}/${id}`, transaction);
  }

  addRepayment(loanId: string, repayment: { amount: number; date: string; note?: string }): Observable<Transaction> {
    return this.http.post<Transaction>(`${this.apiUrl}/${loanId}/repayments`, repayment);
  }

  deleteRepayment(loanId: string, repaymentId: string): Observable<Transaction> {
    return this.http.delete<Transaction>(`${this.apiUrl}/${loanId}/repayments/${repaymentId}`);
  }

  deleteTransaction(id: string): Observable<any> {
    return this.http.delete(`${this.apiUrl}/${id}`);
  }
}