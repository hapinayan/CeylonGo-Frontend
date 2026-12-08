import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  AdminReviewItem,
  AdminReviewStats,
  ReviewsService,
} from '../../../shared/services/reviews.service';

@Component({
  selector: 'app-admin-reviews',
  standalone: true,
  imports: [DatePipe, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="admin-reviews-page">
      <header class="page-head">
        <h1>Reviews Management</h1>
        <p>Monitor verified traveler reviews and moderate inappropriate feedback.</p>
      </header>

      <section class="stats-grid">
        <div class="stat-card"><span>Total Reviews</span><strong>{{ stats().total }}</strong></div>
        <div class="stat-card"><span>Published</span><strong>{{ stats().published }}</strong></div>
        <div class="stat-card"><span>Hidden</span><strong>{{ stats().hidden }}</strong></div>
        <div class="stat-card"><span>Withdrawn</span><strong>{{ stats().withdrawn }}</strong></div>
      </section>

      <section class="filters-row">
        <input
          type="search"
          [ngModel]="search()"
          (ngModelChange)="search.set($event)"
          placeholder="Search service or provider..."
        />
        <select [ngModel]="category()" (ngModelChange)="category.set($event); load()">
          <option value="">All Categories</option>
          <option value="homestay">Homestay</option>
          <option value="adventure">Adventure</option>
          <option value="guide">Tour Guide</option>
          <option value="bike">Motorbike</option>
          <option value="bicycle">Bicycle</option>
        </select>
        <select [ngModel]="rating()" (ngModelChange)="rating.set($event); load()">
          <option value="">All Ratings</option>
          <option value="5">5 Stars</option>
          <option value="4">4 Stars</option>
          <option value="3">3 Stars</option>
          <option value="2">2 Stars</option>
          <option value="1">1 Star</option>
        </select>
        <select [ngModel]="status()" (ngModelChange)="status.set($event); load()">
          <option value="">All Statuses</option>
          <option value="published">Published</option>
          <option value="hidden">Hidden</option>
          <option value="withdrawn">Withdrawn</option>
        </select>
        <input type="date" [ngModel]="dateFrom()" (ngModelChange)="dateFrom.set($event); load()" aria-label="From date" />
        <input type="date" [ngModel]="dateTo()" (ngModelChange)="dateTo.set($event); load()" aria-label="To date" />
        <button type="button" class="btn-primary" (click)="load()">Apply</button>
      </section>

      @if (loading()) {
        <p>Loading reviews…</p>
      } @else if (error()) {
        <div class="error-banner" role="alert">
          <span>{{ error() }}</span>
          <button type="button" (click)="load()">Retry</button>
        </div>
      } @else if (items().length === 0) {
        <div class="empty-card">No reviews match the current filters.</div>
      } @else {
        <div class="table-wrap">
          <table class="reviews-table">
            <thead>
              <tr>
                <th>Service</th>
                <th>Provider</th>
                <th>Traveler</th>
                <th>Rating</th>
                <th>Comment</th>
                <th>Date</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              @for (item of items(); track item.id) {
                <tr>
                  <td>
                    <strong>{{ item.listing_title }}</strong>
                    <div class="sub">{{ item.service_category }}</div>
                  </td>
                  <td>{{ item.provider_name }}</td>
                  <td>{{ item.traveler_name }}</td>
                  <td><span class="star-val">★ {{ item.rating }}</span></td>
                  <td class="comment-cell">{{ item.comment || '—' }}</td>
                  <td>{{ item.created_at | date:'mediumDate' }}</td>
                  <td>
                    <span class="status-pill" [attr.data-status]="item.status">{{ item.status }}</span>
                    @if (item.moderation_reason) {
                      <div class="sub" [title]="item.moderation_reason">{{ item.moderation_reason }}</div>
                    }
                  </td>
                  <td>
                    @if (item.status === 'published') {
                      <button type="button" class="btn-danger-sm" (click)="openModeration(item, 'hide')">Hide</button>
                    } @else if (item.status === 'hidden') {
                      <button type="button" class="btn-outline-sm" (click)="openModeration(item, 'restore')">Restore</button>
                    } @else {
                      <span class="sub">Withdrawn</span>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }

      @if (moderating(); as mod) {
        <div class="modal-backdrop" (click)="moderating.set(null)">
          <div class="modal-card" role="dialog" aria-modal="true" (click)="$event.stopPropagation()">
            <h2>{{ mod.action === 'hide' ? 'Hide Review' : 'Restore Review' }}</h2>
            <p class="sub">Service: <strong>{{ mod.item.listing_title }}</strong> · Traveler: {{ mod.item.traveler_name }}</p>
            <label for="mod-reason">Moderation Reason *</label>
            <textarea
              id="mod-reason"
              rows="3"
              maxlength="500"
              [ngModel]="moderationReason()"
              (ngModelChange)="moderationReason.set($event)"
              placeholder="Enter reason for audit log..."
            ></textarea>
            @if (modError()) {
              <p class="error-text" role="alert">{{ modError() }}</p>
            }
            <div class="modal-actions">
              <button type="button" class="btn-outline-sm" (click)="moderating.set(null)">Cancel</button>
              <button
                type="button"
                class="btn-primary"
                [disabled]="submittingMod()"
                (click)="submitModeration()"
              >
                {{ submittingMod() ? 'Saving…' : 'Confirm' }}
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
  styles: `
    .admin-reviews-page { padding: 24px; }
    .page-head h1 { margin: 0 0 4px; color: #0f172a; }
    .page-head p { margin: 0 0 18px; color: #64748b; }
    .stats-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(140px, 1fr));
      gap: 12px;
      margin-bottom: 18px;
    }
    @media (max-width: 720px) {
      .stats-grid { grid-template-columns: repeat(2, 1fr); }
    }
    .stat-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 14px 16px;
    }
    .stat-card span { display: block; font-size: 0.8rem; color: #64748b; }
    .stat-card strong { font-size: 1.5rem; color: #0f172a; }
    .filters-row {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
      margin-bottom: 16px;
    }
    .filters-row input, .filters-row select {
      min-height: 36px;
      padding: 0 10px;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      background: #ffffff;
    }
    .table-wrap { overflow-x: auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; }
    .reviews-table { width: 100%; border-collapse: collapse; font-size: 0.88rem; }
    .reviews-table th, .reviews-table td { padding: 12px 14px; text-align: left; border-bottom: 1px solid #f1f5f9; }
    .reviews-table th { background: #f8fafc; color: #475569; font-weight: 600; }
    .sub { font-size: 0.78rem; color: #64748b; text-transform: capitalize; }
    .comment-cell { max-width: 260px; white-space: pre-wrap; }
    .star-val { color: #d97706; font-weight: 700; }
    .status-pill {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 0.75rem;
      font-weight: 700;
      text-transform: capitalize;
    }
    .status-pill[data-status='published'] { background: #ecfdf5; color: #047857; }
    .status-pill[data-status='hidden'] { background: #fef2f2; color: #b91c1c; }
    .status-pill[data-status='withdrawn'] { background: #f1f5f9; color: #475569; }
    .btn-primary, .btn-outline-sm, .btn-danger-sm {
      padding: 6px 12px;
      border-radius: 8px;
      font-weight: 600;
      cursor: pointer;
      font-size: 0.82rem;
    }
    .btn-primary { border: none; background: #0066ff; color: #ffffff; }
    .btn-outline-sm { border: 1px solid #cbd5e1; background: #ffffff; color: #1d4ed8; }
    .btn-danger-sm { border: 1px solid #fca5a5; background: #ffffff; color: #b91c1c; }
    .modal-backdrop {
      position: fixed; inset: 0; background: rgba(15, 23, 42, 0.55);
      display: grid; place-items: center; z-index: 1200; padding: 16px;
    }
    .modal-card {
      width: 100%; max-width: 440px; background: #ffffff; border-radius: 14px; padding: 20px;
    }
    .modal-card textarea {
      width: 100%; box-sizing: border-box; border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 10px; margin-top: 6px;
    }
    .modal-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 14px; }
    .error-text { color: #b91c1c; font-size: 0.84rem; margin: 8px 0 0; }
    .empty-card, .error-banner { padding: 20px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; }
  `,
})
export class AdminReviewsComponent implements OnInit {
  private readonly reviewsApi = inject(ReviewsService);

  readonly stats = signal<AdminReviewStats>({ total: 0, published: 0, hidden: 0, withdrawn: 0 });
  readonly items = signal<AdminReviewItem[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');

  readonly search = signal('');
  readonly category = signal('');
  readonly rating = signal('');
  readonly status = signal('');
  readonly dateFrom = signal('');
  readonly dateTo = signal('');

  readonly moderating = signal<{ item: AdminReviewItem; action: 'hide' | 'restore' } | null>(null);
  readonly moderationReason = signal('');
  readonly submittingMod = signal(false);
  readonly modError = signal('');

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.reviewsApi
      .getAdminReviews({
        search: this.search() || undefined,
        category: this.category() || undefined,
        rating: this.rating() ? Number(this.rating()) : undefined,
        status: this.status() || undefined,
        date_from: this.dateFrom() || undefined,
        date_to: this.dateTo() || undefined,
        page: 1,
        limit: 50,
      })
      .subscribe({
        next: (res) => {
          this.loading.set(false);
          this.stats.set(res.stats);
          this.items.set(res.items);
        },
        error: () => {
          this.loading.set(false);
          this.error.set('Could not load reviews.');
        },
      });
  }

  openModeration(item: AdminReviewItem, action: 'hide' | 'restore'): void {
    this.moderating.set({ item, action });
    this.moderationReason.set('');
    this.modError.set('');
  }

  submitModeration(): void {
    const target = this.moderating();
    if (!target || this.submittingMod()) return;
    const reason = this.moderationReason().trim();
    if (reason.length < 3) {
      this.modError.set('Please enter a moderation reason (at least 3 characters).');
      return;
    }
    this.submittingMod.set(true);
    this.modError.set('');
    this.reviewsApi.moderateReview(target.item.id, target.action, reason).subscribe({
      next: () => {
        this.submittingMod.set(false);
        this.moderating.set(null);
        this.load();
      },
      error: (err: { error?: { detail?: string } }) => {
        this.submittingMod.set(false);
        this.modError.set(err?.error?.detail || 'Moderation action failed.');
      },
    });
  }
}
