"use client";

import { useId } from "react";
import SelectMenu from "@/components/ui/SelectMenu";
import { classNames } from "@/lib/format";
import { pageWindow, paginateItems, type PaginationResult } from "@/lib/pagination";
import styles from "./Pagination.module.css";

export { paginateItems, type PaginationResult };

interface PaginationProps {
  page: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  pageSizeOptions?: readonly number[];
  itemLabel?: string;
  className?: string;
}

export default function Pagination({
  page,
  pageSize,
  totalItems,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions,
  itemLabel = "items",
  className,
}: PaginationProps) {
  const selectId = useId();
  const totalPages = Math.max(1, Math.ceil(totalItems / Math.max(1, pageSize)));
  const current = Math.min(totalPages, Math.max(1, page));
  const start = totalItems === 0 ? 0 : (current - 1) * pageSize + 1;
  const end = Math.min(totalItems, current * pageSize);
  const tokens = pageWindow(current, totalPages);

  if (totalItems === 0) return null;

  return (
    <nav
      className={classNames(styles.bar, className)}
      aria-label={`Pagination for ${itemLabel}`}
    >
      <p className={styles.summary} aria-live="polite">
        Showing <span className="mono">{start}</span> to <span className="mono">{end}</span> of{" "}
        <span className="mono">{totalItems}</span> {itemLabel}
      </p>

      <div className={styles.controls}>
        {onPageSizeChange && pageSizeOptions && pageSizeOptions.length > 1 ? (
          <div className={styles.sizeWrap}>
            <label htmlFor={selectId} className={styles.sizeLabel}>
              Rows
            </label>
            <SelectMenu
              id={selectId}
              ariaLabel="Rows per page"
              size="sm"
              align="end"
              minMenuWidth={84}
              className={styles.sizeSelect}
              value={String(pageSize)}
              onChange={(val) => onPageSizeChange(Number(val))}
              options={pageSizeOptions.map((option) => ({
                value: String(option),
                label: String(option),
              }))}
            />
          </div>
        ) : null}

        {totalPages > 1 ? (
          <div className={styles.pages} role="group" aria-label="Page numbers">
            <button
              type="button"
              className={styles.navBtn}
              disabled={current <= 1}
              onClick={() => onPageChange(current - 1)}
              aria-label="Previous page"
            >
              Prev
            </button>

            {tokens.map((entry, idx) =>
              entry === "ellipsis" ? (
                <span key={`e-${idx}`} className={styles.ellipsis} aria-hidden="true">
                  ...
                </span>
              ) : (
                <button
                  key={entry}
                  type="button"
                  className={classNames(styles.pageBtn, entry === current && styles.pageBtnActive)}
                  aria-current={entry === current ? "page" : undefined}
                  aria-label={`Page ${entry}`}
                  onClick={() => onPageChange(entry)}
                >
                  {entry}
                </button>
              ),
            )}

            <button
              type="button"
              className={styles.navBtn}
              disabled={current >= totalPages}
              onClick={() => onPageChange(current + 1)}
              aria-label="Next page"
            >
              Next
            </button>
          </div>
        ) : null}
      </div>
    </nav>
  );
}
