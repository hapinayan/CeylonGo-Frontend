import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { ListingReviewsSectionComponent } from './listing-reviews-section.component';
import { ReviewFormModalComponent } from '../review-form-modal/review-form-modal.component';

describe('ListingReviewsSectionComponent & ReviewFormModalComponent', () => {
  let http: HttpTestingController;
  const api = environment.apiBaseUrl;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  it('displays "No reviews yet." and "New" badge when listing has zero reviews', () => {
    const fixture = TestBed.createComponent(ListingReviewsSectionComponent);
    fixture.componentRef.setInput('listingId', 144);
    fixture.detectChanges();

    http.expectOne(`${api}/listings/144/reviews?page=1&limit=5`).flush({
      summary: {
        listing_id: 144,
        average_rating: null,
        total_reviews: 0,
        breakdown: { five_star: 0, four_star: 0, three_star: 0, two_star: 0, one_star: 0 },
      },
      items: [],
      total: 0,
      page: 1,
      limit: 5,
      pages: 0,
    });
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('New');
    expect(text).toContain('No reviews yet.');
  });

  it('displays average rating, distribution, Verified Booking badge, and Show More pagination', () => {
    const fixture = TestBed.createComponent(ListingReviewsSectionComponent);
    fixture.componentRef.setInput('listingId', 182);
    fixture.detectChanges();

    http.expectOne(`${api}/listings/182/reviews?page=1&limit=5`).flush({
      summary: {
        listing_id: 182,
        average_rating: 4.5,
        total_reviews: 2,
        breakdown: { five_star: 1, four_star: 1, three_star: 0, two_star: 0, one_star: 0 },
      },
      items: [
        {
          id: 10,
          listing_id: 182,
          rating: 5,
          comment: 'Great bike!',
          reviewer_name: 'Nimal Perera',
          verified_booking: true,
          created_at: '2026-12-08T10:00:00Z',
          updated_at: '2026-12-08T10:00:00Z',
        },
      ],
      total: 2,
      page: 1,
      limit: 5,
      pages: 2,
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('4.5');
    expect(el.textContent).toContain('(2 reviews)');
    expect(el.textContent).toContain('Nimal Perera');
    expect(el.textContent).toContain('Verified Booking');
    expect(el.textContent).toContain('Great bike!');
    expect(el.textContent).toContain('Show More Reviews');
  });

  it('validates star selection and submits review via ReviewFormModalComponent', () => {
    const fixture = TestBed.createComponent(ReviewFormModalComponent);
    fixture.componentRef.setInput('bookingId', 55);
    fixture.componentRef.setInput('serviceName', 'Jaffna Cottage');
    fixture.componentRef.setInput('bookingReference', 'STAY-55');
    fixture.detectChanges();

    const stars = fixture.nativeElement.querySelectorAll('button.star-btn') as NodeListOf<HTMLButtonElement>;
    expect(stars.length).toBe(5);
    stars[4].click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('5 Stars — Excellent');

    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    const req = http.expectOne(`${api}/bookings/55/review`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body.rating).toBe(5);
    req.flush({
      id: 99,
      booking_id: 55,
      booking_reference: 'STAY-55',
      listing_id: 144,
      listing_title: 'Jaffna Cottage',
      service_category: 'homestay',
      primary_image_url: null,
      rating: 5,
      comment: null,
      status: 'published',
      created_at: '2026-12-08T10:00:00Z',
      updated_at: '2026-12-08T10:00:00Z',
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Thank you! Your review has been submitted successfully.');
  });
});
