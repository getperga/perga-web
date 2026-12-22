import { useLayoutEffect, useRef, type ReactNode } from 'react';

export const MobileFormattingToolbar = ({ children }: { children: ReactNode }) => {
  const viewportRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<HTMLDivElement>(null);
  const scrollbarRef = useRef<HTMLInputElement>(null);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const controls = controlsRef.current;
    const scrollbar = scrollbarRef.current;
    if (!viewport || !controls || !scrollbar) {
      return;
    }

    const measure = () => {
      const { clientWidth, scrollWidth, scrollLeft } = viewport;
      scrollbar.hidden = !clientWidth || scrollWidth <= clientWidth;
      if (scrollbar.hidden) {
        return;
      }

      const thumbWidth = clientWidth * (clientWidth / scrollWidth);
      scrollbar.style.setProperty('--thumb-width', `${thumbWidth}px`);
      scrollbar.max = String(scrollWidth - clientWidth);
      scrollbar.valueAsNumber = scrollLeft;
    };

    measure();
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(controls);
    return () => {
      observer.disconnect();
    };
  }, []);

  return (
    <div data-no-sidebar-swipe className="relative shrink-0 pb-2.5">
      <div
        ref={viewportRef}
        className="overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        onScroll={(event) => {
          if (scrollbarRef.current) {
            scrollbarRef.current.valueAsNumber = event.currentTarget.scrollLeft;
          }
        }}
      >
        <div
          ref={controlsRef}
          className="flex w-max min-w-full items-center gap-1 *:shrink-0 *:p-2.5"
        >
          {children}
        </div>
      </div>
      <input
        ref={scrollbarRef}
        type="range"
        aria-label="Scroll formatting tools"
        min={0}
        defaultValue={0}
        className="mobile-formatting-scrollbar absolute inset-x-0 -bottom-2.5 h-5 w-full cursor-pointer appearance-none"
        onInput={(event) => {
          if (viewportRef.current) {
            viewportRef.current.scrollLeft = event.currentTarget.valueAsNumber;
          }
        }}
      />
    </div>
  );
};
