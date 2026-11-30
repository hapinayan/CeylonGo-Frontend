import { Component, effect, inject, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { AuthModalService } from '../../core/services/auth-modal.service';
import { AuthService } from '../../core/services/auth.service';
import { TravelerAuthModal } from '../../shared/components/traveler-auth-modal/traveler-auth-modal';

const BLOCKED_RETURN_PREFIXES = [
  '/auth',
  '/login',
  '/register',
  '/login-success',
  '/register-success',
];

@Component({
  selector: 'app-auth-entry',
  standalone: true,
  imports: [TravelerAuthModal],
  templateUrl: './auth-entry.html',
  styleUrl: './auth-entry.css',
})
export class AuthEntry implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly authModalService = inject(AuthModalService);

  private modalOpenedByEntry = false;

  constructor() {
    effect(() => {
      const isOpen = this.authModalService.isOpen();
      if (this.modalOpenedByEntry && !isOpen) {
        this.modalOpenedByEntry = false;
        queueMicrotask(() => {
          if (
            this.router.url.startsWith('/auth') &&
            !this.router.getCurrentNavigation() &&
            !this.authService.isAuthenticated()
          ) {
            this.router.navigate(['/']);
          }
        });
      }
    });
  }

  ngOnInit(): void {
    const rawReturnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
    const safeReturnUrl = this.getSafeReturnUrl(rawReturnUrl);

    if (this.authService.isAuthenticated()) {
      const user = this.authService.currentUser();
      if (user?.role === 'provider') {
        this.router.navigate(['/provider/dashboard']);
      } else {
        this.router.navigateByUrl(safeReturnUrl ?? '/');
      }
      return;
    }

    const modeParam = this.route.snapshot.queryParamMap.get('mode');
    const mode: 'login' | 'register' = modeParam === 'register' ? 'register' : 'login';

    this.modalOpenedByEntry = true;
    this.authModalService.open(
      mode,
      undefined,
      safeReturnUrl ? { type: 'navigation', route: safeReturnUrl } : undefined,
    );

    const email = this.route.snapshot.queryParamMap.get('email')?.trim().toLowerCase();
    if (email) {
      this.authModalService.userEmail.set(email);
    }
  }

  getSafeReturnUrl(url: string | null): string | null {
    if (!url || typeof url !== 'string') {
      return null;
    }
    const trimmed = url.trim();
    if (
      !trimmed.startsWith('/') ||
      trimmed.startsWith('//') ||
      trimmed.startsWith('/\\') ||
      trimmed.includes(':')
    ) {
      return null;
    }
    const pathOnly = trimmed.split('?')[0].split('#')[0].toLowerCase();
    if (BLOCKED_RETURN_PREFIXES.some((prefix) => pathOnly === prefix || pathOnly.startsWith(`${prefix}/`))) {
      return null;
    }
    return trimmed;
  }
}
