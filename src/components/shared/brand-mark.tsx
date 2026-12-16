import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs",
        className,
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="size-4.5" fill="none" stroke="currentColor" strokeWidth="1.7">
        <path d="M7 18L12 5l5 13" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M9.2 13.5h5.6" strokeLinecap="round" />
        <circle cx="12" cy="4.5" r="0.8" fill="currentColor" stroke="none" />
      </svg>
    </span>
  );
}
