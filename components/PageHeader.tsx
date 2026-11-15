import type { ReactNode } from "react";

export const PAGE_HEADING_CLASS = "text-xl sm:text-2xl font-serif text-[#1e1b1e]";
export const PAGE_SUBTITLE_CLASS = "text-gray-500 text-xs sm:text-sm mt-0.5";

interface PageHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  subtitleClassName?: string;
  actions?: ReactNode;
  className?: string;
}

/**
 * Shared page tab header matching the Calendar Dashboard typography
 * (`text-xl sm:text-2xl font-serif text-[#1e1b1e]`) across all user roles.
 */
export function PageHeader({
  title,
  subtitle,
  subtitleClassName = "",
  actions,
  className = "",
}: PageHeaderProps) {
  const titleBlock = (
    <div>
      <h2 className={PAGE_HEADING_CLASS}>{title}</h2>
      {subtitle && (
        <p className={`${PAGE_SUBTITLE_CLASS} ${subtitleClassName}`.trim()}>
          {subtitle}
        </p>
      )}
    </div>
  );

  if (!actions) {
    return className ? <div className={className}>{titleBlock}</div> : titleBlock;
  }

  return (
    <div
      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${className}`.trim()}
    >
      {titleBlock}
      {actions}
    </div>
  );
}
