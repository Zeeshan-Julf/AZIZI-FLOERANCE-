import { FloorPlanIcon, WhatsAppIcon } from './Icons';

interface StickyCtaBarProps {
  showViewPlan: boolean;
  showWhatsApp: boolean;
  onViewPlanClick: () => void;
  onWhatsAppClick: () => void;
}

export function StickyCtaBar({
  showViewPlan,
  showWhatsApp,
  onViewPlanClick,
  onWhatsAppClick,
}: StickyCtaBarProps) {
  return (
    <div
      id="sticky-cta-bar"
      className={`fixed top-0 left-0 right-0 z-50 w-full transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${
        showViewPlan
          ? 'translate-y-0 opacity-100 pointer-events-auto'
          : '-translate-y-full opacity-0 pointer-events-none'
      }`}
      aria-hidden={!showViewPlan}
    >
      <div className="bg-white pt-[env(safe-area-inset-top)] border-b border-black/[0.06]">
        <div className="w-full px-[10px] py-[12px] sm:px-[16px]">
          <div
            className={`grid w-full items-stretch transition-[grid-template-columns,column-gap] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              showWhatsApp
                ? 'grid-cols-[1fr_1fr] gap-x-[12px]'
                : 'grid-cols-[0fr_1fr] gap-x-0'
            }`}
          >
            {/* Left CTA: WhatsApp Now (revealed smoothly at 14 seconds) */}
            <div
              className={`min-w-0 overflow-hidden transition-opacity duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                showWhatsApp ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
              aria-hidden={!showWhatsApp}
            >
              <button
                type="button"
                onClick={onWhatsAppClick}
                tabIndex={showWhatsApp ? 0 : -1}
                className="flex h-[48px] md:h-[60px] w-full min-w-0 items-center justify-center gap-2 rounded-[10px] bg-[#064E35] px-3 sm:px-5 text-[14px] md:text-[15.5px] font-semibold tracking-[0.01em] text-white whitespace-nowrap cursor-pointer select-none transition-colors duration-150 hover:bg-[#05402B] active:bg-[#043624] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#064E35] focus-visible:ring-offset-2"
              >
                <WhatsAppIcon className="h-[18px] w-[18px] md:h-[20px] md:w-[20px] shrink-0 text-white" />
                <span className="truncate">WhatsApp Now</span>
              </button>
            </div>

            {/* Right / Full-Width CTA: View Plan (revealed at 5 seconds) */}
            <button
              type="button"
              onClick={onViewPlanClick}
              tabIndex={showViewPlan ? 0 : -1}
              className="flex h-[48px] md:h-[60px] w-full min-w-0 items-center justify-center gap-2 rounded-[10px] bg-[#D4A017] px-3 sm:px-5 text-[14px] md:text-[15.5px] font-semibold tracking-[0.01em] text-[#17251B] whitespace-nowrap cursor-pointer select-none transition-colors duration-150 hover:bg-[#C39213] active:bg-[#B48510] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#17251B] focus-visible:ring-offset-2"
            >
              <FloorPlanIcon className="h-[18px] w-[18px] md:h-[20px] md:w-[20px] shrink-0 text-[#17251B]" />
              <span className="truncate">View Plan</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
