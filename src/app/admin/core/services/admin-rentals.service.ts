import { AdminListingDirectoryService, ListingReview, listingVerificationStatus } from './admin-listing-directory.service';
import { inject, Injectable } from '@angular/core';
import { map, Observable, of, throwError } from 'rxjs';

import {
  AdminRentalFleetSummaryResponse,
  AdminVehicleDetailResponse,
  AdminVehicleDocumentItem,
  AdminVehicleListItem,
  AdminVehicleListResponse,
  AdminVehicleReviewRequest,
  AdminVehicleReviewResponse,
  AdminVehicleVerifyStatusRequest,
  AdminVehicleVerifyStatusResponse,
  RentalQueryParams,
} from '../models/admin-rentals.models';
import { AdminPreviewStateService } from '../preview/admin-preview-state.service';
import { AdminAuthService } from './admin-auth.service';
import {
  canReviewRentals,
  canVerifyRentalDocuments,
  canViewRentals,
} from '../utils/admin-permissions.utils';

/**
 * Service for managing Bike and Bicycle Rental fleet, listings, and document verifications.
 * Strictly integrates with backend app/routers/admin_rentals.py.
 * Strictly separates motor vehicle documents from non-motorized bicycle requirements.
 */
interface ListingEvidence {
  id: string;
  kind: string;
  unit_id?: number;
  review_status?: 'pending' | 'verified' | 'rejected';
  reviewed_at?: string;
}

function rentalDocument(vehicleId: number, file: ListingEvidence): AdminVehicleDocumentItem {
  return {
    id: file.id,
    vehicle_id: vehicleId,
    unit_id: file.unit_id,
    document_type: file.kind === 'insurance' ? 'insurance_certificate'
      : file.kind === 'revenue_license' ? 'revenue_license' : 'other',
    document_url: '',
    is_verified: file.review_status === 'verified',
    review_status: file.review_status,
    verified_at: file.review_status === 'verified' ? file.reviewed_at : undefined,
  };
}

function rental(r: ListingReview) {
  const l = r.listing;
  const files: ListingEvidence[] = r.details['files'] ?? [];
  return { ...l, license_plate: r.details['rental']?.license_plate,
    active_unit_ids: (l.units ?? []).filter((unit) => unit.is_active).map((unit) => unit.id),
    vehicle_name: l.title, vehicle_type: l.category as AdminVehicleListItem['vehicle_type'],
    provider_business_name: r.provider.business_name, provider_phone: r.provider.phone,
    provider_approval_status: r.provider.verification_status, price_per_day: Number(l.price),
    status: (r.is_published ? 'published' : 'unpublished') as AdminVehicleListItem['status'],
    approval_status: l.approval_status as AdminVehicleListItem['approval_status'],
    verification_status: listingVerificationStatus(r),
    compliance_status: r.compliance_status ?? (l.category === 'bicycle' ? 'exempt' : 'unverified'),
    city: l.locality, reviewed_at: r.decided_at ?? undefined,
    rejection_reason: r.decision_reason ?? undefined, images_count: l.media?.length ?? 0,
    documents_count: files.length,
    verified_documents_count: files.filter((file) => file.review_status === 'verified').length };
}

@Injectable({
  providedIn: 'root',
})
export class AdminRentalsService {
  private readonly directory = inject(AdminListingDirectoryService);
  private readonly adminAuthService = inject(AdminAuthService);
  private readonly previewState = inject(AdminPreviewStateService, { optional: true });


  get isPreviewMode(): boolean {
    return this.adminAuthService.isDemoSession();
  }

  /**
   * Retrieves rental vehicles with filtering, search, and pagination.
   */
  getRentals(params?: RentalQueryParams): Observable<AdminVehicleListResponse> {
    const user = this.adminAuthService.currentUser();
    if (!canViewRentals(user)) {
      return throwError(
        () => new Error('HTTP 403 Forbidden: You do not have permission to view rental fleet.')
      );
    }

    if (this.isPreviewMode) {
      if (!this.previewState) {
        return throwError(() => new Error('Preview state service is unavailable in preview mode.'));
      }
      try {
        const result = this.previewState.getRentals(params);
        return of(result);
      } catch (err) {
        return throwError(() => err);
      }
    }

    // Live mode: queries GET /api/v1/admin/rentals/vehicles
    return this.directory.list('rental', rental, {
      ...params, status: params?.approval_status,
    });
  }

  /**
   * Retrieves single rental vehicle details.
   */
  getRental(id: number): Observable<AdminVehicleDetailResponse> {
    const user = this.adminAuthService.currentUser();
    if (!canViewRentals(user)) {
      return throwError(
        () => new Error('HTTP 403 Forbidden: You do not have permission to view vehicle details.')
      );
    }

    if (this.isPreviewMode) {
      if (!this.previewState) {
        return throwError(() => new Error('Preview state service is unavailable in preview mode.'));
      }
      const item = this.previewState.getRental(id);
      if (!item) {
        return throwError(() => new Error(`Vehicle #${id} not found.`));
      }
      return of(item);
    }

    return this.directory.detail(id, rental);
  }

  /**
   * Reviews a rental vehicle listing: approve, reject, or suspend.
   */
  reviewRental(id: number, payload: AdminVehicleReviewRequest): Observable<AdminVehicleReviewResponse> {
    const user = this.adminAuthService.currentUser();
    if (!canReviewRentals(user)) {
      return throwError(
        () => new Error('HTTP 403 Forbidden: You do not have permission to review rental listings.')
      );
    }

    if (payload.decision === 'rejected' && (!payload.reason || payload.reason.trim().length < 5)) {
      return throwError(
        () => new Error('Rejection reason must be at least 5 characters long.')
      );
    }

    if (this.isPreviewMode) {
      if (!this.previewState) {
        return throwError(() => new Error('Preview state service is unavailable in preview mode.'));
      }
      try {
        const result = this.previewState.reviewRental(id, payload, user);
        return of(result);
      } catch (err) {
        return throwError(() => err);
      }
    }

    return this.directory.decide(id, payload.decision, payload.reason ?? payload.notes).pipe(
      map(() => ({ success: true, vehicle_id: id, approval_status: payload.decision,
        message: 'Listing decision saved.' }))
    );
  }

  /**
   * Retrieves all documents associated with a vehicle.
   */
  inspectRentalDocument(vehicleId: number, fileId: string) {
    return this.directory.evidenceFile(vehicleId, fileId);
  }

  getRentalDocuments(vehicleId: number): Observable<AdminVehicleDocumentItem[]> {
    const user = this.adminAuthService.currentUser();
    if (!canViewRentals(user)) {
      return throwError(
        () => new Error('HTTP 403 Forbidden: You do not have permission to view vehicle documents.')
      );
    }

    if (this.isPreviewMode) {
      if (!this.previewState) {
        return throwError(() => new Error('Preview state service is unavailable in preview mode.'));
      }
      const docs = this.previewState.getRentalDocuments(vehicleId);
      return of(docs);
    }

    return this.directory.detail(vehicleId, (review) => {
      const files: ListingEvidence[] = review.details['files'] ?? [];
      return files.map((file) => ({ ...rentalDocument(vehicleId, file),
        unit_label: review.listing.units?.find((unit) => unit.id === file.unit_id)?.label }));
    });
  }

  /**
   * Verifies an individual vehicle document.
   */
  verifyRentalDocument(
    vehicleId: number,
    documentId: number | string,
    isVerified: boolean,
    notes?: string
  ): Observable<AdminVehicleDocumentItem> {
    const user = this.adminAuthService.currentUser();
    if (!canVerifyRentalDocuments(user)) {
      return throwError(
        () => new Error('HTTP 403 Forbidden: You do not have permission to verify rental documents.')
      );
    }

    if (this.isPreviewMode) {
      if (!this.previewState) {
        return throwError(() => new Error('Preview state service is unavailable in preview mode.'));
      }
      try {
        const result = this.previewState.verifyRentalDocument(vehicleId, Number(documentId), isVerified, notes, user);
        return of(result);
      } catch (err) {
        return throwError(() => err);
      }
    }

    return this.directory.reviewEvidence<ListingEvidence>(vehicleId, String(documentId),
      isVerified ? 'verified' : 'rejected').pipe(map((file) => rentalDocument(vehicleId, file)));
  }

  /**
   * Updates the overall vehicle verification status.
   */
  verifyRentalStatus(
    vehicleId: number,
    payload: AdminVehicleVerifyStatusRequest
  ): Observable<AdminVehicleVerifyStatusResponse> {
    const user = this.adminAuthService.currentUser();
    if (!canVerifyRentalDocuments(user)) {
      return throwError(
        () => new Error('HTTP 403 Forbidden: You do not have permission to update vehicle verification status.')
      );
    }

    if (this.isPreviewMode) {
      if (!this.previewState) {
        return throwError(() => new Error('Preview state service is unavailable in preview mode.'));
      }
      try {
        const result = this.previewState.verifyRentalStatus(vehicleId, payload, user);
        return of(result);
      } catch (err) {
        return throwError(() => err);
      }
    }

    return throwError(() => new Error('Separate vehicle document verification is unavailable in the MVP.'));
  }

  /**
   * Retrieves summary analytics for fleet KPI cards.
   */
  getFleetSummary(): Observable<AdminRentalFleetSummaryResponse> {
    const user = this.adminAuthService.currentUser();
    if (!canViewRentals(user)) {
      return throwError(
        () => new Error('HTTP 403 Forbidden: You do not have permission to view fleet metrics.')
      );
    }

    if (this.isPreviewMode) {
      if (!this.previewState) {
        return throwError(() => new Error('Preview state service is unavailable in preview mode.'));
      }
      return of(this.previewState.getRentalFleetSummary());
    }

    return this.directory.list('rental', rental, { page_size: 1 }).pipe(map(({counts, providers, compliance_counts}) => ({
      total_vehicles: Object.values(counts).reduce((a,b) => a+b, 0), total_providers: providers,
      pending_approval: counts['pending'] ?? 0, approved_vehicles: counts['approved'] ?? 0,
      verified_vehicles: compliance_counts?.verified ?? 0,
      exempt_vehicles: compliance_counts?.exempt ?? 0,
      unverified_vehicles: compliance_counts?.unverified ?? 0,
      rejected_vehicles: counts['rejected'] ?? 0,
    })));
  }
}
