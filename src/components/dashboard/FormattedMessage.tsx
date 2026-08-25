"use client";

import { useState } from "react";
import { CheckIcon, CopyIcon } from "./icons";

interface FormattedMessageProps {
  text: string;
}

function copyToClipboard(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text).catch(() => copyViaExecCommand(text));
  }
  return copyViaExecCommand(text);
}

function copyViaExecCommand(text: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "-1000px";
    document.body.appendChild(textarea);
    textarea.select();
    const succeeded = document.execCommand("copy");
    document.body.removeChild(textarea);
    if (succeeded) {
      resolve();
    } else {
      reject(new Error("execCommand copy failed"));
    }
  });
}

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);

  function handleCopy() {
    copyToClipboard(code)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      })
      .catch(() => {});
  }

  const langLabel = language.trim() || "code";

  return (
    <div className="code-block-container">
      <div className="code-block-header">
        <span className="code-lang-label">{langLabel}</span>
        <button
          type="button"
          className="code-copy-btn"
          onClick={handleCopy}
          aria-label="Copy code snippet"
          title="Copy code to clipboard"
        >
          {copied ? (
            <>
              <CheckIcon size={12} />
              <span>Copied!</span>
            </>
          ) : (
            <>
              <CopyIcon size={12} />
              <span>Copy code</span>
            </>
          )}
        </button>
      </div>
      <pre className="code-block-content">
        <code>{highlightSyntax(code, langLabel)}</code>
      </pre>
    </div>
  );
}

// Basic regex-based syntax highlighter for common programming tokens
function highlightSyntax(code: string, lang: string): React.ReactNode[] {
  const lines = code.split("\n");
  return lines.map((line, lineIdx) => {
    const tokens = tokenizeLine(line, lang);
    return (
      <div key={lineIdx} className="code-line">
        {tokens.map((token, tokenIdx) => (
          <span key={tokenIdx} className={token.type ? `syn-${token.type}` : undefined}>
            {token.text}
          </span>
        ))}
      </div>
    );
  });
}

interface Token {
  text: string;
  type?: "keyword" | "string" | "comment" | "number" | "function" | "operator";
}

function tokenizeLine(line: string, lang: string): Token[] {
  const isPythonOrShell = ["python", "py", "bash", "sh", "yaml", "yml"].includes(
    lang.toLowerCase(),
  );

  // Check for line comments
  let commentStart = -1;
  if (isPythonOrShell) {
    commentStart = line.indexOf("#");
  } else {
    const slashIdx = line.indexOf("//");
    const hashIdx = line.indexOf("#");
    if (slashIdx !== -1 && (hashIdx === -1 || slashIdx < hashIdx)) {
      commentStart = slashIdx;
    } else if (hashIdx !== -1) {
      commentStart = hashIdx;
    }
  }

  if (commentStart !== -1) {
    const codePart = line.slice(0, commentStart);
    const commentPart = line.slice(commentStart);
    return [...tokenizeCodePart(codePart), { text: commentPart, type: "comment" }];
  }

  return tokenizeCodePart(line);
}

function tokenizeCodePart(codeText: string): Token[] {
  const keywords = new Set([
    "def",
    "function",
    "const",
    "let",
    "var",
    "return",
    "if",
    "else",
    "for",
    "while",
    "import",
    "export",
    "from",
    "class",
    "try",
    "catch",
    "except",
    "finally",
    "async",
    "await",
    "select",
    "where",
    "insert",
    "update",
    "delete",
    "true",
    "false",
    "null",
    "undefined",
    "none",
    "self",
    "this",
    "new",
    "typeof",
    "instanceof",
    "in",
    "yield",
    "raise",
  ]);

  const tokens: Token[] = [];
  const regex = /(".*?"|'.*?'|`.*?`|\b\d+\b|\b[a-zA-Z_]\w*(?=\()|\b[a-zA-Z_]\w*\b|[^\s\w]+|\s+)/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(codeText)) !== null) {
    const val = match[0];
    if (val.startsWith('"') || val.startsWith("'") || val.startsWith("`")) {
      tokens.push({ text: val, type: "string" });
    } else if (/^\d+$/.test(val)) {
      tokens.push({ text: val, type: "number" });
    } else if (keywords.has(val.toLowerCase())) {
      tokens.push({ text: val, type: "keyword" });
    } else if (codeText[match.index + val.length] === "(" && /^[a-zA-Z_]\w*$/.test(val)) {
      tokens.push({ text: val, type: "function" });
    } else {
      tokens.push({ text: val });
    }
  }

  return tokens.length > 0 ? tokens : [{ text: codeText }];
}

function renderInlineFormatting(text: string): React.ReactNode[] {
  // Parse inline code `` `code` ``, bold `**text**`, italic `*text*`
  const regex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  const parts = text.split(regex);

  return parts.map((part, i) => {
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code key={i} className="inline-code">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("*") && part.endsWith("*")) {
      return <em key={i}>{part.slice(1, -1)}</em>;
    }
    return part;
  });
}

function renderTextBlock(textBlock: string, blockIdx: number) {
  const lines = textBlock.split("\n");
  const elements: React.ReactNode[] = [];

  lines.forEach((line, lineIdx) => {
    const trimmed = line.trim();
    if (!trimmed) {
      elements.push(<div key={`empty-${lineIdx}`} className="formatted-spacer" />);
      return;
    }

    if (trimmed.startsWith("### ")) {
      elements.push(
        <h4 key={lineIdx} className="formatted-h4">
          {renderInlineFormatting(trimmed.slice(4))}
        </h4>,
      );
    } else if (trimmed.startsWith("## ")) {
      elements.push(
        <h3 key={lineIdx} className="formatted-h3">
          {renderInlineFormatting(trimmed.slice(3))}
        </h3>,
      );
    } else if (trimmed.startsWith("# ")) {
      elements.push(
        <h2 key={lineIdx} className="formatted-h2">
          {renderInlineFormatting(trimmed.slice(2))}
        </h2>,
      );
    } else if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      elements.push(
        <li key={lineIdx} className="formatted-list-item">
          {renderInlineFormatting(trimmed.slice(2))}
        </li>,
      );
    } else if (/^\d+\.\s/.test(trimmed)) {
      const match = trimmed.match(/^\d+\.\s/);
      const prefixLength = match ? match[0].length : 3;
      elements.push(
        <li key={lineIdx} className="formatted-list-item formatted-num-item">
          {renderInlineFormatting(trimmed.slice(prefixLength))}
        </li>,
      );
    } else if (trimmed.startsWith("> ")) {
      elements.push(
        <blockquote key={lineIdx} className="formatted-blockquote">
          {renderInlineFormatting(trimmed.slice(2))}
        </blockquote>,
      );
    } else {
      elements.push(
        <p key={lineIdx} className="formatted-p">
          {renderInlineFormatting(line)}
        </p>,
      );
    }
  });

  return <div key={`block-${blockIdx}`} className="formatted-text-block">{elements}</div>;
}

export function FormattedMessage({ text }: FormattedMessageProps) {
  if (!text) return null;

  // Split text by ```code fence``` blocks
  const codeBlockRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  const blocks: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = codeBlockRegex.exec(text)) !== null) {
    const [fullMatch, lang, code] = match;
    const textBefore = text.substring(lastIndex, match.index);

    if (textBefore.trim()) {
      blocks.push(renderTextBlock(textBefore, blocks.length));
    }

    blocks.push(<CodeBlock key={`code-${match.index}`} language={lang} code={code} />);
    lastIndex = match.index + fullMatch.length;
  }

  const remainingText = text.substring(lastIndex);
  if (remainingText.trim()) {
    blocks.push(renderTextBlock(remainingText, blocks.length));
  }

  return <div className="formatted-message">{blocks}</div>;
}
