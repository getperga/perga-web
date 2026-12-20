import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

const EDGE_WIDTH_PX = 24;
const DIRECTION_THRESHOLD_PX = 8;
const SWIPE_THRESHOLD_PX = 48;

interface Swipe {
  isOpening: boolean;
  distance: number;
}

interface SidebarSwipeOptions {
  anchorRef: RefObject<HTMLElement | null>;
  edge: 'left' | 'right';
  isEnabled?: boolean;
  isOpen: () => boolean;
  onOpenChange: (isOpen: boolean) => void;
}

export const useMobileSidebarSwipe = ({
  anchorRef,
  edge,
  isEnabled = true,
  isOpen,
  onOpenChange,
}: SidebarSwipeOptions) => {
  const [swipe, setSwipe] = useState<Swipe | null>(null);
  const panel = useRef({ isOpen, onOpenChange });

  // keep the active touch listeners across renders while the finger moves
  useLayoutEffect(() => {
    panel.current = { isOpen, onOpenChange };
  }, [isOpen, onOpenChange]);

  useEffect(() => {
    const anchor = anchorRef.current;
    const area = anchor?.closest<HTMLElement>('[data-sidebar-swipe-area]');
    if (!isEnabled || !anchor || !area) {
      return;
    }

    let gesture: AbortController | undefined;

    const reset = () => {
      gesture?.abort();
      gesture = undefined;
      setSwipe(null);
    };

    const start = (event: TouchEvent) => {
      if (gesture) {
        reset();
      }
      if (event.touches.length !== 1 || !(event.target instanceof Element)) {
        return;
      }

      const { clientX: x, clientY: y } = event.touches[0];
      const isOpening = !panel.current.isOpen();
      const edgeDistance = edge === 'left' ? x : window.innerWidth - x;
      if (
        isOpening &&
        (edgeDistance > EDGE_WIDTH_PX ||
          event.target.closest('input, textarea, select, [data-no-sidebar-swipe]'))
      ) {
        return;
      }

      gesture = new AbortController();
      const { signal } = gesture;
      let isDragging = false;
      const getDistance = (touch: Touch) => {
        const fromEdge = edge === 'left' ? touch.clientX - x : x - touch.clientX;
        return isOpening ? fromEdge : -fromEdge;
      };

      const move = (moveEvent: TouchEvent) => {
        const touch = moveEvent.touches[0];
        const distance = getDistance(touch);
        if (!isDragging) {
          const verticalDistance = Math.abs(touch.clientY - y);
          if (Math.max(Math.abs(distance), verticalDistance) < DIRECTION_THRESHOLD_PX) {
            return;
          }
          if (distance <= verticalDistance) {
            reset();
            return;
          }
          isDragging = true;
        }

        if (moveEvent.cancelable) {
          moveEvent.preventDefault();
        }
        setSwipe({ isOpening, distance: Math.max(0, distance) });
      };

      const end = (endEvent: TouchEvent) => {
        reset();
        if (endEvent.touches.length || !endEvent.changedTouches.length) {
          return;
        }

        const touch = endEvent.changedTouches[0];
        const distance = getDistance(touch);
        const shouldToggle =
          distance >= SWIPE_THRESHOLD_PX && distance > Math.abs(touch.clientY - y);
        if (isDragging || shouldToggle) {
          // prevent a swipe over a link or button from activating it
          endEvent.preventDefault();
        }
        if (!shouldToggle) {
          return;
        }
        panel.current.onOpenChange(isOpening);
      };

      // only listen for non-passive moves during a possible sidebar gesture
      area.addEventListener('touchmove', move, { signal, passive: false });
      area.addEventListener('touchend', end, { signal });
      area.addEventListener('touchcancel', reset, { signal });
    };

    area.addEventListener('touchstart', start, { passive: true });
    anchor.addEventListener('close', reset);
    return () => {
      reset();
      area.removeEventListener('touchstart', start);
      anchor.removeEventListener('close', reset);
    };
  }, [anchorRef, edge, isEnabled]);

  if (!swipe || !isEnabled) {
    return { isOpening: false, panelStyle: undefined };
  }

  const { isOpening, distance } = swipe;
  const offset = edge === 'left' ? -distance : distance;
  const openingOffset =
    edge === 'left'
      ? `min(0px, calc(${distance}px - 100%))`
      : `max(0px, calc(100% - ${distance}px))`;

  return {
    isOpening,
    panelStyle: {
      transform: `translateX(${isOpening ? openingOffset : offset + 'px'})`,
      transition: 'none',
    },
  };
};
