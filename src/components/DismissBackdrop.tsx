import { useEffect, useRef } from 'react';

interface DismissBackdropProps {
  onDismiss: () => void;
  className?: string;
  label?: string;
}

/**
 * Full-area transparent scrim that absorbs the first tap/click/pen-tap outside
 * an open popup, dismissing the popup cleanly without leaking pointer or click
 * events to canvases or controls underneath.
 */
export function DismissBackdrop({
  onDismiss,
  className = 'fixed inset-0 z-[35]',
  label = 'Dismiss popup',
}: DismissBackdropProps) {
  const timerRef = useRef<number | null>(null);
  const dismissedRef = useRef(false);

  useEffect(() => {
    dismissedRef.current = false;
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  const triggerDismiss = () => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    onDismiss();
  };

  return (
    <div
      aria-label={label}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onTouchStart={(e) => {
        e.stopPropagation();
      }}
      onTouchEnd={(e) => {
        e.stopPropagation();
      }}
      onPointerUp={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (timerRef.current !== null) window.clearTimeout(timerRef.current);
        // Wait one brief tick so any delayed synthetic click lands on this scrim
        // instead of elements beneath it, and still closes if click is suppressed.
        timerRef.current = window.setTimeout(triggerDismiss, 50);
      }}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        triggerDismiss();
      }}
      className={`${className} bg-transparent touch-none select-none`}
    />
  );
}
