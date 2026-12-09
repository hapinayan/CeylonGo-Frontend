import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ReviewsService, TravelerReviewItem } from '../../services/reviews.service';

const RATING_LABELS: Record<number, string> = {
  1: '1 Star — Very Poor',
  2: '2 Stars — Poor',
  3: '3 Stars — Average',
  4: '4 Stars — Good',
  5: '5 Stars — Excellent',
};

@Component({
  selector: 'app-review-form-modal',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="review-modal-backdrop" (click)="onClose()">
      <div
        class="review-modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="review-modal-title"
        (click)="$event.stopPropagation()"
      >
        <header class="review-modal-head">
          <div>
            <h2 id="review-modal-title">{{ existingReview() ? 'Your Review' : 'Rate & Review' }}</h2>
            @if (bookingReference()) {
              <span class="ref-pill">{{ bookingReference() }}</span>
            }
          </div>
          <button type="button" class="close-btn" aria-label="Close review dialog" (click)="onClose()">×</button>
        </header>

        <div class="service-banner">
          @if (serviceImage()) {
            <img [src]="serviceImage()!" [alt]="serviceName()" class="service-thumb" />
          } @else {
            <div class="service-thumb placeholder">{{ serviceName().slice(0, 1).toUpperCase() }}</div>
          }
          <div>
            <p class="service-title">{{ serviceName() }}</p>
            <p class="service-sub">Verified Completed Booking</p>
          </div>
        </div>

        @if (successMessage()) {
          <div class="success-box" role="status">
            <p>{{ successMessage() }}</p>
            <button type="button" class="primary-btn" (click)="onClose()">Done</button>
          </div>
        } @else {
          <form (submit)="submit($event)" novalidate>
            <div class="stars-block">
              <span class="field-label">Your Rating *</span>
              <div class="stars-row" role="radiogroup" aria-label="Select star rating">
                @for (star of [1, 2, 3, 4, 5]; track star) {
                  <button
                    type="button"
                    class="star-btn"
                    [class.active]="star <= (hoverRating() || rating())"
                    [attr.aria-label]="star + ' star' + (star > 1 ? 's' : '')"
                    [attr.aria-checked]="rating() === star"
                    role="radio"
                    (mouseenter)="hoverRating.set(star)"
                    (mouseleave)="hoverRating.set(0)"
                    (click)="selectRating(star)"
                  >
                    ★
                  </button>
                }
              </div>
              <p class="rating-desc" aria-live="polite">
                {{ ratingDescription() || 'Select 1 to 5 stars' }}
              </p>
            </div>

            <div class="field-group">
              <div class="label-row">
                <label for="review-comment">Written Feedback (Optional)</label>
                <span class="char-counter">{{ comment().length }} / 500</span>
              </div>
              <textarea
                id="review-comment"
                rows="4"
                maxlength="500"
                [ngModel]="comment()"
                (ngModelChange)="comment.set($event)"
                name="comment"
                placeholder="Share your experience with other travelers..."
              ></textarea>
            </div>

            @if (error()) {
              <p class="error-msg" role="alert">{{ error() }}</p>
            }

            <div class="modal-actions">
              @if (existingReview() && existingReview()!.status === 'published' && allowWithdraw()) {
                <button
                  type="button"
                  class="danger-outline-btn"
                  [disabled]="submitting()"
                  (click)="withdraw()"
                >
                  Withdraw Review
                </button>
              }
              <div class="right-actions">
                <button type="button" class="outline-btn" [disabled]="submitting()" (click)="onClose()">
                  Cancel
                </button>
                <button type="submit" class="primary-btn" [disabled]="submitting() || rating() < 1">
                  {{ submitting() ? 'Saving…' : existingReview() ? 'Update Review' : 'Submit Review' }}
                </button>
              </div>
            </div>
          </form>
        }
      </div>
    </div>
  `,
  styles: `
    .review-modal-backdrop {
      position: fixed;
      inset: 0;
      z-index: 1200;
      background: rgba(15, 23, 42, 0.55);
      display: grid;
      place-items: center;
      padding: 16px;
    }
    .review-modal-dialog {
      width: 100%;
      max-width: 520px;
      background: #ffffff;
      border-radius: 16px;
      padding: 22px 24px;
      box-shadow: 0 24px 48px rgba(15, 23, 42, 0.2);
    }
    .review-modal-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      margin-bottom: 14px;
    }
    .review-modal-head h2 {
      margin: 0 0 4px;
      font-size: 1.2rem;
      color: #0f172a;
    }
    .ref-pill {
      display: inline-block;
      padding: 2px 10px;
      border-radius: 999px;
      background: #eff6ff;
      color: #1d4ed8;
      font-size: 0.78rem;
      font-weight: 600;
    }
    .close-btn {
      border: none;
      background: #f1f5f9;
      color: #334155;
      width: 32px;
      height: 32px;
      border-radius: 999px;
      font-size: 1.25rem;
      cursor: pointer;
    }
    .service-banner {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 10px 12px;
      border-radius: 12px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      margin-bottom: 16px;
    }
    .service-thumb {
      width: 52px;
      height: 52px;
      border-radius: 10px;
      object-fit: cover;
      flex-shrink: 0;
    }
    .service-thumb.placeholder {
      display: grid;
      place-items: center;
      background: #dbeafe;
      color: #1e40af;
      font-weight: 700;
    }
    .service-title {
      margin: 0;
      font-weight: 700;
      color: #0f172a;
      font-size: 0.95rem;
    }
    .service-sub {
      margin: 2px 0 0;
      font-size: 0.8rem;
      color: #0284c7;
      font-weight: 600;
    }
    .stars-block {
      margin-bottom: 16px;
    }
    .field-label {
      display: block;
      font-weight: 600;
      font-size: 0.9rem;
      color: #1e293b;
      margin-bottom: 6px;
    }
    .stars-row {
      display: flex;
      gap: 6px;
    }
    .star-btn {
      border: none;
      background: transparent;
      font-size: 2rem;
      line-height: 1;
      color: #cbd5e1;
      cursor: pointer;
      padding: 2px 4px;
      transition: transform 0.12s ease, color 0.12s ease;
    }
    .star-btn.active {
      color: #f59e0b;
    }
    .star-btn:hover {
      transform: scale(1.1);
    }
    .rating-desc {
      margin: 6px 0 0;
      font-size: 0.85rem;
      font-weight: 600;
      color: #0369a1;
    }
    .field-group {
      margin-bottom: 14px;
    }
    .label-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 6px;
    }
    .label-row label {
      font-weight: 600;
      font-size: 0.9rem;
      color: #1e293b;
    }
    .char-counter {
      font-size: 0.78rem;
      color: #64748b;
    }
    textarea {
      width: 100%;
      box-sizing: border-box;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      padding: 10px 12px;
      font-family: inherit;
      font-size: 0.92rem;
      resize: vertical;
    }
    textarea:focus {
      outline: 2px solid #93c5fd;
      border-color: #2563eb;
    }
    .error-msg {
      color: #b91c1c;
      background: #fef2f2;
      border: 1px solid #fecaca;
      border-radius: 8px;
      padding: 8px 12px;
      font-size: 0.86rem;
      margin: 0 0 12px;
    }
    .success-box {
      padding: 16px;
      border-radius: 12px;
      background: #ecfdf5;
      border: 1px solid #a7f3d0;
      color: #065f46;
      text-align: center;
    }
    .success-box p {
      margin: 0 0 14px;
      font-weight: 600;
    }
    .modal-actions {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .right-actions {
      display: flex;
      gap: 10px;
      margin-left: auto;
    }
    .primary-btn, .outline-btn, .danger-outline-btn {
      min-height: 40px;
      padding: 0 16px;
      border-radius: 10px;
      font-weight: 600;
      font-size: 0.9rem;
      cursor: pointer;
    }
    .primary-btn {
      border: none;
      background: #0066ff;
      color: #ffffff;
    }
    .primary-btn:disabled {
      background: #94a3b8;
      cursor: not-allowed;
    }
    .outline-btn {
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #1e293b;
    }
    .danger-outline-btn {
      border: 1px solid #fca5a5;
      background: #ffffff;
      color: #b91c1c;
    }
  `,
})
export class ReviewFormModalComponent {
  private readonly reviewsApi = inject(ReviewsService);

  readonly bookingId = input.required<number>();
  readonly serviceName = input.required<string>();
  readonly serviceImage = input<string | null>(null);
  readonly bookingReference = input<string | null>(null);
  readonly existingReview = input<TravelerReviewItem | null>(null);

  readonly closed = output<void>();
  readonly saved = output<TravelerReviewItem>();
  readonly allowWithdraw = input(true);
  readonly withdrawn = output<TravelerReviewItem>();

  readonly rating = signal(0);
  readonly hoverRating = signal(0);
  readonly comment = signal('');
  readonly submitting = signal(false);
  readonly error = signal('');
  readonly successMessage = signal('');

  readonly ratingDescription = computed(() => {
    const val = this.hoverRating() || this.rating();
    return RATING_LABELS[val] ?? '';
  });

  constructor() {
    effect(() => {
      const existing = this.existingReview();
      if (existing) {
        this.rating.set(existing.rating);
        this.comment.set(existing.comment ?? '');
      } else {
        this.rating.set(0);
        this.comment.set('');
      }
      this.error.set('');
      this.successMessage.set('');
    });
  }

  selectRating(star: number): void {
    this.rating.set(star);
    this.error.set('');
  }

  onClose(): void {
    if (!this.submitting()) {
      this.closed.emit();
    }
  }

  submit(event: Event): void {
    event.preventDefault();
    if (this.submitting()) return;
    if (this.rating() < 1 || this.rating() > 5) {
      this.error.set('Please select a star rating between 1 and 5.');
      return;
    }
    if (this.comment().length > 500) {
      this.error.set('Written feedback must not exceed 500 characters.');
      return;
    }

    this.submitting.set(true);
    this.error.set('');
    const existing = this.existingReview();
    const request$ = existing
      ? this.reviewsApi.updateReview(existing.id, this.rating(), this.comment())
      : this.reviewsApi.createBookingReview(this.bookingId(), this.rating(), this.comment());

    request$.subscribe({
      next: (review) => {
        this.submitting.set(false);
        this.successMessage.set(
          existing
            ? 'Your review has been updated successfully.'
            : 'Thank you! Your review has been submitted successfully.',
        );
        this.saved.emit(review);
      },
      error: (err: { error?: { detail?: string } }) => {
        this.submitting.set(false);
        this.error.set(err?.error?.detail || 'Could not save your review. Please try again.');
      },
    });
  }

  withdraw(): void {
    const existing = this.existingReview();
    if (!existing || this.submitting()) return;
    this.submitting.set(true);
    this.error.set('');
    this.reviewsApi.withdrawReview(existing.id).subscribe({
      next: (review) => {
        this.submitting.set(false);
        this.successMessage.set('Your review has been withdrawn.');
        this.withdrawn.emit(review);
      },
      error: (err: { error?: { detail?: string } }) => {
        this.submitting.set(false);
        this.error.set(err?.error?.detail || 'Could not withdraw your review right now.');
      },
    });
  }
}
