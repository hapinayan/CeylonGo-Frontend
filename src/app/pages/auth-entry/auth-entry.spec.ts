import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { describe, it, expect, beforeEach, vi } from 'vitest';

import { AuthModalService } from '../../core/services/auth-modal.service';
import { AuthService } from '../../core/services/auth.service';
import { AuthEntry } from './auth-entry';

@Component({ standalone: true, template: '' })
class DummyComponent {}

describe('AuthEntry', () => {
  let component: AuthEntry;
  let fixture: ComponentFixture<AuthEntry>;
  let authService: AuthService;
  let authModalService: AuthModalService;
  let router: Router;

  const setup = async (queryParams: Record<string, string> = {}) => {
    await TestBed.configureTestingModule({
      imports: [AuthEntry],
      providers: [
        AuthService,
        AuthModalService,
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: '', component: DummyComponent },
          { path: 'auth', component: DummyComponent },
          { path: 'ai-planner/chat/9', component: DummyComponent },
          { path: 'provider/dashboard', component: DummyComponent },
        ]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: {
                get: (key: string) => queryParams[key] ?? null,
              },
            },
          },
        },
      ],
    }).compileComponents();

    authService = TestBed.inject(AuthService);
    authModalService = TestBed.inject(AuthModalService);
    router = TestBed.inject(Router);
  };

  it('opens TravelerAuthModal with safe returnUrl when unauthenticated', async () => {
    await setup({ returnUrl: '/ai-planner/chat/9' });
    vi.spyOn(authService, 'isAuthenticated').mockReturnValue(false);

    fixture = TestBed.createComponent(AuthEntry);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(authModalService.isOpen()).toBe(true);
    expect(authModalService.intentMode()).toBe('login');
    expect(authModalService.pendingAction()).toEqual({
      type: 'navigation',
      route: '/ai-planner/chat/9',
    });
  });

  it('blocks unsafe or legacy auth returnUrl values', async () => {
    await setup({ returnUrl: 'https://evil.example/phish' });
    vi.spyOn(authService, 'isAuthenticated').mockReturnValue(false);

    fixture = TestBed.createComponent(AuthEntry);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(authModalService.isOpen()).toBe(true);
    expect(authModalService.pendingAction()).toBeNull();
    expect(component.getSafeReturnUrl('/login-success')).toBeNull();
    expect(component.getSafeReturnUrl('//evil.com')).toBeNull();
    expect(component.getSafeReturnUrl('/ai-planner/chat/9?foo=1')).toBe(
      '/ai-planner/chat/9?foo=1'
    );
  });

  it('redirects already-authenticated travelers directly to returnUrl', async () => {
    await setup({ returnUrl: '/ai-planner/chat/9' });
    vi.spyOn(authService, 'isAuthenticated').mockReturnValue(true);
    vi.spyOn(authService, 'currentUser').mockReturnValue({
      id: 14,
      full_name: 'Traveler 01',
      email: 'ceylongo.traveler01@example.com',
      role: 'traveler',
      is_active: true,
      created_at: '',
    });
    const navByUrlSpy = vi.spyOn(router, 'navigateByUrl');

    fixture = TestBed.createComponent(AuthEntry);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(navByUrlSpy).toHaveBeenCalledWith('/ai-planner/chat/9');
    expect(authModalService.isOpen()).toBe(false);
  });
});
