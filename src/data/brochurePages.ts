export interface BrochurePage {
  readonly id: string;
  readonly pageNumber: number;
  readonly src: string;
  readonly alt: string;
  readonly width: number;
  readonly height: number;
  readonly isStudioPlan?: boolean;
}

export const BROCHURE_PAGES: readonly BrochurePage[] = [
  {
    id: 'page-01-intro',
    pageNumber: 1,
    src: '/assets/aistudio/01-intro_a33bacb8.webp',
    alt: 'Shelters Star Presents — Azizi Florence, Sharjah',
    width: 1200,
    height: 800,
  },
  {
    id: 'page-02-cover',
    pageNumber: 2,
    src: '/assets/aistudio/02-cover_12b29abf.webp',
    alt: 'Azizi Florence Sharjah UAE — Units starting from AED 395,000, Studio to 3 Bedroom, 40/60 Payment Plan',
    width: 1200,
    height: 800,
  },
  {
    id: 'page-03-masterplan',
    pageNumber: 3,
    src: '/assets/aistudio/03-masterplan_363bd993.webp',
    alt: 'Florence Masterplan — A Community Beyond Ordinary, 30M sq. ft., 10,000+ residential homes, 6 communities',
    width: 1200,
    height: 800,
  },
  {
    id: 'page-04-amenities',
    pageNumber: 4,
    src: '/assets/aistudio/04-amenities_3afd8993.webp',
    alt: 'Florence Lifestyle & Amenities — 1.7M sq. ft. central park, 108 community amenities, 32 park activity zones',
    width: 1200,
    height: 800,
  },
  {
    id: 'page-05-location',
    pageNumber: 5,
    src: '/assets/aistudio/05-location_bd11fb98.webp',
    alt: 'Florence Location Map — Sharjah Golf & Shooting Club 5 min, Sharjah Airport 10 min, University of Sharjah 15 min',
    width: 1200,
    height: 800,
  },
  {
    id: 'page-06-inventory',
    pageNumber: 6,
    src: '/assets/aistudio/06-inventory_2486cc7d.webp',
    alt: 'Apartments Inventory — Studio and 1 Bedroom Residences pricing, sizes, launch inventory, and 3% EOI',
    width: 1200,
    height: 800,
  },
  {
    id: 'studio-plan',
    pageNumber: 7,
    src: '/assets/aistudio/studio_floor_plan_payment_plan_6f24a593.webp',
    alt: 'Studio — Floor Plan, Size & Payment Plan (Type A Studio, 357–463 sq. ft., 40/60 Payment Plan)',
    width: 1496,
    height: 1051,
    isStudioPlan: true,
  },
  {
    id: 'page-08-one-bedroom-plan',
    pageNumber: 8,
    src: '/assets/aistudio/08-one-bedroom-plan_6d6e5231.webp',
    alt: '1 Bedroom — Floor Plan, Size & Payment Plan (Type A 1 Bedroom, 590–831 sq. ft., 40/60 Payment Plan)',
    width: 1200,
    height: 800,
  },
  {
    id: 'page-09-investment-potential',
    pageNumber: 9,
    src: '/assets/aistudio/09-investment-potential_70b429d9.webp',
    alt: 'Investment Potential — Studio and 1 Bedroom Price per Sq. Ft. comparison with nearby Sharjah communities',
    width: 1200,
    height: 800,
  },
  {
    id: 'page-10-rental-income',
    pageNumber: 10,
    src: '/assets/aistudio/10-rental-income_5a807703.webp',
    alt: 'Rental Income Potential — Market comparison of annual rents and gross rental yields',
    width: 1200,
    height: 800,
  },
  {
    id: 'page-11-eoi',
    pageNumber: 11,
    src: '/assets/aistudio/11-eoi_d122414a.webp',
    alt: 'Expressions of Interest Now Open — Studio from AED 11,850, 1 Bedroom from AED 17,850',
    width: 1200,
    height: 800,
  },
  {
    id: 'page-12-contact',
    pageNumber: 12,
    src: '/assets/aistudio/12-contact_ae590638.webp',
    alt: 'Florence — Ready to Register Your Interest? Contact Us to Get Started',
    width: 1200,
    height: 800,
  },
];
