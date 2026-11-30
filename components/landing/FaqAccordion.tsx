"use client";

import { useState } from "react";
import { faqs } from "@/lib/data";

export default function FaqAccordion() {
  const [openId, setOpenId] = useState<string>(faqs[0]?.id ?? "");

  return (
    <div className="lp-faq-list">
      {faqs.map((item) => {
        const open = item.id === openId;
        return (
          <div className="lp-faq-item" key={item.id}>
            <button
              type="button"
              className="lp-faq-btn"
              id={`faq-q-${item.id}`}
              aria-expanded={open}
              aria-controls={`faq-a-${item.id}`}
              onClick={() => setOpenId(open ? "" : item.id)}
            >
              <span>{item.question}</span>
              <span className="lp-faq-chev" aria-hidden="true">
                ▾
              </span>
            </button>
            <div
              className="lp-faq-ans"
              id={`faq-a-${item.id}`}
              role="region"
              aria-labelledby={`faq-q-${item.id}`}
              hidden={!open}
            >
              <p>{item.answer}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
