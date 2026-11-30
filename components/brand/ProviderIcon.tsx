/**
 * Brand SVG icons for frontier LLM providers (Anthropic, OpenAI, Gemini, DeepSeek,
 * Mistral, Meta Llama, xAI Grok, Qwen/other), matching the Aurora Paper blueprint.
 */

export function ProviderIcon({
  provider,
  size = 16,
  className,
}: {
  provider: string;
  size?: number;
  className?: string;
}) {
  const key = provider.toLowerCase();

  if (key.includes("openai") || key === "gpt" || key === "oi" || key === "codex") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="currentColor"
        className={className}
        aria-hidden="true"
      >
        <path d="M22.28 9.82a5.98 5.98 0 0 0-.52-4.91 6.05 6.05 0 0 0-6.51-2.9A6.07 6.07 0 0 0 4.98 4.18a5.98 5.98 0 0 0-4 2.9 6.05 6.05 0 0 0 .74 7.1 5.98 5.98 0 0 0 .51 4.91 6.05 6.05 0 0 0 6.52 2.9A5.98 5.98 0 0 0 13.26 24a6.06 6.06 0 0 0 5.77-4.2 5.99 5.99 0 0 0 4-2.9 6.06 6.06 0 0 0-.75-7.08zM13.26 22.43a4.48 4.48 0 0 1-2.88-1.04l.14-.08 4.78-2.76a.8.8 0 0 0 .39-.68v-6.74l2.02 1.17a.07.07 0 0 1 .04.05v5.58a4.5 4.5 0 0 1-4.49 4.5zm-9.66-4.13a4.47 4.47 0 0 1-.54-3.01l.14.08 4.78 2.76a.77.77 0 0 0 .78 0l5.84-3.37v2.33a.08.08 0 0 1-.03.06l-4.84 2.79a4.5 4.5 0 0 1-6.13-1.64zM2.34 7.9a4.49 4.49 0 0 1 2.37-1.97V11.6a.77.77 0 0 0 .39.68l5.81 3.35-2.02 1.17a.08.08 0 0 1-.07 0l-4.83-2.79A4.5 4.5 0 0 1 2.34 7.9zm16.6 3.86-5.84-3.37 2.02-1.16a.08.08 0 0 1 .07 0l4.83 2.79a4.49 4.49 0 0 1-.68 8.1v-5.68a.79.79 0 0 0-.4-.68zm2.01-3.02-.14-.09-4.77-2.78a.78.78 0 0 0-.79 0L9.41 9.23V6.9a.07.07 0 0 1 .03-.06l4.83-2.79a4.5 4.5 0 0 1 6.68 4.69zM8.31 12.86l-2.02-1.16a.08.08 0 0 1-.04-.06V6.07a4.5 4.5 0 0 1 7.38-3.45l-.14.08-4.78 2.76a.8.8 0 0 0-.4.68v6.72zm1.1-2.37 2.6-1.5 2.6 1.5v3l-2.6 1.5-2.6-1.5v-3z" />
      </svg>
    );
  }

  if (key.includes("anthropic") || key.includes("claude")) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="#D97757"
        className={className}
        aria-hidden="true"
      >
        <path d="M12 1.8l1.2 6.8 4.4-5.3-2.3 6.5 6.3-2.6-5.2 4.5 6.8 1.1-6.8 1.2 5.3 4.4-6.5-2.3 2.6 6.3-4.5-5.2-1.1 6.8-1.2-6.8-4.4 5.3 2.3-6.5-6.3 2.6 5.2-4.5-6.8-1.1 6.8-1.2-5.3-4.4 6.5 2.3-2.6-6.3 4.5 5.2L12 1.8z" />
      </svg>
    );
  }

  if (key.includes("gemini") || key.includes("google")) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <path
          d="M12 1.5C12.55 7.45 16.55 11.45 22.5 12C16.55 12.55 12.55 16.55 12 22.5C11.45 16.55 7.45 12.55 1.5 12C7.45 11.45 11.45 7.45 12 1.5Z"
          fill="#3B82F6"
        />
      </svg>
    );
  }

  if (key.includes("deepseek")) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <path
          d="M19.8 9.2c-.7-1.6-2.4-2.7-4.5-2.7-1.9 0-3.4.8-4.4 2-.6-.9-1.8-1.5-3.1-1.5-1.5 0-2.8.8-3.5 2-.8-.3-1.7-.2-2.3.3.5.7.7 1.6.5 2.6-.3 1.4.3 2.9 1.6 3.7 1.7 1.1 4.2 1.8 7.3 1.8 4.8 0 8.5-2.3 9.3-5.6.2-.9-.1-1.9-.9-2.6z"
          fill="#4D6BFE"
        />
        <circle cx="15.2" cy="10.4" r="1.15" fill="#FFFFFF" />
      </svg>
    );
  }

  if (key.includes("mistral")) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <rect x="3" y="4" width="4" height="4" fill="#F59E0B" />
        <rect x="17" y="4" width="4" height="4" fill="#F59E0B" />
        <rect x="3" y="9" width="8" height="4" fill="#EA580C" />
        <rect x="13" y="9" width="8" height="4" fill="#EA580C" />
        <rect x="3" y="14" width="18" height="4" fill="#DC2626" />
      </svg>
    );
  }

  if (key.includes("llama") || key.includes("meta")) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <path
          d="M5.5 15.5c0-3.8 2.4-7 4.8-7 2.1 0 3.2 2.2 4.2 4 1-1.8 2.1-4 4.2-4 2.4 0 3.8 3.2 3.8 7 0 2.5-1.4 3.8-3 3.8-1.9 0-3.3-2-4.8-4.5-1.5 2.5-2.9 4.5-4.8 4.5-2.1 0-4.4-1.3-4.4-3.8z"
          stroke="#0668E1"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (key.includes("grok") || key.includes("xai")) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="currentColor"
        className={className}
        aria-hidden="true"
      >
        <path d="M4 4.5h3.4l4.5 6.2 5.1-6.2h2.7l-6.4 7.8L20.2 20h-3.4l-4.9-6.7L6.3 20H3.6l6.9-8.3L4 4.5z" />
      </svg>
    );
  }

  if (key.includes("codebuddy-cn")) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <rect x="3" y="3" width="18" height="18" rx="5" fill="#0284C7" />
        <path
          d="M8.5 9.2L11.8 12l-3.3 2.8M12.8 15h3.2"
          stroke="#FFFFFF"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (key.includes("codebuddy")) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <rect x="3" y="3" width="18" height="18" rx="5" fill="#1B6BFF" />
        <path
          d="M9.5 8.5L6.5 12l3 3.5M14.5 8.5l3 3.5-3 3.5"
          stroke="#FFFFFF"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (key.includes("deepaicode")) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" fill="#059669" />
        <path d="M12 6.8L16.8 12 12 17.2 7.2 12 12 6.8Z" fill="#FFFFFF" />
      </svg>
    );
  }

  if (key.includes("cline")) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <rect x="3" y="3" width="18" height="18" rx="9" fill="#4F46E5" />
        <path
          d="M14.8 9.2a4.3 4.3 0 1 0 0 5.6"
          stroke="#FFFFFF"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (key.includes("nvidia")) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <path
          d="M2.5 12C5 7.5 8.8 5.5 13 5.5C17.2 5.5 20.2 8 21.5 12C20.2 16 17.2 18.5 13 18.5C8.8 18.5 5 16.5 2.5 12Z"
          stroke="#65A30D"
          strokeWidth="2"
        />
        <circle cx="12.5" cy="12" r="2.8" fill="#65A30D" />
      </svg>
    );
  }

  if (key.includes("groq")) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="8" stroke="#E11D48" strokeWidth="2.2" />
        <path d="M12 12h8" stroke="#E11D48" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }

  if (key.includes("together")) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <circle cx="9" cy="12" r="4.5" fill="#0D9488" opacity="0.85" />
        <circle cx="15" cy="12" r="4.5" fill="#0D9488" opacity="0.45" />
      </svg>
    );
  }

  if (key.includes("cohere")) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <circle cx="8" cy="12" r="4" fill="#2F6F4E" />
        <path d="M12 8h5a3 3 0 0 1 0 6h-5V8Z" fill="#2F6F4E" opacity="0.72" />
      </svg>
    );
  }

  if (key.includes("perplexity")) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="#D97706"
        strokeWidth="1.9"
        className={className}
        aria-hidden="true"
      >
        <path d="M12 3v18M4 8l8 4 8-4M4 16l8-4 8 4" strokeLinejoin="round" />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 2.5L20.5 7.4V16.6L12 21.5L3.5 16.6V7.4L12 2.5Z" fill="#615CED" />
    </svg>
  );
}

export default ProviderIcon;
