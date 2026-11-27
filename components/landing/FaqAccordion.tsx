"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { faqs } from "@/lib/data";
import { ChevronDownIcon } from "@/components/ui/icons";

const firstOpen = faqs.find((item) => item.defaultOpen)?.id ?? faqs[0].id;

export default function FaqAccordion() {
  const [openId, setOpenId] = useState<string>(firstOpen);
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next = index;
    if (event.key === "ArrowDown") next = (index + 1) % faqs.length;
    else if (event.key === "ArrowUp") next = (index - 1 + faqs.length) % faqs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = faqs.length - 1;
    else return;

    event.preventDefault();
    buttons.current[next]?.focus();
  }

  return (
    <div className="lp-faq">
      {faqs.map((item, index) => {
        const open = item.id === openId;
        return (
          <div className="lp-faq-item" key={item.id}>
            <h3 className="lp-faq-heading">
              <button
                ref={(node) => {
                  buttons.current[index] = node;
                }}
                type="button"
                className="lp-faq-q"
                id={`faq-q-${item.id}`}
                aria-expanded={open}
                aria-controls={`faq-a-${item.id}`}
                onClick={() => setOpenId(open ? "" : item.id)}
                onKeyDown={(event) => handleKeyDown(event, index)}
              >
                <span>{item.question}</span>
                <ChevronDownIcon size={18} />
              </button>
            </h3>
            <div
              className="lp-faq-a"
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
