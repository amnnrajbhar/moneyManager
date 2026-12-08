import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class UserBalanceService {
  private apiUrl = `${environment.apiBaseUrl}/user-balance`;

  constructor(private http: HttpClient) { }

  getOpeningBalance(): Observable<{ openingBalance: number }> {
    return this.http.get<{ openingBalance: number }>(this.apiUrl);
  }

  updateOpeningBalance(openingBalance: number): Observable<{ openingBalance: number }> {
    return this.http.put<{ openingBalance: number }>(this.apiUrl, { openingBalance });
  }
}