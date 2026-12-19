export function AmbientBackdrop({ variant = 'library' }: { variant?: 'library' | 'editor' }) {
  if (variant === 'editor') {
    return (
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-20 left-1/4 w-96 h-96 rounded-full bg-dark-secondary-container/25 blur-3xl" />
        <div className="absolute bottom-0 right-1/5 w-96 h-96 rounded-full bg-dark-secondary/10 blur-3xl" />
      </div>
    );
  }
  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      <div className="absolute -top-24 -left-24 w-96 h-96 rounded-full bg-dark-secondary-container/30 blur-3xl" />
      <div className="absolute bottom-12 right-12 w-96 h-96 rounded-full bg-dark-secondary/10 blur-3xl" />
    </div>
  );
}
