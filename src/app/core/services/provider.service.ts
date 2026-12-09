import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, throwError } from 'rxjs';

import { environment } from '../../../environments/environment';
import { ProviderPreviewService } from '../../provider/provider-preview.service';
import {
  ArtisanProductDetails,
  ArtisanProductImage,
  ArtisanProductInput,
  ArtisanProductPage,
  AvailabilitySlotCreate,
  AvailabilitySlotResponse,
  BookingStatusUpdateRequest,
  EvidenceFileKind,
  EvidenceFileResponse,
  EvidenceUpdate,
  GuidePackageDetails,
  GuidePackagePayload,
  HomestayBookingDetails,
  HomestayDraftState,
  HomestayRoom,
  ListingCategory,
  ListingDraftUpdate,
  ListingMediaResponse,
  ProviderDashboardStats,
  RentalUnitCreatePayload,
  RentalUnitResponse,
  RentalUnitUpdatePayload,
  ReviewListing,
  RoomUpdate,
} from '../models/provider.models';
import { ProviderAuthService } from './provider-auth.service';

const DRAFT_STORAGE_KEY = 'ceylongo_provider_homestay_draft_v2';

@Injectable({
  providedIn: 'root',
})
export class ProviderService {
  private readonly http = inject(HttpClient);
  private readonly providerAuth = inject(ProviderAuthService);
  private readonly previewService = inject(ProviderPreviewService);
  private readonly baseUrl = environment.apiBaseUrl;

  private isPreviewMode(): boolean {
    return this.previewService?.isPreview?.() ?? false;
  }

  private previewActionBlocked<T>(): Observable<T> {
    return throwError(() => ({
      status: 403,
      message: 'Uploads, submissions, publishing, and booking updates are disabled in Preview Mode.',
    }));
  }

  private getAuthHeaders(isMultipart = false): HttpHeaders {
    const token =
      typeof this.providerAuth?.getToken === 'function' ? this.providerAuth.getToken() : null;
    let headers = new HttpHeaders();
    if (!isMultipart) {
      headers = headers.set('Content-Type', 'application/json');
    }
    if (token) {
      headers = headers.set('Authorization', `Bearer ${token}`);
    }
    return headers;
  }

  /**
   * Retrieves real dashboard statistics from backend listings and bookings.
   */
  getDashboardStats(): Observable<ProviderDashboardStats> {
    if (this.isPreviewMode()) {
      return of(this.previewService.dashboardStats);
    }

    return forkJoin({
      listings: this.getProviderListings().pipe(catchError(() => of([] as ReviewListing[]))),
      bookings: this.getProviderBookings().pipe(
        catchError(() => of([] as HomestayBookingDetails[]))
      ),
    }).pipe(
      map(({ listings, bookings }) => {
        const total_listings = listings.length;
        const published_listings = listings.filter(
          (l) => l.verification_status === 'approved' && l.listing.is_active
        ).length;
        const pending_approvals = listings.filter(
          (l) =>
            l.verification_status === 'pending' ||
            l.verification_status === 'more_evidence_required'
        ).length;
        const total_bookings = bookings.length;

        return {
          total_listings,
          published_listings,
          pending_approvals,
          total_bookings,
        };
      })
    );
  }

  // ==========================================
  // PROVIDER LISTING APIS
  // ==========================================

  /**
   * Create an initial draft listing for a provider.
   * Endpoint: POST /api/v1/provider/listings
   */
  createDraftListing(category: ListingCategory = 'homestay'): Observable<ReviewListing> {
    if (this.isPreviewMode()) {
      return this.previewActionBlocked();
    }
    return this.http.post<ReviewListing>(
      `${this.baseUrl}/provider/listings`,
      { category },
      { headers: this.getAuthHeaders() }
    );
  }

  /**
   * Retrieve all listings registered by this provider.
   * Endpoint: GET /api/v1/provider/listings
   */
  getProviderListings(
    limit = 100,
    offset = 0,
    category?: ListingCategory
  ): Observable<ReviewListing[]> {
    if (this.isPreviewMode()) {
      const items = this.previewService.sampleListings.filter(
        (item) => !category || item.listing.category === category
      );
      return of(items.slice(offset, offset + limit));
    }

    let url = `${this.baseUrl}/provider/listings?limit=${limit}&offset=${offset}`;
    if (category) {
      url += `&category=${encodeURIComponent(category)}`;
    }
    return this.http.get<ReviewListing[]>(url, { headers: this.getAuthHeaders() }).pipe(
      map((res) => (Array.isArray(res) ? res : [])),
      catchError((err) => {
        console.warn('Error fetching provider listings:', err);
        return of([] as ReviewListing[]);
      })
    );
  }

  /**
   * Retrieve a single listing review detail.
   * Endpoint: GET /api/v1/provider/listings/{listing_id}
   */
  getProviderListing(listingId: number): Observable<ReviewListing | null> {
    if (this.isPreviewMode()) {
      return of(
        this.previewService.sampleListings.find((l) => l.listing.id === listingId) ?? null
      );
    }

    return this.http
      .get<ReviewListing>(`${this.baseUrl}/provider/listings/${listingId}`, {
        headers: this.getAuthHeaders(),
      })
      .pipe(catchError(() => of(null)));
  }

  /**
   * Update draft details (basic info, location, rules, metadata).
   * Material edits return an approved listing to draft on the backend.
   * Endpoint: PATCH /api/v1/provider/listings/{listing_id}
   */
  updateListingDraft(
    listingId: number,
    payload: ListingDraftUpdate
  ): Observable<ReviewListing> {
    if (this.isPreviewMode()) {
      return this.previewActionBlocked();
    }
    return this.http.patch<ReviewListing>(
      `${this.baseUrl}/provider/listings/${listingId}`,
      payload,
      { headers: this.getAuthHeaders() }
    );
  }

  /**
   * Submit listing for admin verification.
   * Used for both initial submission and resubmission after feedback.
   * Endpoint: POST /api/v1/provider/listings/{listing_id}/submit
   */
  submitListing(listingId: number): Observable<ReviewListing> {
    if (this.isPreviewMode()) {
      return this.previewActionBlocked();
    }
    return this.http.post<ReviewListing>(
      `${this.baseUrl}/provider/listings/${listingId}/submit`,
      {},
      { headers: this.getAuthHeaders() }
    );
  }

  /**
   * Publish an approved listing to make it discoverable by travelers.
   * Endpoint: POST /api/v1/provider/listings/{listing_id}/publish
   */
  publishListing(listingId: number): Observable<ReviewListing> {
    if (this.isPreviewMode()) {
      return this.previewActionBlocked();
    }
    return this.http.post<ReviewListing>(
      `${this.baseUrl}/provider/listings/${listingId}/publish`,
      {},
      { headers: this.getAuthHeaders() }
    );
  }

  /**
   * Unpublish an active listing.
   * Endpoint: POST /api/v1/provider/listings/{listing_id}/unpublish
   */
  unpublishListing(listingId: number): Observable<ReviewListing> {
    if (this.isPreviewMode()) {
      return this.previewActionBlocked();
    }
    return this.http.post<ReviewListing>(
      `${this.baseUrl}/provider/listings/${listingId}/unpublish`,
      {},
      { headers: this.getAuthHeaders() }
    );
  }

  // ==========================================
  // PHOTO MANAGEMENT APIS
  // ==========================================

  /**
   * Upload listing photo via multipart form-data (Max 5MB for JPEG/PNG/WebP).
   * Endpoint: POST /api/v1/provider/listings/{listing_id}/photos
   */
  uploadPhoto(
    listingId: number,
    file: File,
    altText?: string
  ): Observable<ListingMediaResponse> {
    if (this.isPreviewMode()) {
      return this.previewActionBlocked();
    }
    const formData = new FormData();
    formData.append('file', file);
    if (altText) {
      formData.append('alt_text', altText);
    }
    return this.http.post<ListingMediaResponse>(
      `${this.baseUrl}/provider/listings/${listingId}/photos`,
      formData,
      { headers: this.getAuthHeaders(true) }
    );
  }

  /**
   * Designate cover photo for the listing.
   * Endpoint: PUT /api/v1/provider/listings/{listing_id}/photos/{photo_id}/cover
   */
  setCoverPhoto(listingId: number, photoId: number): Observable<ReviewListing> {
    if (this.isPreviewMode()) {
      return this.previewActionBlocked();
    }
    return this.http.put<ReviewListing>(
      `${this.baseUrl}/provider/listings/${listingId}/photos/${photoId}/cover`,
      {},
      { headers: this.getAuthHeaders() }
    );
  }

  /**
   * Delete a listing photo.
   * Endpoint: DELETE /api/v1/provider/listings/{listing_id}/photos/{photo_id}
   */
  deletePhoto(listingId: number, photoId: number): Observable<any> {
    if (this.isPreviewMode()) {
      return this.previewActionBlocked();
    }
    return this.http.delete(
      `${this.baseUrl}/provider/listings/${listingId}/photos/${photoId}`,
      { headers: this.getAuthHeaders() }
    );
  }

  /**
   * Fetch authenticated photo preview blob.
   * Endpoint: GET /api/v1/provider/listings/{listing_id}/photos/{photo_id}
   */
  getPhotoBlob(listingId: number, photoId: number): Observable<Blob> {
    if (this.isPreviewMode()) {
      return of(this.previewService.getSamplePhotoBlob());
    }
    return this.http.get(
      `${this.baseUrl}/provider/listings/${listingId}/photos/${photoId}`,
      {
        headers: this.getAuthHeaders(),
        responseType: 'blob',
      }
    );
  }

  // ==========================================
  // VERIFICATION EVIDENCE APIS
  // ==========================================

  /**
   * Save external reputation links and notes.
   * Endpoint: PUT /api/v1/provider/listings/{listing_id}/evidence
   */
  saveEvidence(listingId: number, payload: EvidenceUpdate): Observable<ReviewListing> {
    if (this.isPreviewMode()) {
      return this.previewActionBlocked();
    }
    return this.http.put<ReviewListing>(
      `${this.baseUrl}/provider/listings/${listingId}/evidence`,
      payload,
      { headers: this.getAuthHeaders() }
    );
  }

  /**
   * Upload verification evidence file (PDF up to 10MB, Video up to 25MB, Images up to 5MB).
   * redacted=true for customer feedback screenshots.
   * Endpoint: POST /api/v1/provider/listings/{listing_id}/evidence/files
   */
  uploadEvidenceFile(
    listingId: number,
    file: File,
    kind: EvidenceFileKind,
    redacted: boolean = false,
    unitId?: number
  ): Observable<EvidenceFileResponse> {
    if (this.isPreviewMode()) {
      return this.previewActionBlocked();
    }
    const formData = new FormData();
    formData.append('file', file);
    formData.append('kind', kind);
    formData.append('redacted', String(redacted));
    if (unitId !== undefined) formData.append('unit_id', String(unitId));

    return this.http.post<EvidenceFileResponse>(
      `${this.baseUrl}/provider/listings/${listingId}/evidence/files`,
      formData,
      { headers: this.getAuthHeaders(true) }
    );
  }

  /**
   * Delete an attached evidence file.
   * Endpoint: DELETE /api/v1/provider/listings/{listing_id}/evidence/files/{file_id}
   */
  deleteEvidenceFile(listingId: number, fileId: string): Observable<any> {
    if (this.isPreviewMode()) {
      return this.previewActionBlocked();
    }
    return this.http.delete(
      `${this.baseUrl}/provider/listings/${listingId}/evidence/files/${fileId}`,
      { headers: this.getAuthHeaders() }
    );
  }

  /**
   * Fetch authenticated evidence preview blob without exposing tokens in URL.
   * Endpoint: GET /api/v1/provider/listings/{listing_id}/evidence/files/{file_id}
   */
  getEvidenceFileBlob(listingId: number, fileId: string): Observable<Blob> {
    if (this.isPreviewMode()) {
      return this.previewActionBlocked();
    }
    return this.http.get(
      `${this.baseUrl}/provider/listings/${listingId}/evidence/files/${fileId}`,
      {
        headers: this.getAuthHeaders(),
        responseType: 'blob',
      }
    );
  }

  // ==========================================
  // ROOM AND AVAILABILITY APIS
  // ==========================================

  /**
   * Add a room to the homestay listing.
   * Endpoint: POST /api/v1/provider/listings/{listing_id}/rooms
   */
  addRoom(listingId: number, room: RoomUpdate): Observable<HomestayRoom> {
    if (this.isPreviewMode()) {
      return this.previewActionBlocked();
    }
    return this.http.post<HomestayRoom>(
      `${this.baseUrl}/provider/listings/${listingId}/rooms`,
      room,
      { headers: this.getAuthHeaders() }
    );
  }

  /**
   * Update room specifications.
   * Routine room pricing, inventory, and availability updates preserve approval.
   * Endpoint: PATCH /api/v1/provider/listings/{listing_id}/rooms/{room_id}
   */
  updateRoom(
    listingId: number,
    roomId: number,
    room: Partial<RoomUpdate>
  ): Observable<HomestayRoom> {
    if (this.isPreviewMode()) {
      return this.previewActionBlocked();
    }
    return this.http.patch<HomestayRoom>(
      `${this.baseUrl}/provider/listings/${listingId}/rooms/${roomId}`,
      room,
      { headers: this.getAuthHeaders() }
    );
  }

  /**
   * Retrieve availability slots for a listing.
   * Endpoint: GET /api/v1/provider/listings/{listing_id}/availability
   */
  getAvailabilitySlots(
    listingId: number,
    limit = 100,
    offset = 0
  ): Observable<AvailabilitySlotResponse[]> {
    if (this.isPreviewMode()) {
      const slots = this.previewService.sampleSlotsMap[listingId] ?? [];
      return of(slots.slice(offset, offset + limit));
    }
    return this.http.get<AvailabilitySlotResponse[]>(
      `${this.baseUrl}/provider/listings/${listingId}/availability?limit=${limit}&offset=${offset}`,
      { headers: this.getAuthHeaders() }
    );
  }

  /**
   * Add an availability slot / date block.
   * Endpoint: POST /api/v1/provider/listings/{listing_id}/availability
   */
  addAvailabilitySlot(
    listingId: number,
    slot: AvailabilitySlotCreate
  ): Observable<AvailabilitySlotResponse> {
    if (this.isPreviewMode()) {
      return this.previewActionBlocked();
    }
    return this.http.post<AvailabilitySlotResponse>(
      `${this.baseUrl}/provider/listings/${listingId}/availability`,
      slot,
      { headers: this.getAuthHeaders() }
    );
  }

  /**
   * Update an availability slot.
   * Endpoint: PUT /api/v1/provider/listings/{listing_id}/availability/{slot_id}
   */
  updateAvailabilitySlot(
    listingId: number,
    slotId: number,
    slot: AvailabilitySlotCreate | Partial<AvailabilitySlotCreate>
  ): Observable<AvailabilitySlotResponse> {
    if (this.isPreviewMode()) {
      return this.previewActionBlocked();
    }
    return this.http.put<AvailabilitySlotResponse>(
      `${this.baseUrl}/provider/listings/${listingId}/availability/${slotId}`,
      slot,
      { headers: this.getAuthHeaders() }
    );
  }

  // ==========================================
  // TOUR GUIDE PACKAGE APIS
  // ==========================================

  /**
   * Retrieve all tour packages (active + inactive) for an owned guide listing.
   * Endpoint: GET /api/v1/provider/listings/{listing_id}/packages
   */
  getGuidePackages(listingId: number): Observable<GuidePackageDetails[]> {
    if (this.isPreviewMode()) {
      const sample = this.previewService.sampleListings.find(
        (item) => item.listing.id === listingId && item.listing.category === 'guide'
      );
      const packages = sample?.details?.['packages'];
      return of(Array.isArray(packages) ? (packages as GuidePackageDetails[]) : []);
    }

    return this.http
      .get<GuidePackageDetails[]>(
        `${this.baseUrl}/provider/listings/${listingId}/packages`,
        { headers: this.getAuthHeaders() }
      )
      .pipe(map((res) => (Array.isArray(res) ? res : [])));
  }

  /**
   * Create a scheduled tour package for an owned guide listing.
   * Endpoint: POST /api/v1/provider/listings/{listing_id}/packages
   */
  createGuidePackage(
    listingId: number,
    payload: GuidePackagePayload
  ): Observable<GuidePackageDetails> {
    if (this.isPreviewMode()) {
      return this.previewActionBlocked();
    }
    return this.http.post<GuidePackageDetails>(
      `${this.baseUrl}/provider/listings/${listingId}/packages`,
      payload,
      { headers: this.getAuthHeaders() }
    );
  }

  /**
   * Update or deactivate an owned guide tour package.
   * Endpoint: PUT /api/v1/provider/listings/{listing_id}/packages/{package_id}
   */
  updateGuidePackage(
    listingId: number,
    packageId: number,
    payload: GuidePackagePayload
  ): Observable<GuidePackageDetails> {
    if (this.isPreviewMode()) {
      return this.previewActionBlocked();
    }
    return this.http.put<GuidePackageDetails>(
      `${this.baseUrl}/provider/listings/${listingId}/packages/${packageId}`,
      payload,
      { headers: this.getAuthHeaders() }
    );
  }

  /**
   * Create a physical fleet unit for an owned rental listing.
   * Endpoint: POST /api/v1/provider/listings/{listing_id}/units
   */
  createRentalUnit(
    listingId: number,
    payload: RentalUnitCreatePayload
  ): Observable<RentalUnitResponse> {
    if (this.isPreviewMode()) {
      return this.previewActionBlocked();
    }
    return this.http.post<RentalUnitResponse>(
      `${this.baseUrl}/provider/listings/${listingId}/units`,
      payload,
      { headers: this.getAuthHeaders() }
    );
  }

  /**
   * Update label or active state of a physical rental fleet unit.
   * Routine unit updates preserve admin approval.
   * Endpoint: PATCH /api/v1/provider/listings/{listing_id}/units/{unit_id}
   */
  updateRentalUnit(
    listingId: number,
    unitId: number,
    payload: RentalUnitUpdatePayload
  ): Observable<RentalUnitResponse> {
    if (this.isPreviewMode()) {
      return this.previewActionBlocked();
    }
    return this.http.patch<RentalUnitResponse>(
      `${this.baseUrl}/provider/listings/${listingId}/units/${unitId}`,
      payload,
      { headers: this.getAuthHeaders() }
    );
  }

  // ==========================================
  // ARTISAN SHOWCASE PRODUCTS & PHOTOS APIS
  // ==========================================

  /**
   * List owned Artisan showcase products (including inactive items).
   * Endpoint: GET /api/v1/provider/listings/{listing_id}/products
   */
  getArtisanProducts(
    listingId: number,
    page = 1,
    pageSize = 50
  ): Observable<ArtisanProductPage> {
    if (this.isPreviewMode()) {
      const sample = this.previewService.sampleListings.find((l) => l.listing.id === listingId);
      const rawUnits = Array.isArray(sample?.listing?.units) ? sample!.listing.units : [];
      const items: ArtisanProductDetails[] = rawUnits.map((u: any) => ({
        id: u.id,
        artisan_listing_id: listingId,
        listing_title: sample?.listing?.title ?? 'Sample Artisan Workshop',
        title: u.label || u.title || 'Sample Craft',
        category: 'Handicrafts',
        description: u.notes || 'Sample Artisan showcase piece.',
        materials: 'Traditional local materials',
        price: sample?.listing?.price ? Number(sample.listing.price) : null,
        currency: 'LKR',
        item_type: 'product',
        image_url: sample?.listing?.media?.[0]?.image_url ?? null,
        is_available: u.is_active !== false,
        is_active: u.is_active !== false,
        approval_status: sample?.verification_status ?? 'approved',
        images: [],
        product_images: [],
        created_at: sample?.listing?.created_at ?? '',
        updated_at: sample?.listing?.created_at ?? '',
      }));
      return of({ items, total: items.length, page: 1, page_size: pageSize, total_pages: 1 });
    }

    return this.http.get<ArtisanProductPage>(
      `${this.baseUrl}/provider/listings/${listingId}/products?page=${page}&page_size=${pageSize}`,
      { headers: this.getAuthHeaders() }
    );
  }

  /**
   * Get single owned Artisan product details.
   * Endpoint: GET /api/v1/provider/listings/{listing_id}/products/{product_id}
   */
  getArtisanProduct(listingId: number, productId: number): Observable<ArtisanProductDetails> {
    return this.http.get<ArtisanProductDetails>(
      `${this.baseUrl}/provider/listings/${listingId}/products/${productId}`,
      { headers: this.getAuthHeaders() }
    );
  }

  /**
   * Create a showcase product for an owned Artisan listing.
   * Endpoint: POST /api/v1/provider/listings/{listing_id}/products
   */
  createArtisanProduct(
    listingId: number,
    payload: ArtisanProductInput
  ): Observable<ArtisanProductDetails> {
    if (this.isPreviewMode()) {
      return this.previewActionBlocked();
    }
    return this.http.post<ArtisanProductDetails>(
      `${this.baseUrl}/provider/listings/${listingId}/products`,
      payload,
      { headers: this.getAuthHeaders() }
    );
  }

  /**
   * Update or deactivate/reactivate an owned Artisan showcase product.
   * Endpoint: PUT /api/v1/provider/listings/{listing_id}/products/{product_id}
   */
  updateArtisanProduct(
    listingId: number,
    productId: number,
    payload: ArtisanProductInput
  ): Observable<ArtisanProductDetails> {
    if (this.isPreviewMode()) {
      return this.previewActionBlocked();
    }
    return this.http.put<ArtisanProductDetails>(
      `${this.baseUrl}/provider/listings/${listingId}/products/${productId}`,
      payload,
      { headers: this.getAuthHeaders() }
    );
  }

  /**
   * Soft-deactivate an owned Artisan showcase product.
   * Endpoint: DELETE /api/v1/provider/listings/{listing_id}/products/{product_id}
   */
  deleteArtisanProduct(listingId: number, productId: number): Observable<void> {
    if (this.isPreviewMode()) {
      return this.previewActionBlocked();
    }
    return this.http.delete<void>(
      `${this.baseUrl}/provider/listings/${listingId}/products/${productId}`,
      { headers: this.getAuthHeaders() }
    );
  }

  /**
   * Upload a photo for an owned Artisan product (JPEG/PNG/WebP up to 5MB, max 12 photos).
   * Endpoint: POST /api/v1/provider/listings/{listing_id}/products/{product_id}/images
   */
  uploadArtisanProductPhoto(
    listingId: number,
    productId: number,
    file: File,
    caption?: string
  ): Observable<ArtisanProductImage> {
    if (this.isPreviewMode()) {
      return this.previewActionBlocked();
    }
    const formData = new FormData();
    formData.append('file', file);
    if (caption && caption.trim()) {
      formData.append('caption', caption.trim().slice(0, 160));
    }
    return this.http.post<ArtisanProductImage>(
      `${this.baseUrl}/provider/listings/${listingId}/products/${productId}/images`,
      formData,
      { headers: this.getAuthHeaders(true) }
    );
  }

  /**
   * Fetch authenticated product photo preview blob.
   * Endpoint: GET /api/v1/provider/listings/{listing_id}/products/{product_id}/images/{photo_id}
   */
  getArtisanProductPhotoBlob(
    listingId: number,
    productId: number,
    photoId: number
  ): Observable<Blob> {
    if (this.isPreviewMode()) {
      return of(this.previewService.getSamplePhotoBlob());
    }
    return this.http.get(
      `${this.baseUrl}/provider/listings/${listingId}/products/${productId}/images/${photoId}`,
      {
        headers: this.getAuthHeaders(),
        responseType: 'blob',
      }
    );
  }

  /**
   * Delete a product photo from an owned Artisan showcase item.
   * Endpoint: DELETE /api/v1/provider/listings/{listing_id}/products/{product_id}/images/{photo_id}
   */
  deleteArtisanProductPhoto(
    listingId: number,
    productId: number,
    photoId: number
  ): Observable<void> {
    if (this.isPreviewMode()) {
      return this.previewActionBlocked();
    }
    return this.http.delete<void>(
      `${this.baseUrl}/provider/listings/${listingId}/products/${productId}/images/${photoId}`,
      { headers: this.getAuthHeaders() }
    );
  }

  // ==========================================
  // PROVIDER BOOKINGS APIS
  // ==========================================

  /**
   * Retrieve reservations for this provider's listings.
   * Endpoint: GET /api/v1/provider/bookings
   */
  getProviderBookings(
    status?: string,
    category?: ListingCategory
  ): Observable<HomestayBookingDetails[]> {
    if (this.isPreviewMode()) {
      const categoryByListing = new Map(
        this.previewService.sampleListings.map((l) => [l.listing.id, l.listing.category])
      );
      const filtered = this.previewService.sampleBookings.filter((b) => {
        if (status && b.status !== status) return false;
        if (category && categoryByListing.get(b.listing_id) !== category) return false;
        return true;
      });
      return of(filtered);
    }

    const params: string[] = [];
    if (status) {
      params.push(`status=${encodeURIComponent(status)}`);
    }
    if (category) {
      params.push(`category=${encodeURIComponent(category)}`);
    }
    const url = `${this.baseUrl}/provider/bookings${params.length ? '?' + params.join('&') : ''}`;
    return this.http.get<HomestayBookingDetails[]>(url, { headers: this.getAuthHeaders() }).pipe(
      map((res) => (Array.isArray(res) ? res : [])),
      catchError((err) => {
        console.warn('Error fetching provider bookings:', err);
        return of([] as HomestayBookingDetails[]);
      })
    );
  }

  /**
   * Retrieve single reservation details.
   * Endpoint: GET /api/v1/provider/bookings/{booking_id}
   */
  getProviderBooking(bookingId: number): Observable<HomestayBookingDetails | null> {
    if (this.isPreviewMode()) {
      return of(
        this.previewService.sampleBookings.find((b) => b.id === bookingId) ?? null
      );
    }
    return this.http
      .get<HomestayBookingDetails>(`${this.baseUrl}/provider/bookings/${bookingId}`, {
        headers: this.getAuthHeaders(),
      })
      .pipe(catchError(() => of(null)));
  }

  /**
   * Update booking status (confirm, reject, cancel).
   * Endpoint: PATCH /api/v1/bookings/{booking_id}/status
   */
  updateBookingStatus(
    bookingId: number,
    payload: BookingStatusUpdateRequest
  ): Observable<any> {
    if (this.isPreviewMode()) {
      return this.previewActionBlocked();
    }
    return this.http.patch(
      `${this.baseUrl}/bookings/${bookingId}/status`,
      payload,
      { headers: this.getAuthHeaders() }
    );
  }

  /**
   * Backward-compatible alias for provider bookings.
   */
  getMyBookings(): Observable<any[]> {
    if (this.isPreviewMode()) {
      return of(this.previewService.dashboardBookings);
    }
    return this.getProviderBookings();
  }

  /**
   * Backward-compatible alias for provider listings.
   */
  getMyListings(): Observable<any[]> {
    return this.getProviderListings();
  }

  // ==========================================
  // LOCAL DRAFT MANAGEMENT
  // ==========================================

  saveDraft(draft: HomestayDraftState): void {
    if (this.isPreviewMode() || typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // Ignore
    }
  }

  getDraft(): HomestayDraftState | null {
    if (this.isPreviewMode() || typeof localStorage === 'undefined') return null;
    try {
      const data = localStorage.getItem(DRAFT_STORAGE_KEY);
      return data ? JSON.parse(data) : null;
    } catch {
      return null;
    }
  }

  clearDraft(): void {
    if (this.isPreviewMode() || typeof localStorage === 'undefined') return;
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // Ignore
    }
  }

  // ==========================================
  // ARTISAN VISIT SETTINGS, SLOTS & SUBSCRIPTION
  // ==========================================

  getArtisanVisitSettings(listingId: number): Observable<any> {
    return this.http.get(`${this.baseUrl}/provider/listings/${listingId}/visit-settings`, {
      headers: this.getAuthHeaders(),
    });
  }

  updateArtisanVisitSettings(listingId: number, payload: any): Observable<any> {
    return this.http.put(`${this.baseUrl}/provider/listings/${listingId}/visit-settings`, payload, {
      headers: this.getAuthHeaders(),
    });
  }

  getArtisanSlots(listingId: number): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseUrl}/provider/listings/${listingId}/slots`, {
      headers: this.getAuthHeaders(),
    });
  }

  createArtisanSlot(listingId: number, payload: any): Observable<any> {
    return this.http.post(`${this.baseUrl}/provider/listings/${listingId}/slots`, payload, {
      headers: this.getAuthHeaders(),
    });
  }

  updateArtisanSlot(listingId: number, slotId: number, payload: any): Observable<any> {
    return this.http.patch(`${this.baseUrl}/provider/listings/${listingId}/slots/${slotId}`, payload, {
      headers: this.getAuthHeaders(),
    });
  }

  deleteArtisanSlot(listingId: number, slotId: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/provider/listings/${listingId}/slots/${slotId}`, {
      headers: this.getAuthHeaders(),
    });
  }

  getArtisanSubscription(listingId: number): Observable<any> {
    return this.http.get(`${this.baseUrl}/provider/listings/${listingId}/subscription`, {
      headers: this.getAuthHeaders(),
    });
  }

  payArtisanSubscription(listingId: number, confirmPayment: boolean, requestKey: string): Observable<any> {
    return this.http.post(
      `${this.baseUrl}/provider/listings/${listingId}/subscription/pay`,
      { confirm_payment: confirmPayment, request_key: requestKey },
      { headers: this.getAuthHeaders() },
    );
  }
}
