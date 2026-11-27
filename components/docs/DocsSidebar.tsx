"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { docsNav } from "@/lib/data";
import { ChevronDownIcon } from "@/components/ui/icons";
import { classNames } from "@/lib/format";
import styles from "@/app/docs/docs.module.css";

const SECTION_IDS = docsNav.flatMap((group) =>
  group.items.map((item) => item.href.split("#")[1] ?? "").filter(Boolean),
);

export default function DocsSidebar() {
  const [active, setActive] = useState<string>(SECTION_IDS[0] ?? "");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const targets = SECTION_IDS.map((id) => document.getElementById(id)).filter(
      (node): node is HTMLElement => node !== null,
    );
    if (targets.length === 0) return;

    const visible = new Map<string, number>();

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            visible.set(entry.target.id, entry.boundingClientRect.top);
          } else {
            visible.delete(entry.target.id);
          }
        }

        if (visible.size > 0) {
          const nearest = [...visible.entries()].sort((a, b) => a[1] - b[1])[0];
          if (nearest) setActive(nearest[0]);
          return;
        }

        const passed = targets
          .filter((node) => node.getBoundingClientRect().top < 120)
          .pop();
        if (passed) setActive(passed.id);
      },
      { rootMargin: "-96px 0px -55% 0px", threshold: [0, 1] },
    );

    targets.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, []);

  return (
    <div className={styles.sidebar}>
      <button
        type="button"
        className={styles.sidebarToggle}
        aria-expanded={open}
        aria-controls="docs-nav-list"
        onClick={() => setOpen((current) => !current)}
      >
        <span>Contents</span>
        <span className={styles.sidebarToggleMeta}>
          <span className="mono">{docsNav.length} groups</span>
          <ChevronDownIcon size={14} />
        </span>
      </button>

      <nav
        id="docs-nav-list"
        className={styles.sidebarNav}
        data-open={open ? "true" : "false"}
        aria-label="Documentation sections"
      >
        {docsNav.map((group) => (
          <div className={styles.sidebarGroup} key={group.title}>
            <p className={styles.sidebarGroupTitle}>{group.title}</p>
            <ul className={styles.sidebarList}>
              {group.items.map((item) => {
                const id = item.href.split("#")[1] ?? "";
                const isActive = active === id;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={classNames(
                        styles.sidebarLink,
                        item.mono ? "mono" : undefined,
                      )}
                      aria-current={isActive ? "location" : undefined}
                      onClick={() => setOpen(false)}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  );
}
