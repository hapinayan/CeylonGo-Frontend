import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  ListingRatingSummary,
  ProviderReviewItem,
  ReviewsService,
} from '../../shared/services/reviews.service';

@Component({
  selector: 'app-provider-reviews',
  standalone: true,
  imports: [DatePipe, DecimalPipe, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="provider-reviews-page">
      <header class="page-head">
        <div>
          <h1>Customer Reviews</h1>
          <p>Read-only verified traveler feedback for your published services.</p>
        </div>
      </header>

      @if (summary(); as s) {
        <section class="summary-banner">
          <div class="metric-card">
            <span class="metric-label">Overall Rating</span>
            <strong class="metric-value">
              @if (s.total_reviews > 0 && s.average_rating !== null) {
                ★ {{ s.average_rating | number:'1.1-1' }}
              } @else {
                New
              }
            </strong>
          </div>
          <div class="metric-card">
            <span class="metric-label">Published Reviews</span>
            <strong class="metric-value">{{ s.total_reviews }}</strong>
          </div>
          <div class="distribution-card">
            @for (row of distribution(); track row.stars) {
              <div class="dist-row">
                <span>{{ row.stars }} ★</span>
                <div class="track"><div class="fill" [style.width.%]="row.pct"></div></div>
                <span>{{ row.count }}</span>
              </div>
            }
          </div>
        </section>
      }

      <section class="filters-bar">
        <select [ngModel]="category()" (ngModelChange)="category.set($event); load()">
          <option value="">All Categories</option>
          <option value="homestay">Homestays</option>
          <option value="adventure">Adventures</option>
          <option value="guide">Tour Guides</option>
          <option value="bike">Motorbikes</option>
          <option value="bicycle">Bicycles</option>
        </select>

        <select [ngModel]="rating()" (ngModelChange)="rating.set($event); load()">
          <option value="">All Ratings</option>
          <option value="5">5 Stars</option>
          <option value="4">4 Stars</option>
          <option value="3">3 Stars</option>
          <option value="2">2 Stars</option>
          <option value="1">1 Star</option>
        </select>

        <select [ngModel]="selectedListingId()" (ngModelChange)="selectedListingId.set($event); load()">
          <option value="">All Services</option>
          @for (svc of serviceOptions(); track svc.id) {
            <option [value]="svc.id">{{ svc.title }}</option>
          }
        </select>
      </section>

      @if (loading()) {
        <p class="state-copy">Loading reviews…</p>
      } @else if (error()) {
        <div class="error-box" role="alert">
          <span>{{ error() }}</span>
          <button type="button" (click)="load()">Retry</button>
        </div>
      } @else if (items().length === 0) {
        <div class="empty-box">
          <h3>No reviews yet</h3>
          <p>Traveler reviews for your completed bookings will appear here.</p>
        </div>
      } @else {
        <div class="reviews-list">
          @for (rev of items(); track rev.id) {
            <article class="review-card">
              <div class="review-head">
                <div>
                  <span class="cat-pill">{{ rev.service_category }}</span>
                  <h3>{{ rev.listing_title }}</h3>
                  <p class="byline">By <strong>{{ rev.reviewer_name }}</strong> · {{ rev.created_at | date:'mediumDate' }}</p>
                </div>
                <div class="stars" [attr.aria-label]="rev.rating + ' out of 5 stars'">
                  @for (n of [1, 2, 3, 4, 5]; track n) {
                    <span [class.filled]="n <= rev.rating">★</span>
                  }
                </div>
              </div>
              @if (rev.comment) {
                <p class="comment">{{ rev.comment }}</p>
              } @else {
                <p class="comment muted">No written comment.</p>
              }
            </article>
          }
        </div>
      }
    </div>
  `,
  styles: `
    .provider-reviews-page { padding: 24px; max-width: 1080px; }
    .page-head h1 { margin: 0 0 4px; color: #0f172a; font-size: 1.5rem; }
    .page-head p { margin: 0 0 20px; color: #64748b; }
    .summary-banner {
      display: grid;
      grid-template-columns: 180px 180px 1fr;
      gap: 16px;
      margin-bottom: 20px;
    }
    @media (max-width: 768px) {
      .summary-banner { grid-template-columns: 1fr; }
    }
    .metric-card, .distribution-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      padding: 16px 18px;
    }
    .metric-label { display: block; font-size: 0.82rem; color: #64748b; margin-bottom: 6px; }
    .metric-value { font-size: 1.7rem; color: #0f172a; }
    .distribution-card { display: flex; flex-direction: column; gap: 5px; justify-content: center; }
    .dist-row { display: grid; grid-template-columns: 36px 1fr 28px; align-items: center; gap: 8px; font-size: 0.8rem; }
    .track { height: 7px; background: #e2e8f0; border-radius: 999px; overflow: hidden; }
    .fill { height: 100%; background: #f59e0b; border-radius: 999px; }
    .filters-bar {
      display: flex;
      gap: 12px;
      flex-wrap: wrap;
      margin-bottom: 18px;
    }
    .filters-bar select {
      min-height: 38px;
      padding: 0 12px;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      background: #ffffff;
    }
    .reviews-list { display: flex; flex-direction: column; gap: 12px; }
    .review-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      padding: 16px 18px;
    }
    .review-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
    .cat-pill {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      background: #eff6ff;
      color: #1d4ed8;
      font-size: 0.74rem;
      font-weight: 700;
      text-transform: capitalize;
      margin-bottom: 4px;
    }
    h3 { margin: 0; font-size: 1rem; color: #0f172a; }
    .byline { margin: 4px 0 0; font-size: 0.84rem; color: #64748b; }
    .stars { color: #cbd5e1; font-size: 1.1rem; }
    .stars .filled { color: #f59e0b; }
    .comment { margin: 10px 0 0; color: #334155; line-height: 1.5; }
    .comment.muted { color: #94a3b8; font-style: italic; }
    .empty-box, .error-box {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      padding: 28px;
      text-align: center;
      color: #475569;
    }
  `,
})
export class ProviderReviewsComponent implements OnInit {
  private readonly reviewsApi = inject(ReviewsService);

  readonly summary = signal<ListingRatingSummary | null>(null);
  readonly items = signal<ProviderReviewItem[]>([]);
  readonly allServices = signal<{ id: number; title: string }[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');

  readonly category = signal('');
  readonly rating = signal('');
  readonly selectedListingId = signal('');

  readonly serviceOptions = computed(() => this.allServices());

  readonly distribution = computed(() => {
    const s = this.summary();
    if (!s || s.total_reviews === 0) {
      return [5, 4, 3, 2, 1].map((stars) => ({ stars, count: 0, pct: 0 }));
    }
    const b = s.breakdown;
    const total = s.total_reviews;
    return [
      { stars: 5, count: b.five_star, pct: (b.five_star / total) * 100 },
      { stars: 4, count: b.four_star, pct: (b.four_star / total) * 100 },
      { stars: 3, count: b.three_star, pct: (b.three_star / total) * 100 },
      { stars: 2, count: b.two_star, pct: (b.two_star / total) * 100 },
      { stars: 1, count: b.one_star, pct: (b.one_star / total) * 100 },
    ];
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.reviewsApi
      .getProviderReviews({
        category: this.category() || undefined,
        rating: this.rating() ? Number(this.rating()) : undefined,
        listing_id: this.selectedListingId() ? Number(this.selectedListingId()) : undefined,
        page: 1,
        limit: 50,
      })
      .subscribe({
        next: (res) => {
          this.loading.set(false);
          this.summary.set(res.summary);
          this.items.set(res.items);
          if (!this.selectedListingId() && !this.category() && !this.rating()) {
            const seen = new Map<number, string>();
            for (const item of res.items) {
              if (!seen.has(item.listing_id)) seen.set(item.listing_id, item.listing_title);
            }
            this.allServices.set(
              Array.from(seen.entries()).map(([id, title]) => ({ id, title })),
            );
          }
        },
        error: () => {
          this.loading.set(false);
          this.error.set('Could not load customer reviews right now.');
        },
      });
  }
}
