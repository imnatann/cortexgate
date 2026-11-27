import * as seo from "@/lib/seo";
import Link from "next/link";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import styles from "./contact.module.css";

export const metadata = seo.pageMetadata({
  title: "Contact support, security and press",
  description:
    "Reach CortexGate about billing, account access, security disclosure or press. Each topic has one address.",
  path: "/contact",
});

const CHANNELS = [
  {
    id: "support",
    title: "Billing and account",
    address: "support@cortexgate.ai",
    body: "Include the account email, the request id from the response headers, and the ledger line you are querying. Access problems need the key prefix only, never the full key.",
  },
  {
    id: "security",
    title: "Security disclosure",
    address: "security@cortexgate.ai",
    body: "Include the affected endpoint, the steps to reproduce, and the impact you observed. Read the disclosure policy before sending anything sensitive.",
  },
  {
    id: "press",
    title: "Press",
    address: "press@cortexgate.ai",
    body: "Include your outlet, your deadline, and the specific figure or claim you need confirmed. Figures in the console are illustrative, so cite the build, not the number.",
  },
];

export default function ContactPage() {
  return (
    <>
      <SiteHeader active="/contact" />

      <main id="main">
        <div className="container">
          <div className={styles.doc}>
            <header className="section">
              <div className="stack">
                <span className="eyebrow">Contact</span>
                <h1 className="h1 lp-hero-title">Contact CortexGate</h1>
                <p className="lede">
                  Support, security disclosure and press each have one address. For anything
                  about the pooled capacity itself, start with the docs and the status page
                  before writing.
                </p>
              </div>
            </header>

            <p className={styles.note}>
              There is no form on this page. Write to the address that matches your request and
              include the account, request id or endpoint it concerns.
            </p>

            <div className={styles.channels}>
              {CHANNELS.map((channel) => (
                <section className={`card ${styles.channel}`} key={channel.id}>
                  <h2 className="h3">{channel.title}</h2>
                  <a className={styles.mail} href={`mailto:${channel.address}`}>
                    {channel.address}
                  </a>
                  <p>{channel.body}</p>
                  {channel.id === "security" && (
                    <div className="row">
                      <a href="/.well-known/security.txt" className="btn btn-outline">
                        security.txt
                      </a>
                      <Link href="/status" className="btn btn-outline">
                        Status
                      </Link>
                    </div>
                  )}
                </section>
              ))}
            </div>
          </div>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
