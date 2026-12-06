import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HomestayWizard } from './homestay-wizard';
import { ProviderService } from '../../../core/services/provider.service';

describe('HomestayWizard Component (3-Step)', () => {
  let component: HomestayWizard;
  let fixture: ComponentFixture<HomestayWizard>;
  let providerServiceMock: {
    getDraft: ReturnType<typeof vi.fn>;
    saveDraft: ReturnType<typeof vi.fn>;
    clearDraft: ReturnType<typeof vi.fn>;
    createDraftListing: ReturnType<typeof vi.fn>;
    updateListingDraft: ReturnType<typeof vi.fn>;
    submitListing: ReturnType<typeof vi.fn>;
    uploadPhoto: ReturnType<typeof vi.fn>;
    setCoverPhoto: ReturnType<typeof vi.fn>;
    deletePhoto: ReturnType<typeof vi.fn>;
    addRoom: ReturnType<typeof vi.fn>;
    updateRentalUnit: ReturnType<typeof vi.fn>;
    saveEvidence: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    providerServiceMock = {
      getDraft: vi.fn().mockReturnValue(null),
      saveDraft: vi.fn(),
      clearDraft: vi.fn(),
      createDraftListing: vi.fn().mockReturnValue(
        of({
          listing: { id: 202, category: 'homestay' },
          verification_status: 'draft',
        })
      ),
      updateListingDraft: vi.fn().mockReturnValue(of({ success: true })),
      submitListing: vi.fn().mockReturnValue(
        of({
          listing: { id: 202 },
          verification_status: 'pending',
        })
      ),
      uploadPhoto: vi.fn().mockReturnValue(
        of({
          id: 5,
          storage_key: 'photo.jpg',
          sort_order: 0,
        })
      ),
      setCoverPhoto: vi.fn().mockReturnValue(of({})),
      deletePhoto: vi.fn().mockReturnValue(of({})),
      addRoom: vi.fn().mockReturnValue(of({ id: 1 })),
      updateRentalUnit: vi.fn().mockReturnValue(of({ id: 1, is_active: false })),
      saveEvidence: vi.fn().mockReturnValue(of({})),
    };

    await TestBed.configureTestingModule({
      imports: [HomestayWizard],
      providers: [
        provideRouter([]),
        { provide: ProviderService, useValue: providerServiceMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(HomestayWizard);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should expose exactly 3 steps without creating a backend draft', () => {
    expect(component.steps.map((s) => s.label)).toEqual([
      'Service Details',
      'Photos & Pricing',
      'Verify & Submit',
    ]);
    expect(component.currentStep()).toBe(1);
    expect(providerServiceMock.createDraftListing).not.toHaveBeenCalled();
    expect(component.listingId()).toBeNull();
  });

  it('should validate Step 1 before advancing to Step 2', () => {
    component.nextStep();
    expect(component.currentStep()).toBe(1);
    expect(component.errorMessage()).toContain('Property name');

    component.title = 'Ella Green View Homestay';
    component.description = 'Lovely retreat overlooking tea hills';
    component.contactPhone = '+94 77 123 4567';
    component.locality = 'Ella';
    component.streetAddress = '12 Temple Road, Ella';
    component.nextStep();
    expect(component.currentStep()).toBe(2);
    expect(providerServiceMock.saveDraft).toHaveBeenCalled();
  });

  it('should prevent submission without agreeing to declaration', () => {
    component.declarationAgreed = false;
    component.title = 'Test Homestay';
    component.submitListing();
    expect(component.errorMessage()).toContain('Please agree to the host verification declaration');
    expect(providerServiceMock.submitListing).not.toHaveBeenCalled();
  });

  it('should block submission when no photo or room is added', () => {
    component.title = 'Ella Heritage Villa';
    component.description = 'Lovely retreat overlooking tea hills';
    component.contactPhone = '0771234567';
    component.locality = 'Ella';
    component.streetAddress = '12 Temple Road, Ella';
    component.declarationAgreed = true;
    component.submitListing();

    expect(component.errorMessage()).toContain('photo');
    expect(providerServiceMock.submitListing).not.toHaveBeenCalled();

    component.photos.set([{ id: 5, storage_key: 'photo.jpg', sort_order: 0 }]);
    component.submitListing();
    expect(component.errorMessage()).toContain('room');
    expect(providerServiceMock.submitListing).not.toHaveBeenCalled();
  });

  it('should submit listing when valid and declaration agreed', () => {
    component.title = 'Ella Heritage Villa';
    component.description = 'Lovely retreat overlooking tea hills';
    component.contactPhone = '0771234567';
    component.locality = 'Ella';
    component.streetAddress = '12 Temple Road, Ella';
    component.photos.set([{ id: 5, storage_key: 'photo.jpg', sort_order: 0 }]);
    component.rooms.set([
      {
        id: 1,
        label: 'Deluxe Room',
        room_type: 'Queen Bed',
        capacity: 2,
        nightly_price: '7500.00',
      },
    ]);
    component.declarationAgreed = true;
    component.submitListing();

    expect(providerServiceMock.updateListingDraft).toHaveBeenCalled();
    expect(providerServiceMock.submitListing).toHaveBeenCalledWith(202);
    expect(component.submitSuccess()).toBe(true);
    expect(component.submittedListingId()).toBe(202);
    expect(component.isSubmitting()).toBe(false);
  });

  it('should display backend 422 detail message and reset loading state on submit failure', () => {
    providerServiceMock.submitListing.mockReturnValue(
      throwError(() => ({
        status: 422,
        message: 'Http failure response for /submit: 422 Unprocessable Entity',
        error: { detail: 'Complete homestay property details and add an active room' },
      }))
    );

    component.title = 'Ella Heritage Villa';
    component.description = 'Lovely retreat overlooking tea hills';
    component.contactPhone = '0771234567';
    component.locality = 'Ella';
    component.streetAddress = '12 Temple Road, Ella';
    component.photos.set([{ id: 5, storage_key: 'photo.jpg', sort_order: 0 }]);
    component.rooms.set([
      {
        id: 1,
        label: 'Deluxe Room',
        room_type: 'Queen Bed',
        capacity: 2,
        nightly_price: '7500.00',
      },
    ]);
    component.declarationAgreed = true;
    component.submitListing();

    expect(component.submitSuccess()).toBe(false);
    expect(component.isSubmitting()).toBe(false);
    expect(component.errorMessage()).toBe('Complete homestay property details and add an active room');
  });
});
