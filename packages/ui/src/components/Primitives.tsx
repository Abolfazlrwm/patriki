import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../cx.js';

export function Card({ className, ...props }: HTMLAttributes<HTMLElement>) {
  return (
    <section
      className={cx('pavilion-card rounded-ui border border-border bg-surface p-5', className)}
      {...props}
    />
  );
}

export function Badge({ className, ...props }: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cx(
        'inline-flex items-center rounded-full bg-surface-raised px-3 py-1 text-sm text-muted-foreground',
        className,
      )}
      {...props}
    />
  );
}

/** Content for screen readers only. */
export function VisuallyHidden({ children }: { readonly children: ReactNode }) {
  return <span className="sr-only">{children}</span>;
}

/** Polite announcements (moves, results) for screen readers. */
export function LiveRegion({ message }: { readonly message: string }) {
  return (
    <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
      {message}
    </div>
  );
}

export function Spinner({ label }: { readonly label: string }) {
  return (
    <span role="status" className="inline-flex items-center gap-2 text-muted-foreground">
      <span className="pavilion-spinner" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      {label}
    </span>
  );
}
