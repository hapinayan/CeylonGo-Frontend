import { AccountConfirmDialogComponent } from '../shared/account/account-confirm-dialog.component';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { AccountEmptyStateComponent } from '../shared/account/account-empty-state.component';
import { AccountLoadingSkeletonComponent } from '../shared/account/account-loading-skeleton.component';
import { AccountPageHeaderComponent } from '../shared/account/account-page-header.component';
import { TravelerAccountLayoutComponent } from '../shared/account/traveler-account-layout.component';
import { ReviewFormModalComponent } from '../shared/components/review-form-modal/review-form-modal.component';
import { ReviewsService, TravelerReviewItem } from '../shared/services/reviews.service';

@Component({
  selector: 'app-traveler-reviews',
  standalone: true,
  imports: [
    DatePipe,
    TravelerAccountLayoutComponent,
    AccountPageHeaderComponent,
    AccountEmptyStateComponent,
    AccountConfirmDialogComponent,
    AccountLoadingSkeletonComponent,
    ReviewFormModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-traveler-account-layout active="reviews" contentLabel="My Reviews">
      <app-account-page-header
        title="My Reviews"
        description="Your ratings and reviews for experiences and services."
      />

      @if (loading()) {
        <app-account-loading-skeleton />
      } @else if (error()) {
        <div class="state-banner error" role="alert">
          <span>{{ error() }}</span>
          <button type="button" class="retry-btn" (click)="load()">Try again</button>
        </div>
      } @else if (items().length === 0) {
        <app-account-empty-state
          icon="star"
          heading="No reviews yet"
          description="After you complete a booking, you can rate and review your experience from My Bookings."
          actionLabel="Go to My Bookings"
          [actionRoute]="['/my-bookings']"
        />
      } @else {
        @if (feedback()) {
          <p class="review-feedback" [attr.role]="withdrawFailed() ? 'alert' : 'status'">{{ feedback() }}</p>
        }
        <div class="reviews-grid">
          @for (item of items(); track item.id) {
            <article class="review-card">
              <div class="card-top">
                <div class="service-info">
                  @if (item.primary_image_url) {
                    <img [src]="item.primary_image_url" [alt]="item.listing_title" class="thumb" />
                  } @else {
                    <div class="thumb placeholder">{{ item.listing_title.slice(0, 1).toUpperCase() }}</div>
                  }
                  <div>
                    <div class="badges-row">
                      @if (item.booking_reference) {
                        <span class="ref-pill">{{ item.booking_reference }}</span>
                      }
                      <span class="status-pill" [attr.data-status]="item.status">{{ item.status }}</span>
                    </div>
                    <h3>{{ item.listing_title }}</h3>
                    <p class="meta">
                      @if (item.service_category) { <span class="review-category">{{ categoryLabel(item.service_category) }} &middot; </span> }
                      {{ item.created_at | date:'mediumDate' }}
                    </p>
                  </div>
                </div>
                <div class="stars" [attr.aria-label]="item.rating + ' out of 5 stars'">
                  @for (n of [1, 2, 3, 4, 5]; track n) {
                    <span [class.filled]="n <= item.rating">★</span>
                  }
                </div>
              </div>

              @if (item.comment) {
                <p class="comment-text">{{ item.comment }}</p>
              } @else {
                <p class="comment-muted">No written feedback provided.</p>
              }

              @if (item.status === 'hidden' && item.moderation_reason) {
                <p class="mod-note">Moderation note: {{ item.moderation_reason }}</p>
              }

              @if (item.status === 'published') {
                <div class="card-actions">
                  <button type="button" class="btn-outline" (click)="editing.set(item)">Edit Review</button>
                  <button
                    type="button"
                    class="btn-danger-outline"
                    [disabled]="busyId() === item.id"
                    (click)="pendingWithdrawal.set(item)"
                  >
                    {{ busyId() === item.id ? 'Withdrawing…' : 'Withdraw Review' }}
                  </button>
                </div>
              }
            </article>
          }
        </div>
      }

      @if (pendingWithdrawal(); as item) {
        <app-account-confirm-dialog
          [open]="true"
          title="Withdraw this review?"
          message="Your review will be removed from the public listing."
          confirmLabel="Withdraw review"
          busyLabel="Withdrawing..."
          [destructive]="true"
          [busy]="busyId() !== null"
          (confirmed)="withdraw(item)"
          (cancelled)="pendingWithdrawal.set(null)"
        />
      }

      @if (editing(); as target) {
        <app-review-form-modal
          [bookingId]="target.booking_id"
          [serviceName]="target.listing_title"
          [serviceImage]="target.primary_image_url"
          [bookingReference]="target.booking_reference"
          [existingReview]="target"
          [allowWithdraw]="false"
          (closed)="editing.set(null)"
          (saved)="onUpdated($event)"
          (withdrawn)="onUpdated($event)"
        />
      }
    </app-traveler-account-layout>
  `,
  styles: `
    .reviews-grid {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .review-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      padding: 18px 20px;
    }
    .card-top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      flex-wrap: wrap;
    }
    .service-info {
      display: flex;
      gap: 12px;
      align-items: center;
    }
    .thumb {
      width: 56px;
      height: 56px;
      border-radius: 10px;
      object-fit: cover;
      flex-shrink: 0;
    }
    .thumb.placeholder {
      display: grid;
      place-items: center;
      background: #dbeafe;
      color: #1e40af;
      font-weight: 700;
    }
    .badges-row {
      display: flex;
      gap: 6px;
      margin-bottom: 4px;
    }
    .ref-pill, .status-pill {
      font-size: 0.74rem;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 999px;
      text-transform: capitalize;
    }
    .ref-pill {
      background: #eff6ff;
      color: #1d4ed8;
    }
    .status-pill[data-status='published'] { background: #ecfdf5; color: #047857; }
    .status-pill[data-status='hidden'] { background: #fef2f2; color: #b91c1c; }
    .status-pill[data-status='withdrawn'] { background: #f1f5f9; color: #475569; }
    h3 { margin: 0; font-size: 1rem; color: #0f172a; }
    .meta { margin: 2px 0 0; font-size: 0.82rem; color: #64748b; }
    .stars { color: #cbd5e1; font-size: 1.15rem; }
    .stars .filled { color: #f59e0b; }
    .comment-text { margin: 12px 0 0; color: #334155; line-height: 1.5; }
    .comment-muted { margin: 12px 0 0; color: #94a3b8; font-style: italic; }
    .mod-note {
      margin: 10px 0 0;
      padding: 8px 12px;
      border-radius: 8px;
      background: #fef2f2;
      color: #991b1b;
      font-size: 0.85rem;
    }
    .card-actions {
      display: flex;
      gap: 10px;
      margin-top: 14px;
    }
    .btn-outline, .btn-danger-outline, .retry-btn {
      min-height: 36px;
      padding: 0 14px;
      border-radius: 10px;
      font-weight: 600;
      font-size: 0.86rem;
      cursor: pointer;
    }
    .btn-outline, .retry-btn {
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #0066ff;
    }
    .btn-danger-outline {
      border: 1px solid #fca5a5;
      background: #ffffff;
      color: #b91c1c;
    }
    .state-banner.error {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 12px 16px;
      border-radius: 12px;
      background: #fef2f2;
      color: #b91c1c;
    }

    .review-card { padding: clamp(.85rem, 2.1cqw, 1.25rem); box-shadow: 0 2px 6px #082b5c0a; }
    .service-info > div { min-width: 0; overflow-wrap: anywhere; }
    .thumb { flex: 0 0 auto; }
    .comment-text { overflow-wrap: anywhere; }
    .review-category { color: #475569; }
    .review-feedback { margin: 0; color: #166534; font-size: .88rem; }
    .review-feedback[role='alert'] { color: #b91c1c; }
    @container traveler-account (max-width: 520px) {
      .card-top { flex-wrap: wrap; align-items: flex-start; gap: .55rem; }
      .card-actions { flex-wrap: wrap; }
    }
  `,
})
export class TravelerReviewsComponent implements OnInit {
  private readonly reviewsApi = inject(ReviewsService);

  readonly items = signal<TravelerReviewItem[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly editing = signal<TravelerReviewItem | null>(null);
  readonly pendingWithdrawal = signal<TravelerReviewItem | null>(null);
  readonly feedback = signal('');
  readonly withdrawFailed = signal(false);

  categoryLabel(category: string): string {
    const labels: Record<string, string> = {
      homestay: 'Homestay', adventure: 'Adventure', guide: 'Tour Guide',
      bike: 'Motorbike Rental', bicycle: 'Bicycle Rental', artisan: 'Local Artisan',
    };
    return labels[category] ?? category.replaceAll('_', ' ');
  }

  readonly busyId = signal<number | null>(null);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.reviewsApi.getMyReviews(1, 50).subscribe({
      next: (res) => {
        this.loading.set(false);
        this.items.set(res.items);
      },
      error: () => {
        this.loading.set(false);
        this.error.set('Could not load your reviews right now.');
      },
    });
  }

  onUpdated(updated: TravelerReviewItem): void {
    this.items.update((list) => list.map((r) => (r.id === updated.id ? updated : r)));
  }

  withdraw(item: TravelerReviewItem): void {
    if (this.busyId() !== null) return;
    this.feedback.set('');
    this.withdrawFailed.set(false);
    this.busyId.set(item.id);
    this.reviewsApi.withdrawReview(item.id).subscribe({
      next: (updated) => {
        this.busyId.set(null);
        this.pendingWithdrawal.set(null);
        this.onUpdated(updated);
        this.feedback.set('Review withdrawn.');
      },
      error: () => {
        this.busyId.set(null);
        this.pendingWithdrawal.set(null);
        this.withdrawFailed.set(true);
        this.feedback.set('Could not withdraw review right now.');
      },
    });
  }
}
