import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';

import { ProviderPreviewService } from '../provider-preview.service';

interface ServiceOption {
  id: string;
  category: string;
  title: string;
  description: string;
  route: string;
  statusBadge: string;
  isAvailable: boolean;
  features: string[];
}

@Component({
  selector: 'app-services-catalog',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './services-catalog.html',
  styleUrl: './services-catalog.scss',
})
export class ServicesCatalog {
  private readonly previewService = inject(ProviderPreviewService);
  readonly isPreview = this.previewService.isPreview;
  readonly previewQueryParams = this.previewService.queryParams;

  readonly services: ServiceOption[] = [
    {
      id: 'homestay',
      category: 'Accommodation',
      title: 'Homestay & Traditional Stay',
      description:
        'List your home, bungalow, eco-lodge, or villa with rooms, photos, and nightly rates.',
      route: '/provider/homestays/new',
      statusBadge: '3 Simple Steps',
      isAvailable: true,
      features: [
        'Simple 3-Step Setup',
        'Easy Map Pin & Address',
        'Multiple Rooms & Nightly Rates',
      ],
    },
    {
      id: 'adventure',
      category: 'Activities',
      title: 'Adventure & Experiences',
      description:
        'Offer guided hikes, surfing, wildlife safaris, water activities, and cultural workshops.',
      route: '/provider/activities/new',
      statusBadge: '3 Simple Steps',
      isAvailable: true,
      features: [
        'Simple 3-Step Setup',
        'Per-Person Pricing & Capacity',
        'Departure Dates & Safety Info',
      ],
    },
    {
      id: 'guide',
      category: 'Guiding',
      title: 'Tour Guide',
      description:
        'Share your local guiding services, spoken languages, and custom tour packages.',
      route: '/provider/guides/new',
      statusBadge: '3 Simple Steps',
      isAvailable: true,
      features: [
        'Simple 3-Step Setup',
        'Languages & Guiding Specialties',
        'Custom Tour Packages & Pricing',
      ],
    },
    {
      id: 'rentals',
      category: 'Transport',
      title: 'Bike & Bicycle Rental',
      description:
        'List scooters, motorbikes, or bicycles with daily rental rates and pickup details.',
      route: '/provider/rentals/new',
      statusBadge: '3 Simple Steps',
      isAvailable: true,
      features: [
        'Simple 3-Step Setup',
        'Motorbikes, Scooters & Bicycles',
        'Fleet Units & Daily LKR Rates',
      ],
    },
    {
      id: 'artisan',
      category: 'Local Business',
      title: 'Artisan & Local Business',
      description:
        'Showcase authentic Sri Lankan handicrafts, handloom textiles, and local products.',
      route: '/provider/artisans/new',
      statusBadge: '3 Simple Steps',
      isAvailable: true,
      features: [
        'Simple 3-Step Setup',
        'Workshop Location & Contact',
        'Product Showcase & Photos',
      ],
    },
  ];
}
