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
    id: 'page-01-shelters-star',
    pageNumber: 1,
    src: '/assets/aistudio/01-shelters-star_42deab7b.webp',
    alt: 'Shelters Star Presents — Azizi Florence, Sharjah',
    width: 1200,
    height: 800,
  },
  {
    id: 'page-02-project-introduction',
    pageNumber: 2,
    src: '/assets/aistudio/02-project-introduction_76547df5.webp',
    alt: 'Azizi Florence, Sharjah, UAE — Units starting from AED 395,000, Studio to 3 Bedroom, 40/60 Payment Plan, 10% Booking Payment, Expected Launch 7 January 2027',
    width: 1200,
    height: 800,
  },
  {
    id: 'page-03-lifestyle-greenery',
    pageNumber: 3,
    src: '/assets/aistudio/03-lifestyle-greenery_2d99ba7c.webp',
    alt: 'Florence — A Lifestyle Beyond Expectations: 1.7M sq. ft. Central Park, 160,000+ trees & plants, 108 community amenities, 32 park activity zones',
    width: 1200,
    height: 800,
  },
  {
    id: 'page-04-location-map',
    pageNumber: 4,
    src: '/assets/aistudio/04-location-map_ddfdfd0e.webp',
    alt: 'Florence Location Map — Sharjah Golf & Shooting Club 5 min, Sharjah International Airport 10 min, University of Sharjah 15 min via E311 and E611',
    width: 1200,
    height: 800,
  },
  {
    id: 'page-05-apartment-inventory',
    pageNumber: 5,
    src: '/assets/aistudio/05-apartment-inventory_70a644a8.webp',
    alt: 'Apartments Inventory — Studio from AED 395,000 (357–463 sq. ft., 222 units) and 1 Bedroom from AED 595,000 (590–831 sq. ft., 48 units), 10% booking and 3% EOI',
    width: 1200,
    height: 800,
  },
  {
    id: 'studio-plan',
    pageNumber: 6,
    src: '/assets/aistudio/06-studio-payment-plan_eac8c1ad.webp',
    alt: 'Studio — Floor Plan, Size & Payment Plan (Type A Studio, 357–463 sq. ft., 40/60 Payment Plan, Total AED 395,000)',
    width: 1200,
    height: 800,
    isStudioPlan: true,
  },
  {
    id: 'page-07-one-bedroom-payment-plan',
    pageNumber: 7,
    src: '/assets/aistudio/07-one-bedroom-payment-plan_74be2d1c.webp',
    alt: '1 Bedroom — Floor Plan, Size & Payment Plan (Type A 1 Bedroom, 590–831 sq. ft., 40/60 Payment Plan, Total AED 595,000)',
    width: 1200,
    height: 800,
  },
  {
    id: 'page-08-everyday-convenience',
    pageNumber: 8,
    src: '/assets/aistudio/08-everyday-convenience_2821fde4.webp',
    alt: 'Everything You Need, Closer to Home — Masjid, Clubhouses, Shops & Restaurants, Supermarket, School, Medical Clinic, Cinema, Central Park, Picnic & BBQ Areas',
    width: 1200,
    height: 800,
  },
  {
    id: 'page-09-sports-and-amenities',
    pageNumber: 9,
    src: '/assets/aistudio/09-sports-and-amenities_5523b14d.webp',
    alt: '100+ Amenities, Endless Possibilities — Swimming Pools, Gym & Fitness, Football Grounds, Tennis Courts, Basketball Courts, Cycling Tracks, Mini Golf, Kids Play Areas, Yoga & Wellness',
    width: 1200,
    height: 800,
  },
  {
    id: 'page-10-booking-and-handover',
    pageNumber: 10,
    src: '/assets/aistudio/10-booking-and-handover_85f16fc4.webp',
    alt: 'Own Now with Just 10% Booking — Studio AED 39,500, 1 Bedroom AED 59,500, 3% EOI, 40/60 Payment Plan, Expected Handover Q4 2028',
    width: 1200,
    height: 800,
  },
  {
    id: 'page-11-contact-and-investment-guide',
    pageNumber: 11,
    src: '/assets/aistudio/11-contact-and-investment-guide_10e4c89f.webp',
    alt: 'Florence — Ready to Register Your Interest? Contact Us to Get Started for Investment Guide and Support',
    width: 1200,
    height: 800,
  },
];
