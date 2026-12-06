import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Observable, forkJoin, of } from 'rxjs';
import { catchError, finalize, map, switchMap, timeout } from 'rxjs/operators';

import {
  HomestayDraftState,
  ListingDraftUpdate,
  ListingMediaResponse,
  PropertyType,
  RoomUpdate,
} from '../../../core/models/provider.models';
import { ProviderAccountService } from '../../../core/services/provider-account.service';
import { ProviderService } from '../../../core/services/provider.service';
import { ProviderPreviewService } from '../../provider-preview.service';
import { LocationPickerComponent } from '../../../shared/components/location-picker/location-picker.component';
import {
  ServiceVerificationComponent,
  VerificationDataState,
} from '../../../shared/components/service-verification/service-verification.component';

@Component({
  selector: 'app-homestay-wizard',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    LocationPickerComponent,
    ServiceVerificationComponent,
  ],
  templateUrl: './homestay-wizard.html',
  styleUrl: './homestay-wizard.scss',
})
export class HomestayWizard implements OnInit, OnDestroy {
  private readonly providerService = inject(ProviderService);
  private readonly accountService = inject(ProviderAccountService);
  private readonly previewService = inject(ProviderPreviewService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly sanitizer = inject(DomSanitizer);

  readonly steps = [
    { num: 1, label: 'Service Details' },
    { num: 2, label: 'Photos & Pricing' },
    { num: 3, label: 'Verify & Submit' },
  ];

  readonly isPreview = this.previewService.isPreview;
  readonly previewQueryParams = this.previewService.queryParams;
  readonly currentStep = signal<number>(1);
  readonly listingId = signal<number | null>(null);
  readonly verificationStatus = signal<string>('draft');
  readonly decisionReason = signal<string | null>(null);
  readonly isSubmitting = signal<boolean>(false);
  readonly submitSuccess = signal<boolean>(false);
  readonly submittedListingId = signal<number | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly saveStatus = signal<'idle' | 'saving' | 'saved' | 'error'>('idle');
  readonly showAdditionalStep1 = signal<boolean>(false);
  readonly showAdditionalStep2 = signal<boolean>(false);

  // Step 1: Service Details & Location
  title = '';
  property_type: PropertyType = 'villa';
  description = '';
  contactPhone = '';
  contactEmail = '';
  houseRules = 'No smoking inside bedrooms. Quiet hours after 10 PM. Check-in with valid ID.';
  checkInTime = '14:00';
  checkOutTime = '11:00';

  province = 'Uva';
  district = 'Badulla';
  locality = '';
  streetAddress = '';
  latitude = 6.8667;
  longitude = 81.0466;

  readonly provinces = [
    'Western',
    'Central',
    'Southern',
    'Northern',
    'Eastern',
    'North Western',
    'North Central',
    'Uva',
    'Sabaragamuwa',
  ];

  readonly districtsMap: Record<string, string[]> = {
    Western: ['Colombo', 'Gampaha', 'Kalutara'],
    Central: ['Kandy', 'Matale', 'Nuwara Eliya'],
    Southern: ['Galle', 'Matara', 'Hambantota'],
    Northern: ['Jaffna', 'Kilinochchi', 'Mannar', 'Mullaitivu', 'Vavuniya'],
    Eastern: ['Trincomalee', 'Batticaloa', 'Ampara'],
    'North Western': ['Kurunegala', 'Puttalam'],
    'North Central': ['Anuradhapura', 'Polonnaruwa'],
    Uva: ['Badulla', 'Monaragala'],
    Sabaragamuwa: ['Ratnapura', 'Kegalle'],
  };

  get districts(): string[] {
    return this.districtsMap[this.province] || [];
  }

  // Step 2: Photos & Pricing
  photos = signal<ListingMediaResponse[]>([]);
  private readonly blobUrls = new Map<number, string>();
  readonly photoPreviews = signal<Record<number, SafeUrl | string>>({});
  coverPhotoId = signal<number | null>(null);
  isUploadingPhoto = signal<boolean>(false);
  photoUploadError = signal<string | null>(null);

  availableAmenities: string[] = [
    'Wi-Fi',
    'Air Conditioning',
    'Hot Water',
    'Breakfast Included',
    'Mountain View',
    'Beach Access',
    'Kitchen / Cooking Facilities',
    'Free Parking',
  ];
  selectedAmenities: string[] = ['Wi-Fi', 'Hot Water'];

  rooms = signal<(RoomUpdate & { id?: number })[]>([]);
  isSavingRoom = signal<boolean>(false);
  roomError = signal<string | null>(null);
  newRoomLabel = '';
  newRoomType = 'Queen Bed';
  newRoomCapacity = 2;
  newRoomPrice = '6500.00';
  newRoomDescription = '';

  // Step 3: Verify & Submit
  verificationData: VerificationDataState = {
    evidence: { links: [], notes: '' },
    files: [],
  };
  declarationAgreed = false;
  hasDraft = signal<boolean>(false);

  private autosaveTimer: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    if (this.isPreview()) {
      const sample = this.previewService.sampleListings.find(
        (item) => item.listing.category === 'homestay'
      );
      if (sample) {
        this.listingId.set(sample.listing.id);
        this.title = sample.listing.title;
        this.description = sample.listing.description;
        this.province = String(sample.details?.['province'] || 'Uva');
        this.district = sample.listing.district || 'Badulla';
        this.locality = sample.listing.locality || 'Ella';
        this.streetAddress = String(sample.details?.['address'] || '');
        if (sample.listing.media?.length) {
          this.photos.set(sample.listing.media);
          this.coverPhotoId.set(sample.listing.media[0].id);
        }
        if (sample.rooms?.length) {
          this.rooms.set(
            sample.rooms.map((r) => ({
              label: r.label,
              capacity: r.capacity,
              nightly_price: r.nightly_price || '9500.00',
              room_type: r.room_type,
              description: r.description,
              photo_ids: r.photo_ids,
            }))
          );
        }
        if (sample.homestay_metadata?.amenities) {
          this.selectedAmenities = [...sample.homestay_metadata.amenities];
        }
      }
      return;
    }

    this.prefillContactFromProfile();

    const queryListingId = Number(this.route.snapshot.queryParamMap.get('listingId'));
    if (Number.isFinite(queryListingId) && queryListingId > 0) {
      this.loadExistingServerDraft(queryListingId);
      return;
    }

    const draft = this.providerService.getDraft();
    if (draft && draft.basicInfo?.title && draft.listingId) {
      this.hasDraft.set(true);
    }
  }

  ngOnDestroy(): void {
    if (this.autosaveTimer) {
      clearTimeout(this.autosaveTimer);
    }
    for (const url of this.blobUrls.values()) {
      URL.revokeObjectURL(url);
    }
    this.blobUrls.clear();
  }

  private prefillContactFromProfile(): void {
    const profile = this.accountService.profile?.();
    if (profile) {
      if (!this.contactPhone && (profile.business_phone || profile.personal_phone)) {
        this.contactPhone = profile.business_phone || profile.personal_phone || '';
      }
      if (!this.contactEmail && profile.email) {
        this.contactEmail = profile.email;
      }
      return;
    }
    this.accountService
      .getProfile?.()
      ?.pipe(catchError(() => of(null)))
      .subscribe((p) => {
        if (!p) return;
        if (!this.contactPhone && (p.business_phone || p.personal_phone)) {
          this.contactPhone = p.business_phone || p.personal_phone || '';
        }
        if (!this.contactEmail && p.email) {
          this.contactEmail = p.email;
        }
      });
  }

  onProvinceChange(): void {
    const list = this.districts;
    if (list.length > 0 && !list.includes(this.district)) {
      this.district = list[0];
    }
    this.scheduleAutosave();
  }

  private loadExistingServerDraft(id: number): void {
    this.providerService.getProviderListing(id).subscribe({
      next: (review) => {
        if (!review?.listing) {
          this.errorMessage.set('Could not find the selected homestay draft.');
          return;
        }
        const l = review.listing;
        const details = review.details || {};
        this.listingId.set(l.id);
        this.verificationStatus.set(review.verification_status || 'draft');
        this.decisionReason.set(review.decision_reason || null);
        this.title = l.title || '';
        this.description = l.description || '';
        this.province = String(details['province'] || this.province);
        this.district = l.district || this.district;
        this.locality = l.locality || '';
        this.streetAddress = String(details['address'] || '');
        if (l.latitude != null) this.latitude = Number(l.latitude);
        if (l.longitude != null) this.longitude = Number(l.longitude);
        const contactVal = String(details['contact'] || '');
        if (contactVal.includes('@')) {
          this.contactEmail = this.contactEmail || contactVal;
        } else if (contactVal) {
          this.contactPhone = contactVal;
        }
        this.houseRules = String(details['house_rules'] || this.houseRules);
        if (details['check_in_time']) {
          this.checkInTime = String(details['check_in_time']).slice(0, 5);
        }
        if (details['check_out_time']) {
          this.checkOutTime = String(details['check_out_time']).slice(0, 5);
        }
        if (review.homestay_metadata?.property_type) {
          this.property_type = review.homestay_metadata.property_type;
        }
        if (review.homestay_metadata?.amenities?.length) {
          this.selectedAmenities = [...review.homestay_metadata.amenities];
        }
        if (l.media?.length) {
          this.photos.set([...l.media]);
          const cover = l.media.find((m) => m.sort_order === 0) || l.media[0];
          this.coverPhotoId.set(cover?.id ?? null);
          for (const m of l.media) {
            if (!m.image_url) {
              this.fetchPhotoPreview(l.id, m.id);
            }
          }
        }
        if (review.rooms?.length) {
          this.rooms.set(
            review.rooms
              .filter((r) => r.is_active !== false)
              .map((r) => ({
                id: r.id,
                label: r.label,
                capacity: r.capacity,
                nightly_price: r.nightly_price || '6500.00',
                room_type: r.room_type,
                description: r.description,
                photo_ids: r.photo_ids,
              }))
          );
        }
        this.verificationData = {
          evidence: {
            links: Array.isArray(details['links']) ? details['links'] : [],
            notes: typeof details['notes'] === 'string' ? details['notes'] : '',
          },
          files: Array.isArray(details['files']) ? details['files'] : [],
        };
        this.hasDraft.set(false);
        this.saveStatus.set('saved');
      },
      error: (err) => {
        this.errorMessage.set(
          this.extractErrorMessage(err, 'Could not load saved homestay draft from server.')
        );
      },
    });
  }

  readonly isCreatingDraft = signal(false);

  saveExplicitly(onSaved?: () => void): void {
    if (this.isPreview() || this.isCreatingDraft() || !this.validateStep(1)) return;
    if (this.listingId()) {
      this.saveCurrentDraft(onSaved);
      return;
    }
    this.isCreatingDraft.set(true);
    this.providerService.createDraftListing('homestay').subscribe({
      next: (review) => {
        this.listingId.set(review.listing.id);
        void this.router.navigate([], {
          relativeTo: this.route,
          queryParams: { listingId: review.listing.id },
          queryParamsHandling: 'merge',
          replaceUrl: true,
        });
        this.saveCurrentDraft(onSaved);
        this.isCreatingDraft.set(false);
      },
      error: (err) => {
        this.isCreatingDraft.set(false);
        this.errorMessage.set(this.extractErrorMessage(err, 'Could not create the draft.'));
      },
    });
  }

  loadDraft(): void {
    const draft = this.providerService.getDraft();
    if (!draft) return;

    if (draft.listingId) {
      this.listingId.set(draft.listingId);
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { listingId: draft.listingId },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    }
    this.currentStep.set(Math.min(3, Math.max(1, draft.step || 1)));
    this.title = draft.basicInfo.title;
    this.property_type = draft.basicInfo.property_type;
    this.description = draft.basicInfo.description;
    if (draft.basicInfo.contact) {
      this.contactPhone = draft.basicInfo.contact;
    }
    this.houseRules = draft.basicInfo.house_rules || this.houseRules;
    this.checkInTime = draft.basicInfo.check_in_time || this.checkInTime;
    this.checkOutTime = draft.basicInfo.check_out_time || this.checkOutTime;

    this.province = draft.location.province || this.province;
    this.district = draft.location.district || this.district;
    this.locality = draft.location.locality || this.locality;
    this.streetAddress = draft.location.address || '';
    this.latitude = draft.location.latitude ?? this.latitude;
    this.longitude = draft.location.longitude ?? this.longitude;

    if (draft.photos?.length) {
      this.photos.set([...draft.photos]);
      this.coverPhotoId.set(draft.photos[0].id);
      const id = this.listingId();
      if (id) {
        for (const p of draft.photos) {
          if (!p.image_url) this.fetchPhotoPreview(id, p.id);
        }
      }
    }
    if (draft.amenities?.length) {
      this.selectedAmenities = [...draft.amenities];
    }
    if (draft.rooms?.length) {
      this.rooms.set([...draft.rooms]);
    }
    if (draft.evidence) {
      this.verificationData = {
        evidence: draft.evidence,
        files: draft.evidence.files || [],
      };
    }
    this.hasDraft.set(false);
  }

  discardDraft(): void {
    this.providerService.clearDraft();
    this.hasDraft.set(false);

  }

  scheduleAutosave(): void {
    if (this.isPreview()) return;
    if (this.autosaveTimer) {
      clearTimeout(this.autosaveTimer);
    }
    this.autosaveTimer = setTimeout(() => {
      this.saveCurrentDraft();
    }, 600);
  }

  saveCurrentDraft(onDone?: () => void): void {
    const draftState: HomestayDraftState = {
      listingId: this.listingId(),
      step: this.currentStep(),
      basicInfo: {
        title: this.title,
        property_type: this.property_type,
        description: this.description,
        contact: this.contactPhone || this.contactEmail,
        house_rules: this.houseRules,
        check_in_time: this.checkInTime,
        check_out_time: this.checkOutTime,
      },
      location: {
        province: this.province,
        district: this.district,
        locality: this.locality,
        address: this.streetAddress,
        latitude: this.latitude,
        longitude: this.longitude,
      },
      photos: this.photos(),
      amenities: this.selectedAmenities,
      rooms: this.rooms(),
      evidence: {
        links: this.verificationData.evidence.links,
        notes: this.verificationData.evidence.notes,
        files: this.verificationData.files,
      },
      lastSavedAt: new Date().toISOString(),
    };

    this.providerService.saveDraft(draftState);

    const id = this.listingId();
    if (!id || this.isPreview()) {
      onDone?.();
      return;
    }

    this.saveStatus.set('saving');
    const updatePayload: ListingDraftUpdate = {
      title: this.title.trim() || undefined,
      description: this.description.trim() || undefined,
      province: this.province,
      district: this.district,
      locality: this.locality.trim() || undefined,
      address: this.streetAddress.trim() || undefined,
      latitude: this.latitude,
      longitude: this.longitude,
      price: this.rooms().length > 0 ? Number(this.rooms()[0].nightly_price) : 6500,
      house_rules: this.houseRules.trim() || undefined,
      check_in_time: this.checkInTime.length === 5 ? `${this.checkInTime}:00` : this.checkInTime,
      check_out_time: this.checkOutTime.length === 5 ? `${this.checkOutTime}:00` : this.checkOutTime,
      contact: (this.contactPhone || this.contactEmail).trim() || undefined,
      metadata: {
        property_type: this.property_type,
        amenities: this.selectedAmenities,
      },
    };

    this.providerService.updateListingDraft(id, updatePayload).subscribe({
      next: () => {
        this.saveStatus.set('saved');
        onDone?.();
      },
      error: () => {
        this.saveStatus.set('error');
      },
    });
  }

  saveAndExit(): void {
    this.saveExplicitly(() => {
      void this.router.navigate(['/provider/listings'], {
        queryParams: this.previewQueryParams(),
      });
    });
  }

  validateStep(step: number): boolean {
    this.errorMessage.set(null);
    if (step === 1) {
      if (this.title.trim().length < 3) {
        this.errorMessage.set('Property name must be at least 3 characters.');
        return false;
      }
      if (this.description.trim().length < 10) {
        this.errorMessage.set('Please add a short description (at least 10 characters).');
        return false;
      }
      if (!(this.contactPhone.trim() || this.contactEmail.trim())) {
        this.errorMessage.set('Please provide a contact phone number or email address.');
        return false;
      }
      if (!this.district.trim() || !this.locality.trim() || !this.streetAddress.trim()) {
        this.errorMessage.set('District, town/village, and property address are required.');
        return false;
      }
      return true;
    }
    if (step === 2) {
      if (this.photos().length === 0) {
        this.errorMessage.set('Please upload at least 1 property photo.');
        return false;
      }
      if (this.rooms().length === 0) {
        this.errorMessage.set('Please add at least 1 room with nightly pricing.');
        return false;
      }
      if (
        this.rooms().some(
          (r) => !Number.isFinite(Number(r.nightly_price)) || Number(r.nightly_price) <= 0
        )
      ) {
        this.errorMessage.set('Every room must have a valid price in LKR.');
        return false;
      }
      return true;
    }
    return true;
  }

  goToStep(step: number): void {
    if (step < 1 || step > 3) return;
    if (step > this.currentStep() && !this.validateStep(this.currentStep())) {
      return;
    }
    const advance = () => {
      this.currentStep.set(step);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    if (step > this.currentStep() && !this.isPreview() && !this.listingId()) {
      this.saveExplicitly(advance);
      return;
    }
    this.saveCurrentDraft();
    advance();
  }

  nextStep(): void {
    if (this.currentStep() < 3) {
      this.goToStep(this.currentStep() + 1);
    }
  }

  prevStep(): void {
    if (this.currentStep() > 1) {
      this.goToStep(this.currentStep() - 1);
    }
  }

  onCoordinatesChange(coords: { lat: number; lng: number }): void {
    this.latitude = coords.lat;
    this.longitude = coords.lng;
    this.saveCurrentDraft();
  }

  toggleAmenity(amenity: string): void {
    if (this.selectedAmenities.includes(amenity)) {
      this.selectedAmenities = this.selectedAmenities.filter((a) => a !== amenity);
    } else {
      this.selectedAmenities.push(amenity);
    }
    this.saveCurrentDraft();
  }

  photoSrc(photo: ListingMediaResponse): SafeUrl | string {
    return (
      this.photoPreviews()[photo.id] ||
      photo.image_url ||
      photo.storage_key
    );
  }

  private fetchPhotoPreview(listingId: number, photoId: number): void {
    this.providerService.getPhotoBlob?.(listingId, photoId)?.subscribe({
      next: (blob) => {
        const prev = this.blobUrls.get(photoId);
        if (prev) URL.revokeObjectURL(prev);
        const objUrl = URL.createObjectURL(blob);
        this.blobUrls.set(photoId, objUrl);
        const safe = this.sanitizer.bypassSecurityTrustUrl(objUrl);
        this.photoPreviews.update((curr) => ({ ...curr, [photoId]: safe }));
      },
      error: () => {},
    });
  }

  onPhotoFileSelected(event: Event): void {
    if (this.isPreview()) {
      this.photoUploadError.set('Photo uploads are disabled in Preview Mode.');
      return;
    }
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;

    const file = input.files[0];
    this.photoUploadError.set(null);

    if (file.size > 5 * 1024 * 1024) {
      this.photoUploadError.set('Photo exceeds 5 MB limit.');
      input.value = '';
      return;
    }

    const id = this.listingId();
    if (!id) {
      this.photoUploadError.set('Please wait for the draft to initialize before uploading.');
      input.value = '';
      return;
    }

    this.isUploadingPhoto.set(true);
    this.providerService
      .uploadPhoto(id, file, `${this.title || 'Property'} photo`)
      .pipe(finalize(() => this.isUploadingPhoto.set(false)))
      .subscribe({
        next: (uploaded) => {
          this.photos.update((list) => [...list, uploaded]);
          if (!this.coverPhotoId()) {
            this.coverPhotoId.set(uploaded.id);
          }
          if (!uploaded.image_url) {
            this.fetchPhotoPreview(id, uploaded.id);
          }
          input.value = '';
          this.saveCurrentDraft();
        },
        error: (err) => {
          this.photoUploadError.set(this.extractErrorMessage(err, 'Photo upload failed.'));
          input.value = '';
        },
      });
  }

  setAsCover(photoId: number): void {
    if (this.isPreview()) return;
    this.coverPhotoId.set(photoId);
    const id = this.listingId();
    if (id) {
      this.providerService.setCoverPhoto(id, photoId).subscribe();
    }
    this.saveCurrentDraft();
  }

  removePhoto(photoId: number): void {
    if (this.isPreview()) return;
    const id = this.listingId();
    if (id) {
      this.providerService.deletePhoto(id, photoId).subscribe();
    }
    this.photos.update((list) => list.filter((p) => p.id !== photoId));
    if (this.coverPhotoId() === photoId && this.photos().length > 0) {
      this.coverPhotoId.set(this.photos()[0].id);
    }
    this.saveCurrentDraft();
  }

  addRoom(): void {
    if (this.isPreview() || this.isSavingRoom()) return;
    this.roomError.set(null);

    const label = this.newRoomLabel.trim();
    const capacity = Number(this.newRoomCapacity);
    const priceNum = Number(this.newRoomPrice);
    if (!label) {
      this.roomError.set('Please enter a room name or type.');
      return;
    }
    if (!Number.isFinite(capacity) || capacity < 1 || capacity > 20) {
      this.roomError.set('Guest capacity must be between 1 and 20.');
      return;
    }
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      this.roomError.set('Price per night must be greater than LKR 0.');
      return;
    }

    const newRoom: RoomUpdate & { id?: number } = {
      label,
      room_type: this.newRoomType,
      capacity,
      nightly_price: priceNum.toFixed(2),
      description:
        this.newRoomDescription.trim() || `${this.newRoomType} with standard amenities`,
      photo_ids: this.coverPhotoId() ? [this.coverPhotoId()!] : [],
    };

    const id = this.listingId();
    if (id) {
      this.isSavingRoom.set(true);
      this.providerService
        .addRoom(id, newRoom)
        .pipe(
          timeout(15000),
          finalize(() => this.isSavingRoom.set(false))
        )
        .subscribe({
          next: (created) => {
            this.rooms.update((list) => [...list, { ...newRoom, id: created?.id }]);
            this.newRoomLabel = '';
            this.newRoomDescription = '';
            this.saveCurrentDraft();
          },
          error: (err) => {
            this.roomError.set(
              this.extractErrorMessage(err, 'Failed to save room unit to backend.')
            );
          },
        });
    } else {
      this.rooms.update((list) => [...list, newRoom]);
      this.newRoomLabel = '';
      this.newRoomDescription = '';
      this.saveCurrentDraft();
    }
  }

  removeRoom(index: number): void {
    if (this.isPreview()) return;
    const target = this.rooms()[index];
    const id = this.listingId();
    if (id && target?.id && this.providerService.updateRentalUnit) {
      this.roomError.set(null);
      this.providerService
        .updateRentalUnit(id, target.id, { label: target.label || 'Room', is_active: false })
        .subscribe({
          next: () => {
            this.rooms.update((list) => list.filter((_, i) => i !== index));
            this.saveCurrentDraft();
          },
          error: (err) => {
            this.roomError.set(
              this.extractErrorMessage(err, 'Could not remove room because it has active bookings.')
            );
          },
        });
      return;
    }
    this.rooms.update((list) => list.filter((_, i) => i !== index));
    this.saveCurrentDraft();
  }

  onVerificationChange(data: VerificationDataState): void {
    this.verificationData = data;
    if (this.isPreview()) return;
    const id = this.listingId();
    if (id) {
      this.providerService.saveEvidence(id, data.evidence).subscribe({
        next: () => this.saveStatus.set('saved'),
        error: () => this.saveStatus.set('error'),
      });
    }
    this.saveCurrentDraft();
  }

  private extractErrorMessage(err: any, fallback: string): string {
    if (err?.name === 'TimeoutError') {
      return 'Request timed out while contacting CeylonGo Backend. Please try again.';
    }
    if (err?.status === 401) {
      return 'Your session has expired. Please sign in again.';
    }
    if (err?.status === 403) {
      return 'You do not have permission to perform this action.';
    }
    const detail = err?.error?.detail;
    if (typeof detail === 'string' && detail.trim()) {
      return detail.trim();
    }
    if (Array.isArray(detail) && detail.length > 0) {
      const first = detail[0];
      if (typeof first?.msg === 'string' && first.msg.trim()) {
        return first.msg.trim();
      }
    }
    if (typeof err?.message === 'string' && !err.message.startsWith('Http failure response')) {
      return err.message;
    }
    return fallback;
  }

  submitListing(): void {
    if (this.isSubmitting()) return;
    if (this.isPreview()) {
      this.errorMessage.set('Listing submission is disabled in Preview Mode.');
      return;
    }
    if (!this.declarationAgreed) {
      this.errorMessage.set('Please agree to the host verification declaration before submitting.');
      return;
    }
    if (!this.validateStep(1)) {
      this.currentStep.set(1);
      return;
    }
    if (!this.validateStep(2)) {
      this.currentStep.set(2);
      return;
    }

    if (this.autosaveTimer) {
      clearTimeout(this.autosaveTimer);
      this.autosaveTimer = null;
    }

    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    const ensureId$: Observable<number> = this.listingId()
      ? of(this.listingId()!)
      : this.providerService.createDraftListing('homestay').pipe(
          map((review) => {
            const createdId = review?.listing?.id;
            if (!createdId) {
              throw new Error('Could not initialize homestay draft on backend.');
            }
            this.listingId.set(createdId);
            return createdId;
          })
        );

    const updatePayload: ListingDraftUpdate = {
      title: this.title.trim(),
      description: this.description.trim(),
      province: this.province,
      district: this.district,
      locality: this.locality.trim(),
      address: this.streetAddress.trim(),
      latitude: this.latitude,
      longitude: this.longitude,
      price: Number(this.rooms()[0].nightly_price),
      house_rules: this.houseRules.trim(),
      check_in_time: this.checkInTime.length === 5 ? `${this.checkInTime}:00` : this.checkInTime,
      check_out_time: this.checkOutTime.length === 5 ? `${this.checkOutTime}:00` : this.checkOutTime,
      contact: (this.contactPhone || this.contactEmail).trim(),
      metadata: {
        property_type: this.property_type,
        amenities: this.selectedAmenities,
      },
    };

    ensureId$
      .pipe(
        switchMap((id) =>
          this.providerService.updateListingDraft(id, updatePayload).pipe(
            switchMap(() => {
              const pendingRooms = this.rooms().filter((r) => !r.id);
              if (pendingRooms.length === 0) {
                return of(id);
              }
              return forkJoin(
                pendingRooms.map((r) => this.providerService.addRoom(id, r))
              ).pipe(map(() => id));
            }),
            switchMap((resolvedId) => this.providerService.submitListing(resolvedId))
          )
        ),
        timeout(35000),
        finalize(() => this.isSubmitting.set(false))
      )
      .subscribe({
        next: (review) => {
          const finalId = review?.listing?.id || this.listingId();
          this.submittedListingId.set(finalId);
          this.verificationStatus.set(review?.verification_status || 'pending');
          this.providerService.clearDraft();
          this.submitSuccess.set(true);
        },
        error: (err) => {
          const currentId = this.listingId();
          if (err?.name === 'TimeoutError' && currentId) {
            this.providerService.getProviderListing(currentId).pipe(catchError(() => of(null))).subscribe((latest) => {
              if (latest?.verification_status === 'pending') {
                this.submittedListingId.set(currentId);
                this.verificationStatus.set('pending');
                this.providerService.clearDraft();
                this.submitSuccess.set(true);
                return;
              }
              this.errorMessage.set(
                'Request timed out while contacting CeylonGo Backend. Your draft is saved; please try submitting again.'
              );
            });
            return;
          }
          this.errorMessage.set(
            this.extractErrorMessage(
              err,
              'Submission failed. Please verify all required property details, photos, and rooms.'
            )
          );
        },
      });
  }
}
