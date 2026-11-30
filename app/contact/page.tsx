import type { Metadata } from "next";
import Link from "next/link";
import { ContactForm } from "@/components/contact/ContactForm";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SilkCanvas } from "@/components/ui/SilkCanvas";
import styles from "./contact.module.css";

export const metadata: Metadata = {
  title: "Contact · CortexGate",
  description:
    "Reach the CortexGate routing, enterprise capacity, publisher onboarding, or security desk.",
};

const DESK_CHANNELS = [
  {
    eyebrow: "Enterprise & Volume",
    title: "Dedicated Capacity & Custom SLAs",
    desc: "Reserved TPS allocations, private interconnect links, and custom rate tables for high-volume inference teams.",
    email: "enterprise@cortexgate.ai",
  },
  {
    eyebrow: "Publisher Desk",
    title: "Supply Node Onboarding & Payouts",
    desc: "Bind verified seats, connect regional liquidity pools, and configure automated 65% USDC revenue settlement.",
    email: "supply@cortexgate.ai",
  },
  {
    eyebrow: "Security & Trust",
    title: "Zero-Retention Audits & Reports",
    desc: "Coordinated disclosure, SOC 2 Type II packet requests, and edge RAM verification reports.",
    email: "security@cortexgate.ai",
  },
] as const;

export default function ContactPage() {
  return (
    <>
      <SiteHeader active="/contact" />
      <main id="main">
        <section className={`page-header-aura ${styles.hero}`}>
          <SilkCanvas />
          <div className="container">
            <div className={styles.heroInner}>
              <span className={styles.routeCrumb}>Route /Contact · Institutional Desk</span>
              <h1 className={styles.heroTitle}>Talk to the CortexGate desk.</h1>
              <p className={styles.heroLede}>
                Need custom TPS limits, dedicated edge routing, publisher supply onboarding, or
                compliance documentation? Reach the engineering desk directly.
              </p>
            </div>
          </div>
        </section>

        <div className={`container ${styles.bodySection}`}>
          <div className={styles.layout}>
            <section className={`cg-card ${styles.formCard}`} aria-labelledby="contact-form-title">
              <div className={styles.formCardHead}>
                <h2 id="contact-form-title">Direct inquiry</h2>
                <Link href="/status" className="pill">
                  <span className="status-dot" aria-hidden="true" />
                  <span className="mono">Live edge status</span>
                </Link>
              </div>
              <ContactForm />
            </section>

            <aside className={styles.channels} aria-label="Direct desk email addresses">
              {DESK_CHANNELS.map((channel) => (
                <div key={channel.email} className={`cg-card ${styles.channelCard}`}>
                  <span className={styles.channelEyebrow}>{channel.eyebrow}</span>
                  <h2 className={styles.channelTitle}>{channel.title}</h2>
                  <p className={styles.channelDesc}>{channel.desc}</p>
                  <a href={`mailto:${channel.email}`} className={styles.channelEmail}>
                    {channel.email}
                  </a>
                </div>
              ))}
            </aside>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
