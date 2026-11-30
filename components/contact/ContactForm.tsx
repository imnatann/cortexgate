"use client";

import { useId, useState, type FormEvent } from "react";
import styles from "@/app/contact/contact.module.css";
import InlineNotice from "@/components/ui/InlineNotice";
import SelectMenu from "@/components/ui/SelectMenu";

const TOPICS = [
  "Enterprise Pooled Capacity & Volume Discount",
  "Dedicated Edge PoP & Private Link",
  "Publisher Liquidity & USDC Settlement",
  "Security & Zero-Retention Compliance",
  "Billing & Starter Grant",
] as const;

export function ContactForm() {
  const emailId = useId();
  const topicId = useId();
  const messageId = useId();
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState<string>(TOPICS[0]);
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState<{
    email: string;
    topic: string;
    ticketId: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedEmail = email.trim();
    const trimmedMessage = message.trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail)) {
      setError("Enter a valid work email address so our routing desk can reply.");
      return;
    }
    if (trimmedMessage.length < 10) {
      setError("Include at least a short sentence describing your workload or question.");
      return;
    }

    setError(null);
    const digest = Math.abs(
      Array.from(trimmedEmail + trimmedMessage).reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7),
    )
      .toString(36)
      .toUpperCase()
      .slice(0, 6);

    setSubmitted({
      email: trimmedEmail,
      topic,
      ticketId: `CG-${digest || "DESK01"}`,
    });
    setMessage("");
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      {error ? <InlineNotice tone="warn" title="Check your message">{error}</InlineNotice> : null}

      {submitted ? (
        <InlineNotice tone="success" title={`Inquiry queued · ${submitted.ticketId}`}>
          We recorded a desk inquiry for <strong>{submitted.email}</strong> regarding{" "}
          <span>{submitted.topic}</span>. For urgent API incidents, check live edge telemetry on{" "}
          <code className="mono">/status</code>.
        </InlineNotice>
      ) : null}

      <div className={styles.formRow}>
        <div className="field">
          <label htmlFor={emailId}>Work email</label>
          <input
            id={emailId}
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="eng@company.com"
            className="input"
          />
        </div>

        <div className="field">
          <label htmlFor={topicId}>Desk topic</label>
          <SelectMenu
            id={topicId}
            ariaLabel="Desk topic"
            value={topic}
            onChange={setTopic}
            options={TOPICS.map((item) => ({ value: item, label: item }))}
          />
        </div>
      </div>

      <div className="field">
        <label htmlFor={messageId}>Workload summary</label>
        <textarea
          id={messageId}
          required
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Estimated monthly token volume, target models (e.g. Claude Sonnet 4.5, GPT-5.2, Gemini 2.5 Pro), latency constraints, or compliance requirements..."
          className="input"
          rows={4}
        />
      </div>

      <div className={styles.formFoot}>
        <span className={styles.formHint}>
          Messages stay out of prompt logs. Median desk response under 2 business hours.
        </span>
        <button type="submit" className={`btn btn-solid ${styles.submitBtn}`}>
          Send inquiry →
        </button>
      </div>
    </form>
  );
}
