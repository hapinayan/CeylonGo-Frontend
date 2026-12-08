import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ANONYMOUS_API_REQUEST } from '../../core/interceptors/auth.interceptor';

export type ReviewStatus = 'published' | 'hidden' | 'withdrawn';

export interface RatingBreakdown {
  five_star: number;
  four_star: number;
  three_star: number;
  two_star: number;
  one_star: number;
}

export interface ListingRatingSummary {
  listing_id: number;
  average_rating: number | null;
  total_reviews: number;
  breakdown: RatingBreakdown;
}

export interface PublicReviewItem {
  id: number;
  listing_id: number;
  rating: number;
  comment: string | null;
  reviewer_name: string;
  verified_booking: boolean;
  created_at: string;
  updated_at: string;
}

export interface PublicListingReviewsResponse {
  summary: ListingRatingSummary;
  items: PublicReviewItem[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export interface ReviewEligibilityResponse {
  booking_id: number;
  listing_id: number;
  eligible: boolean;
  reason?: string | null;
  existing_review_id?: number | null;
  can_edit?: boolean;
}

export interface TravelerReviewItem {
  id: number;
  booking_id: number;
  booking_reference: string | null;
  listing_id: number;
  listing_title: string;
  service_category: string;
  primary_image_url: string | null;
  rating: number;
  comment: string | null;
  status: ReviewStatus;
  moderation_reason?: string | null;
  created_at: string;
  updated_at: string;
}

export interface TravelerReviewsPage {
  items: TravelerReviewItem[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export interface ProviderReviewItem {
  id: number;
  listing_id: number;
  listing_title: string;
  service_category: string;
  reviewer_name: string;
  rating: number;
  comment: string | null;
  verified_booking: boolean;
  created_at: string;
}

export interface ProviderReviewsResponse {
  summary: ListingRatingSummary;
  items: ProviderReviewItem[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export interface AdminReviewItem {
  id: number;
  booking_id: number;
  booking_reference: string | null;
  listing_id: number;
  listing_title: string;
  service_category: string;
  provider_id: number;
  provider_name: string;
  traveler_id: number;
  traveler_name: string;
  rating: number;
  comment: string | null;
  status: ReviewStatus;
  moderated_by: number | null;
  moderated_at: string | null;
  moderation_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminReviewStats {
  total: number;
  published: number;
  hidden: number;
  withdrawn: number;
}

export interface AdminReviewsPage {
  stats: AdminReviewStats;
  items: AdminReviewItem[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

@Injectable({ providedIn: 'root' })
export class ReviewsService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  getListingReviews(
    listingId: number,
    page = 1,
    limit = 5,
    rating?: number,
  ): Observable<PublicListingReviewsResponse> {
    let params = new HttpParams().set('page', page).set('limit', limit);
    if (rating) params = params.set('rating', rating);
    return this.http.get<PublicListingReviewsResponse>(
      `${this.base}/listings/${listingId}/reviews`,
      { params, context: new HttpContext().set(ANONYMOUS_API_REQUEST, true) },
    );
  }

  getListingRatingSummary(listingId: number): Observable<ListingRatingSummary> {
    return this.http.get<ListingRatingSummary>(
      `${this.base}/listings/${listingId}/rating-summary`,
      { context: new HttpContext().set(ANONYMOUS_API_REQUEST, true) },
    );
  }

  getBookingEligibility(bookingId: number): Observable<ReviewEligibilityResponse> {
    return this.http.get<ReviewEligibilityResponse>(
      `${this.base}/bookings/${bookingId}/review-eligibility`,
    );
  }

  getBookingReview(bookingId: number): Observable<TravelerReviewItem> {
    return this.http.get<TravelerReviewItem>(`${this.base}/bookings/${bookingId}/review`);
  }

  createBookingReview(
    bookingId: number,
    rating: number,
    comment?: string | null,
  ): Observable<TravelerReviewItem> {
    return this.http.post<TravelerReviewItem>(`${this.base}/bookings/${bookingId}/review`, {
      rating,
      comment: comment?.trim() ? comment.trim() : null,
    });
  }

  updateReview(
    reviewId: number,
    rating: number,
    comment?: string | null,
  ): Observable<TravelerReviewItem> {
    return this.http.patch<TravelerReviewItem>(`${this.base}/reviews/${reviewId}`, {
      rating,
      comment: comment?.trim() ? comment.trim() : null,
    });
  }

  withdrawReview(reviewId: number): Observable<TravelerReviewItem> {
    return this.http.delete<TravelerReviewItem>(`${this.base}/reviews/${reviewId}`);
  }

  getMyReviews(page = 1, limit = 20): Observable<TravelerReviewsPage> {
    const params = new HttpParams().set('page', page).set('limit', limit);
    return this.http.get<TravelerReviewsPage>(`${this.base}/reviews/my`, { params });
  }

  getProviderReviews(filters?: {
    listing_id?: number;
    category?: string;
    rating?: number;
    page?: number;
    limit?: number;
  }): Observable<ProviderReviewsResponse> {
    let params = new HttpParams()
      .set('page', filters?.page ?? 1)
      .set('limit', filters?.limit ?? 20);
    if (filters?.listing_id) params = params.set('listing_id', filters.listing_id);
    if (filters?.category) params = params.set('category', filters.category);
    if (filters?.rating) params = params.set('rating', filters.rating);
    return this.http.get<ProviderReviewsResponse>(`${this.base}/provider/reviews`, { params });
  }

  getAdminReviews(filters?: {
    category?: string;
    rating?: number;
    status?: string;
    date_from?: string;
    date_to?: string;
    search?: string;
    page?: number;
    limit?: number;
  }): Observable<AdminReviewsPage> {
    let params = new HttpParams()
      .set('page', filters?.page ?? 1)
      .set('limit', filters?.limit ?? 20);
    if (filters?.category) params = params.set('category', filters.category);
    if (filters?.rating) params = params.set('rating', filters.rating);
    if (filters?.status) params = params.set('status', filters.status);
    if (filters?.date_from) params = params.set('date_from', filters.date_from);
    if (filters?.date_to) params = params.set('date_to', filters.date_to);
    if (filters?.search?.trim()) params = params.set('search', filters.search.trim());
    return this.http.get<AdminReviewsPage>(`${this.base}/admin/reviews`, { params });
  }

  moderateReview(
    reviewId: number,
    action: 'hide' | 'restore',
    reason: string,
  ): Observable<AdminReviewItem> {
    return this.http.patch<AdminReviewItem>(
      `${this.base}/admin/reviews/${reviewId}/moderation`,
      { action, reason },
    );
  }
}
