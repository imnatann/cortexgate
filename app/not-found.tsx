import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import styles from "./not-found.module.css";

export const metadata: Metadata = {
  title: "Page not found",
  description: "This route does not exist. Start from the landing page or the API documentation.",
};

const ROUTES = [
  { label: "Landing page", path: "/" },
  { label: "Documentation", path: "/docs" },
  { label: "Model orderbook", path: "/models" },
  { label: "Edge status", path: "/status" },
];

export default function NotFound() {
  return (
    <>
      <SiteHeader />

      <main id="main">
        <div className={`container ${styles.wrap}`}>
          <div className={styles.inner}>
            <div>
              <p className={styles.code} aria-hidden="true">
                404
              </p>
              <h1 className={styles.title}>No handler answers this path.</h1>
              <p className={styles.copy}>
                The address may be mistyped, or the page may have moved. The gateway itself is
                unaffected: requests to{" "}
                <code className="mono">https://api.cortexgate.ai/v1</code> keep working.
              </p>
              <div className={styles.actions}>
                <Link href="/" className="btn btn-solid">
                  Back to the landing page
                </Link>
                <Link href="/docs" className="btn btn-outline">
                  Open documentation
                </Link>
              </div>
            </div>

            <nav className={styles.routes} aria-label="Common destinations">
              <p className={styles.routesTitle}>Common destinations</p>
              <ul className={styles.routeList}>
                {ROUTES.map((route) => (
                  <li key={route.path}>
                    <Link href={route.path}>
                      <span>{route.label}</span>
                      <span className={styles.routePath}>{route.path}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
