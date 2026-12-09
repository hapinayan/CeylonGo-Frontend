import { Component, DestroyRef, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, Observable } from 'rxjs';
import { AccountConfirmDialogComponent } from '../shared/account/account-confirm-dialog.component';
import { RecommendationService } from './recommendation.service';

@Component({
  selector: 'app-recommendation-settings',
  imports: [AccountConfirmDialogComponent],
  template: `
    <section aria-labelledby="recommendation-preferences">
      <h2 id="recommendation-preferences">Recommendation Preferences</h2>
      @if (loaded()) {
        <label class="preference-row">
          <span>
            <strong>Personalized Recommendations</strong>
            <small>Allow CeylonGo to use your searches, viewed services, wishlist activity and booking history to improve your recommendations.</small>
          </span>
          <input
            type="checkbox"
            role="switch"
            class="account-toggle"
            aria-label="Personalized Recommendations"
            [checked]="enabled()"
            [disabled]="busy()"
            (change)="save($any($event.target).checked)"
          />
        </label>
        <div class="history-row">
          <span>
            <strong>Recommendation history</strong>
            <small>Clear the searches and views used for recommendations.</small>
          </span>
          <button type="button" class="danger" [disabled]="busy()" (click)="confirming.set(true)">
            Clear Recommendation History
          </button>
        </div>
      } @else if (busy()) {
        <p role="status">Loading recommendation settings…</p>
      } @else {
        <button type="button" (click)="load()">Retry loading settings</button>
      }
      @if (message()) {
        <p [attr.role]="failed() ? 'alert' : 'status'">{{ message() }}</p>
      }
    </section>
    @if (confirming()) {
      <app-account-confirm-dialog
        title="Clear recommendation history?"
        message="This clears recommendation searches and views. Your bookings, wishlist items, and account information are kept."
        [open]="true"
        [destructive]="true"
        confirmLabel="Clear history"
        (confirmed)="clear()"
        (cancelled)="confirming.set(false)"
      />
    }
  `,

  styleUrls: ['../shared/account/account-toggle.css'],
  styles: `
    section {
      background: #fff;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      padding: clamp(.9rem, 2.2cqw, 1.25rem);
      color: #082b5c;
    }
    h2 { margin: 0; font-size: 1.08rem; }
    .preference-row, .history-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: .75rem;
      padding: .8rem 0;
    }
    .history-row { border-top: 1px solid #e2e8f0; flex-wrap: wrap; padding-bottom: 0; }
    strong, small { display: block; }
    strong { font-size: .9rem; }
    small, p { color: #475569; font-size: .84rem; line-height: 1.5; }
    small { margin-top: .15rem; }
    button {
      min-height: 36px; border: 1px solid #cbd5e1; border-radius: 9px;
      padding: .45rem .8rem; font: inherit; font-size: .82rem; font-weight: 600;
      color: #082b5c; background: #fff; cursor: pointer;
    }
    button.danger { color: #b91c1c; }
    button:disabled { opacity: .55; cursor: wait; }
    [role='alert'] { color: #b91c1c; }
  `,
})
export class RecommendationSettings {
  private readonly api = inject(RecommendationService);
  private readonly destroy = inject(DestroyRef);
  readonly busy = signal(false);
  readonly loaded = signal(false);
  readonly enabled = signal(false);
  readonly confirming = signal(false);
  readonly message = signal('');
  readonly failed = signal(false);
  constructor() {
    effect(() => {
      const session = this.api.session();
      this.loaded.set(false);
      this.enabled.set(false);
      this.confirming.set(false);
      this.busy.set(false);
      this.message.set('');
      if (session) this.load();
    });
  }
  load() {
    const session = this.api.session();
    this.busy.set(true);
    this.message.set('');
    this.api
      .getSettings()
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => {
          if (this.api.session() === session) this.busy.set(false);
        }),
      )
      .subscribe({
        next: (settings) => {
          if (this.api.session() !== session) return;
          this.enabled.set(settings.behavioral_personalization);
          this.loaded.set(true);
        },
        error: () => {
          if (this.api.session() !== session) return;
          this.failed.set(true);
          this.message.set('Could not load recommendation settings.');
        },
      });
  }
  save(enabled: boolean) {
    this.change(enabled);
  }
  clear() {
    this.confirming.set(false);
    this.change();
  }
  private change(enabled?: boolean) {
    const session = this.api.session();
    const request: Observable<unknown> =
      enabled === undefined ? this.api.clearHistory() : this.api.updateSettings(enabled);
    const before = this.enabled();
    if (enabled !== undefined) this.enabled.set(enabled);
    this.busy.set(true);
    this.failed.set(false);
    this.message.set(enabled === undefined ? 'Clearing history…' : 'Saving preference…');
    request
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => {
          if (this.api.session() === session) this.busy.set(false);
        }),
      )
      .subscribe({
        next: () => {
          if (this.api.session() !== session) return;
          if (enabled !== undefined) this.enabled.set(enabled);
          this.message.set(
            enabled === undefined ? 'Recommendation history cleared.' : 'Preference saved.',
          );
        },
        error: () => {
          if (this.api.session() !== session) return;
          if (enabled !== undefined) this.enabled.set(before);
          this.failed.set(true);
          this.message.set(
            enabled === undefined
              ? 'Could not clear recommendation history.'
              : 'Could not save your preference.',
          );
        },
      });
  }
}
