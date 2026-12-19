import type { PenType } from '../types';

interface IconProps {
  className?: string;
}

/** Diagonal laser wand emitting a beam onto a glowing target reticle */
export function LaserPointerIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M3.5 20.5L11.2 12.8"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M9.6 11.4L12.6 14.4"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <path
        d="M13 11L17.5 6.5"
        stroke="#FF5C5C"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeDasharray="2.2 2.2"
      />
      <circle cx="19" cy="5" r="2.2" fill="#FF5C5C" />
      <circle cx="19" cy="5" r="4" stroke="#FF5C5C" strokeOpacity="0.45" strokeWidth="1.2" />
    </svg>
  );
}

/** Angled adhesive masking tape strip with serrated cut edges and stripe accent */
export function MaskingTapeIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M4 15.5L6.2 13L5.4 10.2L15.6 5L17.8 7.5L19.6 9.8L9.6 15.2L8.4 18.2L4 15.5Z"
        fill="currentColor"
        fillOpacity="0.16"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M9.5 9.2L12.5 12.8M13 7.4L16 11"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.7"
      />
    </svg>
  );
}

/** Dashed freeform lasso selection loop with pointer cue */
export function LassoSelectIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M11.5 17C6.8 17 3.5 14.3 3.5 10.8C3.5 7 7.1 4.5 12 4.5C16.9 4.5 20.5 7 20.5 10.5C20.5 12.5 19.3 14.2 17.5 15.3"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeDasharray="3 2.6"
      />
      <path
        d="M14.5 13.5L16.2 20.2L17.8 17.6L20.8 16.5L14.5 13.5Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Two-tone angled block eraser with subtle erase surface line */
export function EraserToolIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M7.2 19.5H19.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        opacity="0.55"
      />
      <path
        d="M4.3 14.4L12.7 6C13.6 5.1 15 5.1 15.9 6L19.4 9.5C20.3 10.4 20.3 11.8 19.4 12.7L12.6 19.5H7.2L4.3 16.6C3.6 15.9 3.6 15.1 4.3 14.4Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path
        d="M8.8 9.9L14.6 15.7"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M4.3 14.4L8.8 9.9L14.6 15.7L12.6 19.5H7.2L4.3 16.6C3.6 15.9 3.6 15.1 4.3 14.4Z"
        fill="currentColor"
        fillOpacity="0.22"
      />
    </svg>
  );
}

/** Chisel-tip highlighter marker over bright highlight bar */
export function HighlighterToolIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M4 20H18"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        opacity="0.45"
      />
      <path
        d="M14.8 4.4L19.6 9.2L11.2 17.6L6.4 12.8L14.8 4.4Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M6.4 12.8L4.5 16.8L8.2 17.8L11.2 17.6"
        fill="currentColor"
        fillOpacity="0.3"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Distinct PDF document import icon */
export function PdfImportIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M6.5 3.5H13.5L18.5 8.5V19.2C18.5 20 17.9 20.5 17 20.5H6.5C5.7 20.5 5 19.9 5 19V5C5 4.2 5.7 3.5 6.5 3.5Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path d="M13.5 3.5V8.5H18.5" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
      <path
        d="M11.8 17V11.2M11.8 11.2L9.4 13.5M11.8 11.2L14.2 13.5"
        stroke="#8EA8FF"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Nib-aware pen icon matching Fountain, Calligraphy, Fine Pen, Pencil, or Brush */
export function PenStyleIcon({ penType, className = 'w-4 h-4' }: { penType: PenType; className?: string }) {
  if (penType === 'brush') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M18.8 3.8C19.6 4.6 19.6 5.9 18.8 6.7L11.2 14.3L9.7 12.8L17.3 5.2C17.8 4.7 18.3 3.3 18.8 3.8Z"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path
          d="M9.7 12.8C7.6 13.1 6.2 14.5 5.9 16.4C5.7 17.6 4.8 18.6 3.7 19C5.9 20.1 8.8 19.6 10.3 17.9C11.1 17 11.5 15.6 11.2 14.3"
          fill="currentColor"
          fillOpacity="0.25"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (penType === 'calligraphy') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M14.5 4.2L19.8 9.5L9.5 19.8L4.2 14.5L14.5 4.2Z"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path d="M4.2 14.5L3.2 20.8L9.5 19.8" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
        <path d="M12 6.7L17.3 12" stroke="currentColor" strokeWidth="1.6" />
      </svg>
    );
  }
  if (penType === 'pencil') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M16.5 4.5L19.5 7.5L8.2 18.8L4.2 19.8L5.2 15.8L16.5 4.5Z"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path d="M14 7L17 10" stroke="currentColor" strokeWidth="1.6" />
      </svg>
    );
  }
  // Fountain / Fineliner
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M12 3.5L18 11.2L14.8 18.5H9.2L6 11.2L12 3.5Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path d="M12 3.5V11.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="12" cy="12.2" r="1.3" fill="currentColor" />
      <path d="M8.5 20.5H15.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  );
}

/** Intuitive Text Color icon: letter 'A' over a solid color bar */
export function TextColorBarIcon({ color }: { color: string }) {
  return (
    <span className="inline-flex flex-col items-center justify-center leading-none">
      <span className="font-label text-[12px] font-bold leading-none">A</span>
      <span
        className="w-3.5 h-1 rounded-full mt-0.5 border border-black/15"
        style={{ backgroundColor: color }}
        aria-hidden="true"
      />
    </span>
  );
}
