import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import {
  ListingRatingSummary,
  PublicReviewItem,
  ReviewsService,
} from '../../services/reviews.service';

@Component({
  selector: 'app-listing-reviews-section',
  imports: [DatePipe, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="reviews-section-card" aria-label="Guest ratings and reviews">
      <div class="section-head">
        <h2>{{ title() }}</h2>
        @if (summary(); as s) {
          @if (s.total_reviews > 0 && s.average_rating !== null) {
            <span class="overall-pill">
              <span class="star" aria-hidden="true">★</span>
              <strong>{{ s.average_rating | number:'1.1-1' }}</strong>
              <span>({{ s.total_reviews }} {{ s.total_reviews === 1 ? 'review' : 'reviews' }})</span>
            </span>
          } @else {
            <span class="new-pill">New</span>
          }
        }
      </div>

      @if (loading() && items().length === 0) {
        <p class="muted">Loading reviews…</p>
      } @else if (error()) {
        <div class="error-row" role="alert">
          <span>{{ error() }}</span>
          <button type="button" class="retry-btn" (click)="reload()">Retry</button>
        </div>
      } @else if (summary(); as s) {
        @if (s.total_reviews === 0) {
          <p class="empty-copy">No reviews yet.</p>
        } @else {
          <div class="summary-grid">
            <div class="score-box">
              <div class="score-value">{{ s.average_rating | number:'1.1-1' }}</div>
              <div class="score-stars" aria-hidden="true">★★★★★</div>
              <div class="score-count">{{ s.total_reviews }} {{ s.total_reviews === 1 ? 'verified review' : 'verified reviews' }}</div>
            </div>

            <div class="breakdown-bars">
              @for (row of distributionRows(); track row.stars) {
                <div class="bar-row">
                  <span class="bar-label">{{ row.stars }} ★</span>
                  <div class="bar-track">
                    <div class="bar-fill" [style.width.%]="row.pct"></div>
                  </div>
                  <span class="bar-count">{{ row.count }}</span>
                </div>
              }
            </div>
          </div>

          <div class="reviews-list">
            @for (review of items(); track review.id) {
              <article class="review-item">
                <div class="review-top">
                  <div class="reviewer-meta">
                    <div class="avatar">{{ review.reviewer_name.slice(0, 1).toUpperCase() }}</div>
                    <div>
                      <div class="name-row">
                        <strong>{{ review.reviewer_name }}</strong>
                        @if (review.verified_booking) {
                          <span class="verified-tag">Verified Booking</span>
                        }
                      </div>
                      <span class="review-date">{{ review.created_at | date:'mediumDate' }}</span>
                    </div>
                  </div>
                  <div class="item-stars" [attr.aria-label]="review.rating + ' out of 5 stars'">
                    @for (n of [1, 2, 3, 4, 5]; track n) {
                      <span [class.filled]="n <= review.rating">★</span>
                    }
                  </div>
                </div>
                @if (review.comment) {
                  <p class="review-comment">{{ review.comment }}</p>
                }
              </article>
            }
          </div>

          @if (hasMore()) {
            <div class="more-wrap">
              <button type="button" class="more-btn" [disabled]="loading()" (click)="loadMore()">
                {{ loading() ? 'Loading…' : 'Show More Reviews' }}
              </button>
            </div>
          }
        }
      }
    </section>
  `,
  styles: `
    .reviews-section-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      padding: 20px 22px;
      margin-top: 20px;
    }
    .section-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      margin-bottom: 14px;
    }
    .section-head h2 {
      margin: 0;
      font-size: 1.15rem;
      color: #0f172a;
    }
    .overall-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      background: #eff6ff;
      color: #1e3a8a;
      padding: 4px 12px;
      border-radius: 999px;
      font-size: 0.9rem;
    }
    .overall-pill .star {
      color: #f59e0b;
    }
    .new-pill {
      background: #f1f5f9;
      color: #475569;
      padding: 4px 12px;
      border-radius: 999px;
      font-size: 0.82rem;
      font-weight: 600;
    }
    .summary-grid {
      display: grid;
      grid-template-columns: 160px 1fr;
      gap: 20px;
      padding: 14px 16px;
      background: #f8fafc;
      border-radius: 12px;
      margin-bottom: 18px;
    }
    @media (max-width: 640px) {
      .summary-grid {
        grid-template-columns: 1fr;
      }
    }
    .score-box {
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
      text-align: center;
    }
    .score-value {
      font-size: 2.1rem;
      font-weight: 800;
      color: #0f172a;
      line-height: 1.1;
    }
    .score-stars {
      color: #f59e0b;
      font-size: 1rem;
      margin: 4px 0;
    }
    .score-count {
      font-size: 0.82rem;
      color: #64748b;
    }
    .breakdown-bars {
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 6px;
    }
    .bar-row {
      display: grid;
      grid-template-columns: 36px 1fr 28px;
      align-items: center;
      gap: 8px;
      font-size: 0.82rem;
      color: #475569;
    }
    .bar-track {
      height: 8px;
      background: #e2e8f0;
      border-radius: 999px;
      overflow: hidden;
    }
    .bar-fill {
      height: 100%;
      background: #f59e0b;
      border-radius: 999px;
    }
    .bar-count {
      text-align: right;
    }
    .reviews-list {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .review-item {
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 14px 16px;
    }
    .review-top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
    }
    .reviewer-meta {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .avatar {
      width: 36px;
      height: 36px;
      border-radius: 999px;
      background: #dbeafe;
      color: #1d4ed8;
      display: grid;
      place-items: center;
      font-weight: 700;
      flex-shrink: 0;
    }
    .name-row {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .verified-tag {
      background: #ecfdf5;
      color: #047857;
      border: 1px solid #a7f3d0;
      font-size: 0.72rem;
      font-weight: 700;
      padding: 1px 8px;
      border-radius: 999px;
    }
    .review-date {
      font-size: 0.78rem;
      color: #64748b;
    }
    .item-stars {
      color: #cbd5e1;
      font-size: 1rem;
      letter-spacing: 1px;
      white-space: nowrap;
    }
    .item-stars .filled {
      color: #f59e0b;
    }
    .review-comment {
      margin: 10px 0 0;
      color: #334155;
      font-size: 0.92rem;
      line-height: 1.5;
    }
    .more-wrap {
      margin-top: 14px;
      text-align: center;
    }
    .more-btn, .retry-btn {
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #0066ff;
      font-weight: 600;
      padding: 8px 18px;
      border-radius: 10px;
      cursor: pointer;
    }
    .empty-copy, .muted {
      color: #64748b;
      margin: 0;
    }
    .error-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      color: #b91c1c;
      background: #fef2f2;
      padding: 10px 12px;
      border-radius: 8px;
    }
  `,
})
export class ListingReviewsSectionComponent {
  private readonly reviewsApi = inject(ReviewsService);

  readonly listingId = input.required<number>();
  readonly title = input('Guest Ratings & Reviews');

  readonly summary = signal<ListingRatingSummary | null>(null);
  readonly items = signal<PublicReviewItem[]>([]);
  readonly page = signal(1);
  readonly pages = signal(0);
  readonly loading = signal(false);
  readonly error = signal('');

  readonly hasMore = computed(() => this.page() < this.pages());

  readonly distributionRows = computed(() => {
    const s = this.summary();
    if (!s || s.total_reviews === 0) return [];
    const total = s.total_reviews;
    const b = s.breakdown;
    return [
      { stars: 5, count: b.five_star, pct: (b.five_star / total) * 100 },
      { stars: 4, count: b.four_star, pct: (b.four_star / total) * 100 },
      { stars: 3, count: b.three_star, pct: (b.three_star / total) * 100 },
      { stars: 2, count: b.two_star, pct: (b.two_star / total) * 100 },
      { stars: 1, count: b.one_star, pct: (b.one_star / total) * 100 },
    ];
  });

  constructor() {
    effect(() => {
      const id = this.listingId();
      if (Number.isInteger(id) && id > 0) {
        this.load(id, 1, true);
      }
    });
  }

  reload(): void {
    this.load(this.listingId(), 1, true);
  }

  loadMore(): void {
    if (!this.hasMore() || this.loading()) return;
    this.load(this.listingId(), this.page() + 1, false);
  }

  private load(id: number, targetPage: number, replace: boolean): void {
    this.loading.set(true);
    this.error.set('');
    this.reviewsApi.getListingReviews(id, targetPage, 5).subscribe({
      next: (res) => {
        this.loading.set(false);
        this.summary.set(res.summary);
        this.page.set(res.page);
        this.pages.set(res.pages);
        this.items.set(replace ? res.items : [...this.items(), ...res.items]);
      },
      error: () => {
        this.loading.set(false);
        this.error.set('Could not load reviews right now.');
      },
    });
  }
}
