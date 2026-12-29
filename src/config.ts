export const BROCHURE_CONFIG = {
  /**
   * Central WhatsApp contact configuration.
   * Replace with the official sales number in international format (digits only, no '+' or spaces).
   * Example for UAE: '971501234567'
   */
  whatsappNumber: '971500000000',

  /** Dedicated WhatsApp number for the "Register Your Interest" section button */
  registrationWhatsAppNumber: '971508385779',

  whatsappMessage:
    "Hi, I'm interested in Azizi Florence in Sharjah. I would like to know more about the available units and EOI registration process.",

  /** Timing delays in milliseconds after initial page load */
  viewPlanDelayMs: 3000,
  whatsappDelayMs: 6000,

  /** Pure white separator height between brochure pages */
  pageGapPx: 5,

  /** Target anchor ID for the "View Plan" CTA */
  studioPlanSectionId: 'studio-plan',
} as const;

export function getWhatsAppUrlForMessage(
  message: string,
  phoneNumber: string = BROCHURE_CONFIG.whatsappNumber
): string {
  const digitsOnly = phoneNumber.replace(/\D/g, '');
  const encodedMessage = encodeURIComponent(message);
  return `https://wa.me/${digitsOnly}?text=${encodedMessage}`;
}

export function getWhatsAppUrl(): string {
  return getWhatsAppUrlForMessage(BROCHURE_CONFIG.whatsappMessage);
}

export const PRIMARY_INTEREST_MESSAGE =
  "Hi, I'm interested in Azizi Florence in Sharjah and would like to discuss this investment opportunity.";

export type ApartmentOptionId = 'studio' | '1-bedroom' | '2-3-bedrooms';

export interface ApartmentOption {
  readonly id: ApartmentOptionId;
  readonly label: string;
  readonly priceLabel?: string;
  readonly eoiLabel: string;
  readonly eoiAmount?: string;
  readonly bookingLabel?: string;
  readonly bookingAmount?: string;
  readonly note: string;
}

export const APARTMENT_OPTIONS: readonly ApartmentOption[] = [
  {
    id: 'studio',
    label: 'Studio',
    priceLabel: 'From AED 395,000',
    eoiLabel: '3% EOI',
    eoiAmount: 'AED 11,850',
    bookingLabel: '10% Booking',
    bookingAmount: 'AED 39,500',
    note: 'Based on starting price.',
  },
  {
    id: '1-bedroom',
    label: '1 Bedroom',
    priceLabel: 'From AED 595,000',
    eoiLabel: '3% EOI',
    eoiAmount: 'AED 17,850',
    bookingLabel: '10% Booking',
    bookingAmount: 'AED 59,500',
    note: 'Based on starting price.',
  },
  {
    id: '2-3-bedrooms',
    label: '2 & 3 Bedrooms',
    eoiLabel: '3% EOI',
    note: 'Exact EOI and booking amounts available upon request.',
  },
];

export function getRegistrationWhatsAppMessage(selectedApartmentLabel: string): string {
  return [
    'Hi, I would like to register my interest in Azizi Florence in Sharjah.',
    '',
    `Apartment preference: ${selectedApartmentLabel}`,
    '',
    'I understand the initial EOI and booking requirements and am financially prepared to proceed.',
    '',
    'Please guide me through the registration process.',
  ].join('\n');
}
