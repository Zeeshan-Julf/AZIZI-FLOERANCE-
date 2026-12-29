import { useEffect, useRef, useState } from 'react';
import type { BrochurePage } from '../data/brochurePages';

interface BrochurePageImageProps {
  page: BrochurePage;
  priority: boolean;
  eager: boolean;
}

export function BrochurePageImage({
  page,
  priority,
  eager,
}: BrochurePageImageProps) {
  const containerRef = useRef<HTMLElement | null>(null);
  const [shouldPreload, setShouldPreload] = useState(eager);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    if (shouldPreload) {
      return;
    }

    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setShouldPreload(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setShouldPreload(true);
            observer.disconnect();
            break;
          }
        }
      },
      { rootMargin: '1200px 0px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [shouldPreload]);

  return (
    <section
      ref={containerRef}
      id={page.id}
      style={{ aspectRatio: `${page.width} / ${page.height}` }}
      className={`relative w-full bg-[#F4F5F4] ${
        page.isStudioPlan ? 'scroll-mt-[72px] md:scroll-mt-[84px]' : ''
      }`}
    >
      {!hasError ? (
        <img
          src={page.src}
          alt={page.alt}
          width={page.width}
          height={page.height}
          loading={shouldPreload ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'auto'}
          decoding={priority ? 'sync' : 'async'}
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setHasError(true)}
          className="block h-auto w-full select-auto"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-[#012A18] px-6 text-center text-[#F5D160]">
          <p className="text-sm sm:text-base font-medium">
            {page.alt}
          </p>
        </div>
      )}
    </section>
  );
}
