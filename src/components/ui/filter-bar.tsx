import type { ReactNode } from "react";

export function FilterBar({
  title,
  description,
  actions,
  children,
  className = "",
  contentClassName = "grid gap-3 md:grid-cols-2 xl:grid-cols-4 items-start",
}: {
  title?: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
}) {
  return (
    <section className={`app-surface px-3.5 py-3 sm:px-4 lg:px-5 ${className}`}>
      {(title || description || actions) ? (
        <div className="mb-2.5 flex flex-col gap-1.5 sm:flex-row sm:items-start sm:justify-between lg:gap-2.5">
          <div className="min-w-0">
            {title ? (
              <h3
                className="ui-section-heading font-semibold tracking-tight"
                style={{ color: "var(--foreground)", fontSize: "var(--text-section-title)" }}
              >
                {title}
              </h3>
            ) : null}
            {description ? (
              <p className="ui-caption mt-0.5">{description}</p>
            ) : null}
          </div>
          {actions ? <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">{actions}</div> : null}
        </div>
      ) : null}
      <div className={`[&_input:not([type=checkbox]):not([type=radio])]:px-3.5 [&_input:not([type=checkbox]):not([type=radio])]:py-2.5 [&_select]:px-3.5 [&_select]:py-2.5 ${contentClassName}`}>
        {children}
      </div>
    </section>
  );
}
