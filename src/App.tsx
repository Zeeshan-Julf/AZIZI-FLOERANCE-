import { useCallback, useEffect, useState } from 'react';
import { BROCHURE_CONFIG } from './config';
import { BROCHURE_PAGES } from './data/brochurePages';
import { BrochurePageImage } from './components/BrochurePageImage';
import { StickyCtaBar } from './components/StickyCtaBar';
import { WhatsAppFlowModal } from './components/WhatsAppFlowModal';
import {
  beginProgrammaticScroll,
  initMetaPixelTracking,
  trackViewPlan,
} from './tracking/metaPixel';

export default function App() {
  const [showViewPlan, setShowViewPlan] = useState(false);
  const [showWhatsApp, setShowWhatsApp] = useState(false);
  const [isWhatsAppModalOpen, setIsWhatsAppModalOpen] = useState(false);

  useEffect(() => {
    const cleanupTracking = initMetaPixelTracking();

    const viewPlanTimer = window.setTimeout(() => {
      setShowViewPlan(true);
    }, BROCHURE_CONFIG.viewPlanDelayMs);

    const whatsappTimer = window.setTimeout(() => {
      setShowWhatsApp(true);
    }, BROCHURE_CONFIG.whatsappDelayMs);

    return () => {
      window.clearTimeout(viewPlanTimer);
      window.clearTimeout(whatsappTimer);
      cleanupTracking();
    };
  }, []);

  const handleViewPlanClick = useCallback(() => {
    const target = document.getElementById(BROCHURE_CONFIG.studioPlanSectionId);
    if (!target) {
      return;
    }

    trackViewPlan();

    const stickyBar = document.getElementById('sticky-cta-bar');
    const barHeight = stickyBar ? stickyBar.getBoundingClientRect().height : 56;
    const targetTop =
      target.getBoundingClientRect().top + window.scrollY - barHeight;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    beginProgrammaticScroll();

    window.scrollTo({
      top: Math.max(0, targetTop),
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  }, []);

  return (
    <div className="min-h-screen w-full bg-white">
      <StickyCtaBar
        showViewPlan={showViewPlan}
        showWhatsApp={showWhatsApp}
        onViewPlanClick={handleViewPlanClick}
        onWhatsAppClick={() => setIsWhatsAppModalOpen(true)}
      />

      <WhatsAppFlowModal
        isOpen={isWhatsAppModalOpen}
        onClose={() => setIsWhatsAppModalOpen(false)}
      />

      <main className="mx-auto w-full max-w-[1200px] bg-white">
        <div
          id="florence-brochure-container"
          data-brochure-container="true"
          className="flex w-full flex-col bg-white"
          style={{ rowGap: `${BROCHURE_CONFIG.pageGapPx}px` }}
        >
          {BROCHURE_PAGES.map((page, index) => (
            <BrochurePageImage
              key={page.id}
              page={page}
              priority={index === 0}
              eager={index <= 1}
            />
          ))}
        </div>
      </main>
    </div>
  );
}
