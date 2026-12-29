import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from 'react';
import {
  APARTMENT_OPTIONS,
  BROCHURE_CONFIG,
  PRIMARY_INTEREST_MESSAGE,
  getRegistrationWhatsAppMessage,
  getWhatsAppUrlForMessage,
  type ApartmentOptionId,
} from '../config';
import {
  AmenitiesIcon,
  ApartmentUnitIcon,
  BackArrowIcon,
  BuildingIcon,
  CheckIcon,
  ClipboardCheckIcon,
  CloseIcon,
  StudioUnitIcon,
  WhatsAppIcon,
} from './Icons';
import {
  trackRegistered,
  trackWhatsAppInterest,
} from '../tracking/metaPixel';

type ModalStage = 'confirm' | 'register';

interface WhatsAppFlowModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const WHATSAPP_CLICK_COOLDOWN_MS = 1200;

export function WhatsAppFlowModal({ isOpen, onClose }: WhatsAppFlowModalProps) {
  const [stage, setStage] = useState<ModalStage>('confirm');
  const [selectedApartmentId, setSelectedApartmentId] =
    useState<ApartmentOptionId | null>(null);
  const [financialConfirmed, setFinancialConfirmed] = useState(false);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousActiveElementRef = useRef<HTMLElement | null>(null);
  const lastWhatsAppOpenRef = useRef<number>(0);

  // Reset entire flow whenever popup is opened
  useEffect(() => {
    if (!isOpen) {
      return;
    }

    setStage('confirm');
    setSelectedApartmentId(null);
    setFinancialConfirmed(false);
    lastWhatsAppOpenRef.current = 0;
  }, [isOpen]);

  // Lock background scrolling and manage focus restoration
  useEffect(() => {
    if (!isOpen) {
      return;
    }

    previousActiveElementRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const originalOverflow = document.body.style.overflow;
    const originalPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth =
      window.innerWidth - document.documentElement.clientWidth;

    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }

    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus({ preventScroll: true });
    }, 20);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = originalOverflow;
      document.body.style.paddingRight = originalPaddingRight;
      previousActiveElementRef.current?.focus?.({ preventScroll: true });
    };
  }, [isOpen]);

  // Keyboard navigation: Escape to close, Tab focus trap inside modal
  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key !== 'Tab') {
        return;
      }

      const container = dialogRef.current;
      if (!container) {
        return;
      }

      const focusable = Array.from(
        container.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null);

      if (focusable.length === 0) {
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement as HTMLElement | null;

      if (event.shiftKey) {
        if (!active || active === first || !container.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else {
        if (!active || active === last || !container.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const selectedOption = useMemo(
    () => APARTMENT_OPTIONS.find((opt) => opt.id === selectedApartmentId) ?? null,
    [selectedApartmentId]
  );

  const primaryWhatsAppUrl = useMemo(
    () => getWhatsAppUrlForMessage(PRIMARY_INTEREST_MESSAGE),
    []
  );

  const registrationWhatsAppUrl = useMemo(() => {
    if (!selectedOption) {
      return '#';
    }
    return getWhatsAppUrlForMessage(
      getRegistrationWhatsAppMessage(selectedOption.label),
      BROCHURE_CONFIG.registrationWhatsAppNumber
    );
  }, [selectedOption]);

  const isRegistrationReady =
    selectedOption !== null && financialConfirmed === true;

  const handleOpenRegistrationStage = useCallback(() => {
    setSelectedApartmentId(null);
    setFinancialConfirmed(false);
    setStage('register');
    window.setTimeout(() => {
      closeButtonRef.current?.focus({ preventScroll: true });
    }, 20);
  }, []);

  const handleBackToConfirm = useCallback(() => {
    setStage('confirm');
    window.setTimeout(() => {
      closeButtonRef.current?.focus({ preventScroll: true });
    }, 20);
  }, []);

  const handleSelectApartment = useCallback((id: ApartmentOptionId) => {
    setSelectedApartmentId((prev) => {
      if (prev !== id) {
        setFinancialConfirmed(false);
      }
      return id;
    });
  }, []);

  const handlePrimaryWhatsAppClick = useCallback(
    (event: MouseEvent<HTMLAnchorElement>) => {
      const now = Date.now();
      if (now - lastWhatsAppOpenRef.current < WHATSAPP_CLICK_COOLDOWN_MS) {
        event.preventDefault();
        return;
      }
      if (!primaryWhatsAppUrl.startsWith('https://wa.me/')) {
        event.preventDefault();
        return;
      }
      lastWhatsAppOpenRef.current = now;
      trackWhatsAppInterest();
    },
    [primaryWhatsAppUrl]
  );

  const handleProceedRegistrationClick = useCallback(
    (event: MouseEvent<HTMLAnchorElement>) => {
      const now = Date.now();
      if (now - lastWhatsAppOpenRef.current < WHATSAPP_CLICK_COOLDOWN_MS) {
        event.preventDefault();
        return;
      }
      if (
        !isRegistrationReady ||
        !selectedOption ||
        !registrationWhatsAppUrl.startsWith('https://wa.me/')
      ) {
        event.preventDefault();
        return;
      }
      lastWhatsAppOpenRef.current = now;
      trackRegistered(selectedOption.label);
    },
    [isRegistrationReady, registrationWhatsAppUrl, selectedOption]
  );

  const handleBackdropClick = useCallback(
    (event: MouseEvent<HTMLDivElement>) => {
      if (event.target === event.currentTarget) {
        onClose();
      }
    },
    [onClose]
  );

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="florence-modal-overlay fixed inset-0 z-[100] flex items-center justify-center bg-[#08150E]/60 p-4 sm:p-6 backdrop-blur-[6px]"
      onClick={handleBackdropClick}
      role="presentation"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={
          stage === 'confirm' ? 'florence-confirm-title' : 'florence-register-title'
        }
        className="florence-modal-card relative flex w-full max-w-[460px] max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] flex-col overflow-hidden rounded-[24px] bg-[#FCFBF5] border border-[#E9E2CE] shadow-[0_24px_60px_rgba(1,42,24,0.22),0_4px_16px_rgba(1,42,24,0.08)]"
      >
        {/* Pinned Header Bar keeping Back & Close always accessible */}
        <div className="flex shrink-0 items-center justify-between px-4 pt-3.5 sm:px-5 sm:pt-4">
          <div className="flex h-9 w-9 items-center justify-start">
            {stage === 'register' && (
              <button
                type="button"
                onClick={handleBackToConfirm}
                aria-label="Back to overview"
                className="flex h-9 w-9 items-center justify-center rounded-full text-[#4C5850] transition-colors duration-150 hover:bg-[#EFEADF] hover:text-[#17251B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A017] cursor-pointer"
              >
                <BackArrowIcon className="h-[19px] w-[19px]" />
              </button>
            )}
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#4C5850] transition-colors duration-150 hover:bg-[#EFEADF] hover:text-[#17251B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A017] cursor-pointer"
          >
            <CloseIcon className="h-[18px] w-[18px]" />
          </button>
        </div>

        {/* Scrollable Modal Body */}
        <div className="overflow-y-auto overflow-x-hidden overscroll-contain px-4 pb-6 pt-0 sm:px-7 sm:pb-7">
          {stage === 'confirm' ? (
            <div key="confirm-stage" className="florence-stage-panel">
              {/* Top Icon */}
              <div className="mx-auto mb-3.5 flex h-[54px] w-[54px] items-center justify-center rounded-full bg-[#F5ECD2] border border-[#E5D39E]">
                <BuildingIcon className="h-[26px] w-[26px] text-[#B8860B]" />
              </div>

              {/* Project Label & Heading */}
              <p className="text-center text-[11px] font-semibold uppercase tracking-[0.18em] text-[#A87A0B]">
                AZIZI FLORENCE · SHARJAH
              </p>

              <h2
                id="florence-confirm-title"
                className="mt-2 text-center text-[22px] sm:text-[24px] font-bold leading-tight tracking-[-0.015em] text-[#17251B] [text-wrap:balance]"
              >
                Interested in This Investment?
              </h2>

              <div
                aria-hidden="true"
                className="mx-auto mt-3 h-[2px] w-10 rounded-full bg-[#D4A017]"
              />

              <p className="mt-3.5 text-center text-[14px] sm:text-[14.5px] leading-relaxed text-[#4E5650]">
                Explore this new{' '}
                <strong className="font-bold text-[#A87A0B]">
                  Investment Opportunity
                </strong>{' '}
                in Sharjah. Register your interest ahead of the launch.
              </p>

              {/* Investment Highlights Panel */}
              <div className="mt-5 rounded-[16px] bg-[#F5F1E4] border border-[#E7DEC4] px-2 py-4 sm:px-3">
                <div className="grid grid-cols-3 divide-x divide-[#DFD5B8]">
                  {/* Left Column */}
                  <div className="flex flex-col items-center px-1.5 text-center">
                    <StudioUnitIcon className="h-[20px] w-[20px] text-[#B8860B]" />
                    <span className="mt-1.5 text-[11px] leading-tight text-[#576059]">
                      Studio from
                    </span>
                    <span className="mt-0.5 text-[11.5px] min-[390px]:text-[12.5px] sm:text-[13.5px] font-bold leading-tight text-[#9A6F08] tabular-nums whitespace-nowrap">
                      AED 395,000
                    </span>
                  </div>

                  {/* Middle Column */}
                  <div className="flex flex-col items-center px-1 text-center">
                    <AmenitiesIcon className="h-[20px] w-[20px] text-[#B8860B]" />
                    <span className="mt-1.5 text-[14px] sm:text-[15px] font-bold leading-tight text-[#9A6F08] tabular-nums">
                      108
                    </span>
                    <span className="mt-0.5 text-[10.5px] min-[390px]:text-[11px] leading-tight text-[#576059]">
                      Community Amenities
                    </span>
                  </div>

                  {/* Right Column */}
                  <div className="flex flex-col items-center px-1 text-center">
                    <ApartmentUnitIcon className="h-[20px] w-[20px] text-[#B8860B]" />
                    <span className="mt-1.5 text-[10.5px] min-[390px]:text-[11px] leading-tight text-[#576059]">
                      1 Bedroom from
                    </span>
                    <span className="mt-0.5 text-[11.5px] min-[390px]:text-[12.5px] sm:text-[13.5px] font-bold leading-tight text-[#9A6F08] tabular-nums whitespace-nowrap">
                      AED 595,000
                    </span>
                  </div>
                </div>

                <div
                  aria-hidden="true"
                  className="my-3.5 border-t border-[#DFD5B8]"
                />

                <p className="text-center text-[12px] min-[375px]:text-[13.5px] sm:text-[14.5px] font-bold tracking-[0.005em] text-[#175B40] whitespace-nowrap">
                  Own with Just{' '}
                  <span className="text-[14.5px] min-[375px]:text-[16.5px] sm:text-[17.5px] leading-none tabular-nums">
                    10%
                  </span>{' '}
                  Down Payment
                </p>
              </div>

              {/* Action Buttons */}
              <div className="mt-5 flex flex-col gap-3">
                <a
                  href={primaryWhatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handlePrimaryWhatsAppClick}
                  className="flex h-[50px] w-full items-center justify-center gap-2 rounded-[12px] bg-[#175B40] px-4 text-[14.5px] font-semibold text-white whitespace-nowrap transition-[background-color,transform] duration-150 hover:bg-[#124933] active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#175B40] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FCFBF5]"
                >
                  <WhatsAppIcon className="h-[18px] w-[18px] shrink-0 text-white" />
                  <span className="truncate">Yes, I&apos;m Interested to Know More</span>
                </a>

                <button
                  type="button"
                  onClick={handleOpenRegistrationStage}
                  className="florence-register-glow flex h-[50px] w-full items-center justify-center gap-2 rounded-[12px] bg-[#D4A017] px-4 text-[14.5px] font-bold text-[#17251B] whitespace-nowrap cursor-pointer transition-colors duration-150 hover:bg-[#C39213] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#17251B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FCFBF5]"
                >
                  <ClipboardCheckIcon className="h-[18px] w-[18px] shrink-0 text-[#17251B]" />
                  <span className="truncate">I Want to Register Today</span>
                </button>
              </div>
            </div>
          ) : (
            <div key="register-stage" className="florence-stage-panel">
              {/* Top Icon */}
              <div className="mx-auto mb-3 flex h-[50px] w-[50px] items-center justify-center rounded-full bg-[#F5ECD2] border border-[#E5D39E]">
                <ClipboardCheckIcon className="h-[24px] w-[24px] text-[#B8860B]" />
              </div>

              {/* Project Label & Heading */}
              <p className="text-center text-[11px] font-semibold uppercase tracking-[0.18em] text-[#A87A0B]">
                AZIZI FLORENCE · SHARJAH
              </p>

              <h2
                id="florence-register-title"
                className="mt-1.5 text-center text-[22px] sm:text-[23px] font-bold leading-tight tracking-[-0.015em] text-[#17251B]"
              >
                Register Your Interest
              </h2>

              <div
                aria-hidden="true"
                className="mx-auto mt-2.5 h-[2px] w-10 rounded-full bg-[#D4A017]"
              />

              <p className="mt-2.5 text-center text-[13.5px] sm:text-[14px] text-[#4E5650]">
                Take the first step towards your investment.
              </p>

              {/* Mandatory Apartment Selection */}
              <fieldset className="mt-5">
                <legend className="mb-2.5 text-[13.5px] font-semibold text-[#17251B]">
                  Which apartment are you interested in?
                </legend>

                <div className="flex flex-col gap-2.5">
                  {APARTMENT_OPTIONS.map((option) => {
                    const isSelected = selectedApartmentId === option.id;
                    return (
                      <label
                        key={option.id}
                        className={`flex min-h-[50px] w-full cursor-pointer items-center justify-between gap-3 rounded-[12px] border px-4 py-3 transition-[background-color,border-color] duration-150 ${
                          isSelected
                            ? 'bg-[#FAF2DC] border-[#D4A017]'
                            : 'bg-white border-[#DDD9CE] hover:border-[#CAB47A]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="apartment-preference"
                          value={option.id}
                          checked={isSelected}
                          onChange={() => handleSelectApartment(option.id)}
                          className="peer sr-only"
                        />

                        <span className="min-w-0 text-[13.5px] sm:text-[14px] leading-snug text-[#17251B]">
                          <span className="font-semibold">{option.label}</span>
                          {option.priceLabel && (
                            <>
                              <span className="text-[#7B766A]"> — </span>
                              <span className="text-[#4B554E] tabular-nums">
                                {option.priceLabel}
                              </span>
                            </>
                          )}
                        </span>

                        <span
                          aria-hidden="true"
                          className={`flex h-[20px] w-[20px] shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-[#D4A017] peer-focus-visible:ring-offset-2 ${
                            isSelected
                              ? 'border-[#D4A017] bg-white'
                              : 'border-[#C5C0B4] bg-white'
                          }`}
                        >
                          <span
                            className={`h-[10px] w-[10px] rounded-full bg-[#D4A017] transition-transform duration-150 ${
                              isSelected ? 'scale-100' : 'scale-0'
                            }`}
                          />
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              {/* Registration Information Panel */}
              <div className="mt-4 rounded-[14px] bg-[#F5F1E4] border border-[#E7DEC4] px-4 py-3.5 text-center">
                <p className="text-[15.5px] sm:text-[16px] font-bold text-[#175B40]">
                  Secure Your Preferred Unit
                </p>
                <p className="mt-1 text-[12.5px] sm:text-[13px] leading-snug text-[#576059]">
                  Register your interest ahead of the official launch.
                </p>
              </div>

              {/* Mandatory Financial Confirmation Checkbox */}
              <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-[10px] py-1 select-none">
                <span className="relative mt-[2px] flex h-[20px] w-[20px] shrink-0 items-center justify-center">
                  <input
                    type="checkbox"
                    checked={financialConfirmed}
                    onChange={(event) =>
                      setFinancialConfirmed(event.target.checked)
                    }
                    className="peer sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className={`flex h-[20px] w-[20px] items-center justify-center rounded-[6px] border-[1.75px] transition-colors duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-[#D4A017] peer-focus-visible:ring-offset-2 ${
                      financialConfirmed
                        ? 'border-[#175B40] bg-[#175B40] text-white'
                        : 'border-[#B8B2A3] bg-white text-transparent'
                    }`}
                  >
                    <CheckIcon className="h-[13px] w-[13px]" />
                  </span>
                </span>

                <span className="text-[13px] leading-[1.45] text-[#3F4842]">
                  I am interested in securing a unit and am{' '}
                  <strong className="font-bold text-[#175B40]">
                    financially prepared to proceed
                  </strong>
                  .
                </span>
              </label>

              {/* Final Golden Registration CTA */}
              <div className="mt-5">
                {isRegistrationReady ? (
                  <a
                    href={registrationWhatsAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={handleProceedRegistrationClick}
                    className="flex h-[50px] w-full items-center justify-center gap-2 rounded-[12px] bg-[#D4A017] px-4 text-[14.5px] font-bold text-[#17251B] whitespace-nowrap transition-[background-color,transform] duration-150 hover:bg-[#C39213] active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#17251B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FCFBF5]"
                  >
                    <WhatsAppIcon className="h-[18px] w-[18px] shrink-0 text-[#17251B]" />
                    <span className="truncate">Proceed with Registration</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="flex h-[50px] w-full items-center justify-center gap-2 rounded-[12px] bg-[#E5E0D4] px-4 text-[14.5px] font-semibold text-[#8C877A] whitespace-nowrap cursor-not-allowed"
                  >
                    <WhatsAppIcon className="h-[18px] w-[18px] shrink-0 text-[#8C877A]" />
                    <span className="truncate">Proceed with Registration</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
