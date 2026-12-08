import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { ReviewsService, TravelerReviewItem } from '../../services/reviews.service';
import { ReviewFormModalComponent } from '../review-form-modal/review-form-modal.component';

@Component({
  selector: 'app-booking-review-action',
  imports: [ReviewFormModalComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (isCompleted()) {
      @let rev = currentReview();
      @if (rev && rev.status === 'withdrawn') {
        <span class="review-withdrawn-pill">Review Withdrawn</span>
      } @else if (rev && rev.status === 'hidden') {
        <span class="review-hidden-pill">Review Hidden by Admin</span>
      } @else if (rev) {
        <button type="button" class="review-action-btn view" (click)="openModal()">
          View My Review ({{ rev.rating }} ★)
        </button>
      } @else {
        <button type="button" class="review-action-btn rate" (click)="openModal()">
          Rate &amp; Review
        </button>
      }
    }

    @if (modalOpen()) {
      <app-review-form-modal
        [bookingId]="bookingId()"
        [serviceName]="serviceName()"
        [serviceImage]="serviceImage()"
        [bookingReference]="bookingReference()"
        [existingReview]="currentReview()"
        (closed)="modalOpen.set(false)"
        (saved)="onSaved($event)"
        (withdrawn)="onWithdrawn($event)"
      />
    }
  `,
  styles: `
    .review-action-btn {
      min-height: 36px;
      padding: 0 14px;
      border-radius: 10px;
      font-size: 0.86rem;
      font-weight: 600;
      cursor: pointer;
    }
    .review-action-btn.rate {
      border: none;
      background: #0066ff;
      color: #ffffff;
    }
    .review-action-btn.view {
      border: 1px solid #bfdbfe;
      background: #eff6ff;
      color: #1d4ed8;
    }
    .review-withdrawn-pill, .review-hidden-pill {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 0.78rem;
      font-weight: 600;
      background: #f1f5f9;
      color: #64748b;
    }
  `,
})
export class BookingReviewActionComponent {
  private readonly reviewsApi = inject(ReviewsService);

  readonly bookingId = input.required<number>();
  readonly bookingStatus = input.required<string>();
  readonly serviceName = input.required<string>();
  readonly serviceImage = input<string | null>(null);
  readonly bookingReference = input<string | null>(null);
  readonly existingReview = input<TravelerReviewItem | null>(null);

  readonly reviewChanged = output<TravelerReviewItem>();

  readonly modalOpen = signal(false);
  readonly localReview = signal<TravelerReviewItem | null | undefined>(undefined);

  isCompleted(): boolean {
    return this.bookingStatus().toLowerCase() === 'completed';
  }

  currentReview(): TravelerReviewItem | null {
    const local = this.localReview();
    return local !== undefined ? local : this.existingReview();
  }

  openModal(): void {
    const rev = this.currentReview();
    if (!rev) {
      // Lazy-check if a review already exists if parent didn't pass one
      this.reviewsApi.getBookingReview(this.bookingId()).subscribe({
        next: (found) => {
          this.localReview.set(found);
          this.modalOpen.set(true);
        },
        error: () => {
          this.modalOpen.set(true);
        },
      });
      return;
    }
    this.modalOpen.set(true);
  }

  onSaved(review: TravelerReviewItem): void {
    this.localReview.set(review);
    this.reviewChanged.emit(review);
  }

  onWithdrawn(review: TravelerReviewItem): void {
    this.localReview.set(review);
    this.reviewChanged.emit(review);
  }
}
