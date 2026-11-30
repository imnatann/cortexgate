import type { ReactNode } from "react";
import { classNames } from "@/lib/format";

type NoticeTone = "info" | "success" | "warn";

interface InlineNoticeProps {
  tone?: NoticeTone;
  title: string;
  children?: ReactNode;
  className?: string;
}

const GLYPHS: Record<NoticeTone, ReactNode> = {
  info: (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <circle cx="8" cy="8" r="6" />
      <path d="M8 7.2v4M8 5.1v.9" strokeLinecap="round" />
    </svg>
  ),
  success: (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <circle cx="8" cy="8" r="6" />
      <path d="M5.4 8.3 7.2 10l3.4-3.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  warn: (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d="M8 2.6 14.2 13H1.8L8 2.6Z" strokeLinejoin="round" />
      <path d="M8 6.4v3.1M8 11.3v.6" strokeLinecap="round" />
    </svg>
  ),
};

export default function InlineNotice({
  tone = "info",
  title,
  children,
  className,
}: InlineNoticeProps) {
  return (
    <div
      className={classNames("cg-notice", className)}
      data-tone={tone}
      role={tone === "success" ? "status" : undefined}
    >
      <style>{`
.cg-notice {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid color-mix(in srgb, currentColor 22%, transparent);
  border-radius: var(--radius-inner);
  font-family: var(--font-sans), system-ui, sans-serif;
  font-size: 12.5px;
  line-height: 1.5;
}
.cg-notice[data-tone="info"] { background: var(--info-bg); color: var(--info-fg); }
.cg-notice[data-tone="success"] { background: var(--success-bg); color: var(--success-fg); }
.cg-notice[data-tone="warn"] { background: var(--warn-bg); color: var(--warn-fg); }
.cg-notice__icon {
  display: inline-flex;
  flex: 0 0 auto;
  margin-top: 2px;
  color: inherit;
}
.cg-notice__text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.cg-notice__title {
  font-size: 13px;
  font-weight: 600;
  line-height: 1.4;
  color: inherit;
}
.cg-notice__body { color: var(--fg-secondary); }
`}</style>
      <span className="cg-notice__icon" aria-hidden="true">
        {GLYPHS[tone]}
      </span>
      <span className="cg-notice__text">
        <span className="cg-notice__title">{title}</span>
        {children ? <span className="cg-notice__body">{children}</span> : null}
      </span>
    </div>
  );
}
