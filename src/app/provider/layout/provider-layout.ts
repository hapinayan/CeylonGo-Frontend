import { Component, DestroyRef, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, NavigationEnd, Router, RouterModule } from '@angular/router';

import { ExperienceIcon } from '../../experiences/components/icon';
import { ProviderAccountService } from '../../core/services/provider-account.service';
import { ProviderAuthService } from '../../core/services/provider-auth.service';
import { ProviderPreviewService } from '../provider-preview.service';

interface NavItem {
  label: string;
  route: string;
  icon: string;
}

@Component({
  selector: 'app-provider-layout',
  standalone: true,
  imports: [CommonModule, RouterModule, ExperienceIcon],
  templateUrl: './provider-layout.html',
  styleUrl: './provider-layout.scss',
})
export class ProviderLayout implements OnInit {
  readonly account = inject(ProviderAccountService);
  private readonly destroy = inject(DestroyRef);
  private readonly providerAuthService = inject(ProviderAuthService);
  private readonly previewService = inject(ProviderPreviewService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly isSidebarOpenMobile = signal<boolean>(false);
  readonly isProfileMenuOpen = signal<boolean>(false);

  readonly isPreview = this.previewService.isPreview;
  readonly previewQueryParams = this.previewService.queryParams;
  readonly user = computed(() => {
    if (this.isPreview()) {
      return this.previewService.previewUser;
    }
    return this.providerAuthService.currentProviderUser();
  });

  readonly businessName = computed(() => {
    return this.account.profile()?.business_name || this.user()?.business_name || 'Service provider';
  });

  readonly navItems: NavItem[] = [
    { label: 'Dashboard', route: '/provider/dashboard', icon: 'grid' },
    { label: 'My Profile', route: '/provider/profile', icon: 'user' },
    { label: 'My Services', route: '/provider/listings', icon: 'grid' },
    { label: 'Add New Service', route: '/provider/services/new', icon: 'add' },
    { label: 'Availability', route: '/provider/availability', icon: 'clock' },
    { label: 'Bookings', route: '/provider/bookings', icon: 'calendar' },
    { label: 'Reviews', route: '/provider/reviews', icon: 'star' },
    { label: 'Wallet', route: '/provider/wallet', icon: 'wallet' },
    { label: 'Community', route: '/provider/community', icon: 'group' },
    { label: 'Settings', route: '/provider/settings', icon: 'settings' },
    { label: 'Help & Support', route: '/provider/help', icon: 'help' },
  ];

  readonly currentPath = signal(this.router.url);
  readonly pageContext = computed(() => {
    const path = this.currentPath().split(/[?#]/)[0];
    const item = this.navItems.find((entry) => entry.route === path);
    if (item) return item.label;
    if (path.endsWith('/availability') || path.endsWith('/rooms')) return 'Availability';
    if (path.endsWith('/new')) return 'Add New Service';
    if (path.endsWith('/edit')) return 'Edit Service';
    if (path.endsWith('/packages')) return 'Tour Packages';
    if (path.endsWith('/products')) return 'Artisan Products';
    return 'Host Portal';
  });
  readonly initials = computed(() => this.businessName().trim().split(/\s+/)
    .slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('') || 'SP');

  ngOnInit(): void {
    this.router.events.pipe(takeUntilDestroyed(this.destroy)).subscribe((event) => {
      if (event instanceof NavigationEnd) {
        this.currentPath.set(event.urlAfterRedirects);
        this.closeMobileSidebar();
        this.isProfileMenuOpen.set(false);
      }
    });
    const param = this.route.snapshot.queryParamMap.get('preview');
    this.previewService.syncFromNavigation(this.router.url, param ?? undefined);
    if (!this.isPreview()) this.account.getProfile().pipe(
      takeUntilDestroyed(this.destroy),
    ).subscribe({
      error: (error) => {
        if (error.status === 401 || error.status === 403) {
          this.providerAuthService.clearSession();
          void this.router.navigate(['/provider/login']);
        }
      },
    });
  }

  toggleMobileSidebar(): void {
    this.isSidebarOpenMobile.update((open) => !open);
  }

  @HostListener('document:keydown.escape')
  closeOverlays(): void {
    this.closeMobileSidebar();
    this.isProfileMenuOpen.set(false);
  }

  @HostListener('document:click', ['$event'])
  closeAccountMenu(event: MouseEvent): void {
    if (!(event.target instanceof Element) || !event.target.closest('.header-profile-wrap')) {
      this.isProfileMenuOpen.set(false);
    }
  }

  closeMobileSidebar(): void {
    this.isSidebarOpenMobile.set(false);
  }

  toggleProfileMenu(): void {
    this.isProfileMenuOpen.update((open) => !open);
  }

  onLogout(): void {
    if (this.isPreview()) {
      this.previewService.disable();
      void this.router.navigate(['/provider/login']);
      return;
    }
    this.account.clear();
    this.providerAuthService.logout();
    void this.router.navigate(['/provider/login']);
  }
}
