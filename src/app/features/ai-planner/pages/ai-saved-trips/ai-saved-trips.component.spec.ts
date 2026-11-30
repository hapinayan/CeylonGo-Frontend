import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { describe, it, expect, beforeEach, vi } from 'vitest';

import { AiSavedTrip } from '../../models/ai-planner.models';
import { AiPlannerService } from '../../services/ai-planner.service';
import { AiSavedTripsComponent } from './ai-saved-trips.component';

describe('AiSavedTripsComponent', () => {
  let fixture: ComponentFixture<AiSavedTripsComponent>;
  let component: AiSavedTripsComponent;
  let paramMap$: BehaviorSubject<Map<string, string>>;
  let aiServiceMock: {
    listSavedTrips: ReturnType<typeof vi.fn>;
    getSavedTrip: ReturnType<typeof vi.fn>;
    updateSavedTrip: ReturnType<typeof vi.fn>;
    deleteSavedTrip: ReturnType<typeof vi.fn>;
    resolveListingPhoto: ReturnType<typeof vi.fn>;
  };

  const sampleTrip: AiSavedTrip = {
    id: 3,
    title: '3-Day Cultural Exploration of Jaffna',
    conversation_id: 9,
    created_at: '2026-11-30T10:44:50Z',
    updated_at: '2026-11-30T10:44:50Z',
    itinerary: {
      plan: {
        title: '3-Day Cultural Exploration of Jaffna',
        summary: 'Jaffna cultural trip',
        start_date: null,
        travelers: 2,
        budget_lkr: '50000',
        interests: ['culture'],
        days: [
          {
            day: 1,
            destination: 'Jaffna Town',
            morning: 'Nallur Temple',
            afternoon: 'Jaffna Fort',
            evening: 'Market walk',
            transport: 'Tuk-tuk',
            service_refs: ['l1'],
            estimated_food_lkr: '2000',
            estimated_transport_lkr: '1500',
            estimated_other_lkr: '500',
          },
        ],
        alternatives: [],
      },
      listings: [
        {
          ref: 'l1',
          listing_id: 26,
          category: 'homestay',
          title: 'Jaffna Heritage Stay',
          district: 'Jaffna',
          locality: 'Jaffna Town',
          advertised_price_lkr: '12000',
          latitude: 9.6615,
          longitude: 80.0255,
        },
      ],
      quotes: [],
      quoted_services_lkr: '0',
      estimated_other_lkr: '4000',
      estimated_total_lkr: '4000',
      remaining_budget_lkr: '46000',
      weather: [],
    },
  };

  beforeEach(async () => {
    paramMap$ = new BehaviorSubject(new Map([['tripId', '3']]));
    aiServiceMock = {
      listSavedTrips: vi.fn().mockReturnValue(of([sampleTrip])),
      getSavedTrip: vi.fn().mockReturnValue(of(sampleTrip)),
      updateSavedTrip: vi.fn().mockReturnValue(of(sampleTrip)),
      deleteSavedTrip: vi.fn().mockReturnValue(of(void 0)),
      resolveListingPhoto: vi.fn().mockReturnValue(of(null)),
    };

    await TestBed.configureTestingModule({
      imports: [AiSavedTripsComponent],
      providers: [
        provideRouter([]),
        { provide: AiPlannerService, useValue: aiServiceMock },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: {
              subscribe: (fn: (val: { get: (k: string) => string | null }) => void) =>
                paramMap$.subscribe((m) => fn({ get: (k: string) => m.get(k) ?? null })),
            },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AiSavedTripsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('links Open AI Chat to the associated conversation_id', () => {
    expect(component.openChatRoute()).toEqual(['/ai-planner/chat', 9]);
    const el = fixture.nativeElement as HTMLElement;
    const chatLink = el.querySelector('.page-head .btn-primary-link') as HTMLAnchorElement;
    expect(chatLink.textContent?.trim()).toBe('Open AI Chat');
    expect(chatLink.getAttribute('href')).toBe('/ai-planner/chat/9');
  });

  it('falls back gracefully to /ai-planner with banner when conversation_id is missing', () => {
    aiServiceMock.getSavedTrip.mockReturnValueOnce(of({ ...sampleTrip, conversation_id: null }));
    component.loadTripDetail(3);
    fixture.detectChanges();

    expect(component.openChatRoute()).toEqual(['/ai-planner']);
    const el = fixture.nativeElement as HTMLElement;
    const chatLink = el.querySelector('.page-head .btn-primary-link') as HTMLAnchorElement;
    expect(chatLink.textContent?.trim()).toBe('Start New AI Chat');
    expect(el.querySelector('.info-banner')?.textContent).toContain('no longer available');
  });

  it('opens the booking quote modal when Book with AI is clicked', () => {
    const el = fixture.nativeElement as HTMLElement;
    const bookBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Book with AI'),
    ) as HTMLButtonElement | undefined;
    expect(bookBtn).toBeTruthy();
    bookBtn!.click();
    fixture.detectChanges();

    expect(component.quoteTargetListing()?.listing_id).toBe(26);
    expect(el.querySelector('#ai-quote-title')?.textContent).toContain('Check Verified Availability');
  });
});
