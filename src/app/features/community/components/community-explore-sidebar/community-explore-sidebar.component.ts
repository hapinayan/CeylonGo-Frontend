import { CommonModule } from '@angular/common';
import { HttpClient, HttpContext } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';

import { environment } from '../../../../../environments/environment';
import { ANONYMOUS_API_REQUEST } from '../../../../core/interceptors/auth.interceptor';
import { MvpGuidePage } from '../../../../core/models/tour-guide.models';
import { HomestayService } from '../../../../core/services/homestay.service';
import { ArtisanService } from '../../../artisan/services/artisan.service';

export interface ExploreHighlightItem {
  category: string;
  title: string;
  location: string;
  route: string;
}

@Component({
  selector: 'app-community-explore-sidebar',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <aside class="explore-sidebar" aria-label="Explore Sri Lanka">
      <section class="sidebar-card">
        <h2>Explore Sri Lanka</h2>
        <nav class="destinations" aria-label="Browse stays by destination">
          @for (destination of destinations; track destination.name) {
            <a routerLink="/homestays" [queryParams]="{ location: destination.name }">
              <img [src]="destination.image" alt="" loading="lazy" width="96" height="72" />
              <span>{{ destination.name }}</span>
            </a>
          }
        </nav>
        <nav class="category-links" aria-label="Tourism categories">
          <a routerLink="/homestays">Homestays</a>
          <a routerLink="/experiences">Adventures</a>
          <a routerLink="/tour-guides">Tour Guides</a>
          <a routerLink="/bicycles">Bike Rentals</a>
          <a routerLink="/artisans/discover">Local Artisans</a>
        </nav>
      </section>

      <div class="sidebar-card">
        <div class="card-head">
          <h2>Featured Picks</h2>
        </div>

        @if (isLoading()) {
          <div class="skeleton-list" aria-hidden="true">
            <div class="skeleton-item"></div>
            <div class="skeleton-item"></div>
            <div class="skeleton-item"></div>
          </div>
        } @else if (highlights().length > 0) {
          <ul class="highlight-list">
            @for (item of highlights(); track item.route + item.title) {
              <li>
                <a [routerLink]="item.route" class="highlight-link">
                  <span class="hl-cat">{{ item.category }}</span>
                  <strong>{{ item.title }}</strong>
                  @if (item.location) {
                    <span class="hl-loc">{{ item.location }}</span>
                  }
                </a>
              </li>
            }
          </ul>
        } @else {
          <p class="empty-note">No featured listings are available right now.</p>
        }
      </div>
    </aside>
  `,
  styles: [`
    .explore-sidebar {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .sidebar-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      padding: 1rem;
      box-shadow: 0 2px 10px rgba(8, 43, 92, 0.04);
    }
    .card-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 0.75rem;
    }
    h2, h3 {
      margin: 0;
      color: #082b5c;
      font-size: 0.98rem;
      font-weight: 700;
    }
    .destinations {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: .5rem;
      margin: .85rem 0;
    }
    .destinations a {
      display: grid;
      grid-template-rows: auto 1fr;
      gap: .3rem;
      color: #082b5c;
      font-size: .78rem;
      font-weight: 700;
      text-decoration: none;
    }
    .destinations img {
      width: 100%;
      height: auto;
      aspect-ratio: 4 / 3;
      object-fit: cover;
      border-radius: .55rem;
    }
    .destinations a:hover { color: #0066ff; text-decoration: underline; }
    .category-links {
      display: flex;
      flex-wrap: wrap;
      gap: .4rem;
      padding-top: .85rem;
      border-top: 1px solid #e2e8f0;
    }
    .category-links a {
      padding: .4rem .65rem;
      border-radius: 999px;
      background: #eff6ff;
      color: #082b5c;
      text-decoration: none;
      font-size: .75rem;
      font-weight: 600;
    }
    .category-links a:hover {
      background: #dceaff;
      text-decoration: underline;
    }
    .highlight-list {
      list-style: none;
      padding: 0;
      margin: 0;
      display: flex;
      flex-direction: column;
      gap: 0.55rem;
    }
    .highlight-link {
      display: flex;
      flex-direction: column;
      gap: 0.15rem;
      padding: 0.6rem 0.7rem;
      border-radius: 10px;
      border: 1px solid #e2e8f0;
      text-decoration: none;
      transition: border-color 0.15s ease;
    }
    .highlight-link:hover { border-color: #0066ff; }
    .hl-cat {
      font-size: 0.7rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #0066ff;
    }
    .highlight-link strong {
      color: #082b5c;
      font-size: 0.86rem;
      line-height: 1.3;
    }
    .hl-loc {
      color: #64748b;
      font-size: 0.76rem;
    }
    .skeleton-list {
      display: flex;
      flex-direction: column;
      gap: 0.55rem;
    }
    .skeleton-item {
      height: 54px;
      border-radius: 10px;
      background: linear-gradient(90deg, #f1f5f9 25%, #e2e8f0 50%, #f1f5f9 75%);
      background-size: 200% 100%;
      animation: pulse 1.3s infinite;
    }
    .empty-note {
      margin: 0;
      color: #64748b;
      font-size: 0.84rem;
      line-height: 1.5;
    }
    @keyframes pulse {
      0% { background-position: 200% 0; }
      100% { background-position: -200% 0; }
    }
  `],
})
export class CommunityExploreSidebarComponent implements OnInit {
  private readonly homestayService = inject(HomestayService);
  private readonly artisanService = inject(ArtisanService);
  private readonly http = inject(HttpClient);

  private readonly destroyRef = inject(DestroyRef);

  readonly destinations = [
    { name: 'Ella', image: '/images/destinations/ella.webp' },
    { name: 'Galle', image: '/images/destinations/galle.webp' },
    { name: 'Sigiriya', image: '/images/destinations/sigiriya.webp' },
  ];
  readonly isLoading = signal(true);
  readonly highlights = signal<ExploreHighlightItem[]>([]);

  ngOnInit(): void {
    const anonCtx = new HttpContext().set(ANONYMOUS_API_REQUEST, true);

    forkJoin({
      homestays: this.homestayService.getHomestays({ limit: 20 }).pipe(catchError(() => of(null))),
      artisans: this.artisanService.getListings({ page: 1, page_size: 20 })
        .pipe(catchError(() => of(null))),
      guides: this.http
        .get<MvpGuidePage>(`${environment.apiBaseUrl}/tour-guides?limit=20`, { context: anonCtx })
        .pipe(catchError(() => of(null))),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(({ homestays, artisans, guides }) => {
      const items: ExploreHighlightItem[] = [];

      const stay = homestays?.items.find((item) =>
        item.is_verified && this.isEligible(item.name, item.host_name, item.description),
      );
      if (stay) {
        items.push({
          category: 'Homestay',
          title: stay.name,
          location: [stay.city, stay.district].filter(Boolean).join(', '),
          route: `/homestays/${stay.id}`,
        });
      }

      const artisan = artisans?.items.find((item) =>
        item.is_active && item.is_verified && item.approval_status === 'approved' &&
        this.isEligible(item.title, item.description),
      );
      if (artisan) {
        items.push({
          category: 'Local Artisan',
          title: artisan.title,
          location: [artisan.city, artisan.district].filter(Boolean).join(', '),
          route: `/artisans/${artisan.id}`,
        });
      }

      const guide = guides?.items.find(({ listing, provider_name }) =>
        this.isEligible(listing.title, provider_name, listing.description),
      )?.listing;
      if (guide) {
        items.push({
          category: 'Tour Guide',
          title: guide.title,
          location: [guide.locality, guide.district].filter(Boolean).join(', '),
          route: `/tour-guides/${guide.id}`,
        });
      }

      this.highlights.set(items);
      this.isLoading.set(false);
    });
  }

  private isEligible(title: string, ...details: Array<string | null | undefined>): boolean {
    // Public catalogs have no QA flag. Screen the listing and provider text before promoting it.
    const testMarker = /(^|[^a-z0-9])(?:qa[0-9]*|e2e[0-9]*|uat|test(?:ing|[0-9]+)?|dummy|fixture|demo|sample|seed(?:ed)?|smoke|rehearsal)(?=$|[^a-z0-9])/i;
    return !!title.trim() && [title, ...details].every((value) => !value || !testMarker.test(value));
  }
}
