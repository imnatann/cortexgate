import type { CSSProperties, ReactNode } from "react";

type CodeLanguage = "ts" | "python" | "go" | "bash" | "json";

interface CodeBlockProps {
  code: string;
  language: CodeLanguage;
  filename?: string;
}

type TokenType = "keyword" | "string" | "comment" | "number" | "property" | "punct";

interface Token {
  text: string;
  type: TokenType | "plain";
}

interface Rule {
  type: TokenType;
  source: string;
}

const KEYWORDS: Record<CodeLanguage, string[]> = {
  ts: [
    "const", "let", "var", "function", "return", "if", "else", "for", "while", "import", "from",
    "export", "default", "async", "await", "type", "interface", "new", "class", "extends",
    "implements", "try", "catch", "finally", "throw", "switch", "case", "break", "continue", "of",
    "in", "as", "satisfies", "readonly", "enum", "public", "private", "static", "void", "null",
    "undefined", "true", "false", "this", "super", "yield", "typeof", "instanceof",
  ],
  python: [
    "def", "return", "if", "elif", "else", "for", "while", "import", "from", "as", "class",
    "with", "try", "except", "finally", "raise", "lambda", "pass", "break", "continue", "and",
    "or", "not", "in", "is", "None", "True", "False", "async", "await", "yield", "global",
    "nonlocal", "assert", "del", "print",
  ],
  go: [
    "package", "import", "func", "return", "if", "else", "for", "range", "switch", "case",
    "default", "type", "struct", "interface", "map", "chan", "go", "defer", "select", "var",
    "const", "nil", "true", "false", "break", "continue", "fallthrough", "goto", "make", "append",
  ],
  bash: [
    "if", "then", "else", "elif", "fi", "for", "while", "do", "done", "case", "esac", "function",
    "return", "export", "local", "echo", "cd", "set", "source", "exit", "in", "curl",
  ],
  json: ["true", "false", "null"],
};

const STRING_DOUBLE = String.raw`"(?:[^"\\\n]|\\.)*"`;
const STRING_SINGLE = String.raw`'(?:[^'\\\n]|\\.)*'`;
const STRING_BACKTICK = "`(?:[^`\\\\]|\\\\.)*`";
const NUMBER = String.raw`\b\d[\d_]*(?:\.\d+)?\b`;
const PUNCT = String.raw`[{}[\]();,.:=+\-*/<>!&|?%^~]`;

function rulesFor(language: CodeLanguage): Rule[] {
  const rules: Rule[] = [];

  if (language === "json") {
    rules.push({ type: "property", source: String.raw`${STRING_DOUBLE}(?=\s*:)` });
  } else if (language === "python" || language === "bash") {
    rules.push({ type: "comment", source: String.raw`#[^\n]*` });
  } else {
    rules.push({ type: "comment", source: String.raw`\/\/[^\n]*` });
    rules.push({ type: "comment", source: String.raw`\/\*[\s\S]*?\*\/` });
  }

  if (language === "python") {
    rules.push({ type: "string", source: String.raw`"""[\s\S]*?"""` });
    rules.push({ type: "string", source: String.raw`'''[\s\S]*?'''` });
  }

  rules.push({ type: "string", source: STRING_DOUBLE });
  rules.push({ type: "string", source: STRING_SINGLE });
  rules.push({ type: "string", source: STRING_BACKTICK });
  rules.push({ type: "number", source: NUMBER });
  rules.push({
    type: "keyword",
    source: String.raw`\b(?:${KEYWORDS[language].join("|")})\b`,
  });

  if (language === "ts") {
    rules.push({ type: "property", source: String.raw`\b[A-Za-z_$][\w$]*(?=\s*:)` });
  }

  rules.push({ type: "punct", source: PUNCT });
  return rules;
}

interface Compiled {
  pattern: RegExp;
  types: TokenType[];
}

/** Compiled once per language. Each rule contributes exactly one capture group. */
const COMPILED: Record<CodeLanguage, Compiled> = {
  ts: compile("ts"),
  python: compile("python"),
  go: compile("go"),
  bash: compile("bash"),
  json: compile("json"),
};

function compile(language: CodeLanguage): Compiled {
  const rules = rulesFor(language);
  return {
    pattern: new RegExp(rules.map((rule) => `(${rule.source})`).join("|"), "g"),
    types: rules.map((rule) => rule.type),
  };
}

/**
 * Deterministic regex tokenizer. Each match advances the cursor, so the same
 * source always yields the same token list, and no input reaches the DOM as
 * markup: tokens render as React text nodes inside spans.
 */
function tokenize(code: string, language: CodeLanguage): Token[] {
  const { pattern, types } = COMPILED[language];
  const tokens: Token[] = [];
  let cursor = 0;

  pattern.lastIndex = 0;
  let match = pattern.exec(code);
  while (match) {
    if (match.index > cursor) {
      tokens.push({ text: code.slice(cursor, match.index), type: "plain" });
    }
    let groupIndex = -1;
    for (let index = 1; index < match.length; index += 1) {
      if (match[index] !== undefined) {
        groupIndex = index - 1;
        break;
      }
    }
    tokens.push({ text: match[0], type: types[groupIndex] ?? "plain" });
    cursor = match.index + match[0].length;
    match = pattern.exec(code);
  }

  if (cursor < code.length) {
    tokens.push({ text: code.slice(cursor), type: "plain" });
  }

  return tokens;
}

const COLORS: Record<TokenType | "plain", string> = {
  keyword: "var(--syntax-keyword)",
  string: "var(--syntax-string)",
  number: "var(--syntax-number)",
  comment: "var(--syntax-comment)",
  property: "var(--ink-primary)",
  punct: "var(--ink-secondary)",
  plain: "var(--ink-primary)",
};

const SHELL: CSSProperties = {
  border: "1px solid var(--border-default)",
  borderRadius: "var(--radius-inner)",
  background: "var(--surface-code)",
  overflow: "hidden",
};

const FILENAME: CSSProperties = {
  padding: "5px 12px",
  borderBottom: "1px solid var(--border-default)",
  background: "var(--bg-surface)",
  fontFamily: "var(--font-mono), ui-monospace, monospace",
  fontSize: "12px",
  fontWeight: 500,
  letterSpacing: "0.06em",
  textTransform: "uppercase",
  color: "var(--ink-muted)",
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
};

const PRE: CSSProperties = {
  margin: 0,
  padding: "10px 12px",
  overflowX: "auto",
  fontFamily: "var(--font-mono), ui-monospace, monospace",
  fontSize: "12px",
  lineHeight: 1.6,
  color: "var(--ink-primary)",
  whiteSpace: "pre",
  tabSize: 2,
};

export function CodeBlock({ code, language, filename }: CodeBlockProps) {
  const tokens = tokenize(code, language);

  const body: ReactNode = tokens.map((token, index) => {
    if (token.type === "plain") return token.text;
    const style: CSSProperties = {
      color: COLORS[token.type],
      fontStyle: token.type === "comment" ? "italic" : undefined,
    };
    return (
      <span key={index} style={style}>
        {token.text}
      </span>
    );
  });

  return (
    <div style={SHELL}>
      {filename ? <div style={FILENAME}>{filename}</div> : null}
      <pre
        style={PRE}
        tabIndex={0}
        aria-label={`${language} code${filename ? ` from ${filename}` : ""}`}
      >
        <code>{body}</code>
      </pre>
    </div>
  );
}

export default CodeBlock;
