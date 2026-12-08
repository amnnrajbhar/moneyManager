import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { Observable } from 'rxjs';

export interface Portfolio {
  _id?: string;
  name: string;
  type: 'stocks' | 'mutual_funds' | 'bonds' | 'crypto' | 'other';
  quantity: number;
  buyPrice: number;
  currentPrice: number;
  date: string;
  /** When currentPrice was last set. */
  priceUpdatedAt?: string;
}

@Injectable({
  providedIn: 'root'
})
export class PortfolioService {
  private apiUrl = `${environment.apiBaseUrl}/portfolio`;

  constructor(private http: HttpClient) { }

  getPortfolioItems(): Observable<Portfolio[]> {
    return this.http.get<Portfolio[]>(this.apiUrl);
  }

  addPortfolioItem(item: Portfolio): Observable<Portfolio> {
    return this.http.post<Portfolio>(this.apiUrl, item);
  }

  updatePortfolioItem(id: string, item: Partial<Portfolio>): Observable<Portfolio> {
    return this.http.put<Portfolio>(`${this.apiUrl}/${id}`, item);
  }

  updatePrice(id: string, currentPrice: number): Observable<Portfolio> {
    return this.http.patch<Portfolio>(`${this.apiUrl}/${id}/price`, { currentPrice });
  }

  deletePortfolioItem(id: string): Observable<any> {
    return this.http.delete(`${this.apiUrl}/${id}`);
  }
}