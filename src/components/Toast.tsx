export function Toast({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      role="status"
      className="fixed bottom-gutter-lg left-1/2 -translate-x-1/2 z-[60] px-gutter-lg py-gutter-sm rounded-full bg-dark-surface-container-highest/95 backdrop-blur-xl border border-dark-outline-variant text-dark-primary font-label text-label-md shadow-2xl whitespace-nowrap"
    >
      {message}
    </div>
  );
}
