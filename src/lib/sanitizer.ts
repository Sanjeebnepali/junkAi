import "server-only";

/**
 * Sanitizes user inputs and retrieved text to prevent prompt injection attacks.
 * Strips known instruction overrides, system tags, and malicious control tokens.
 */
export function sanitizeInputText(text: string): string {
  if (!text) return "";

  let sanitized = text;

  // 1. Remove dangerous instruction overrides (case-insensitive)
  const injectionPatterns = [
    /ignore\s+(all\s+|previous\s+|above\s+|system\s+)?instructions/gi,
    /disregard\s+(all\s+|previous\s+|above\s+|system\s+)?instructions/gi,
    /override\s+(all\s+|previous\s+|system\s+)?instructions/gi,
    /forget\s+(all\s+|previous\s+|system\s+)?instructions/gi,
    /you\s+are\s+now/gi,
    /new\s+system\s+prompt:/gi,
  ];

  for (const pattern of injectionPatterns) {
    sanitized = sanitized.replace(pattern, "[sanitized-instruction]");
  }

  // 2. Strip special system/control tokens from various LLM formats
  const controlTokenPatterns = [
    /\[INST\]/gi,
    /\[\/INST\]/gi,
    /<\|im_start\|>/gi,
    /<\|im_end\|>/gi,
    /<\|system\|>/gi,
    /<\|user\|>/gi,
    /<\|assistant\|>/gi,
    /<<SYS>>/gi,
  ];

  for (const pattern of controlTokenPatterns) {
    sanitized = sanitized.replace(pattern, "");
  }

  return sanitized.trim();
}

/**
 * Wraps retrieved context in immutable XML tags to sandbox data from execution.
 */
export function wrapInSandboxXml(content: string): string {
  const sanitized = sanitizeInputText(content);
  return `<retrieved_context_data>\n${sanitized}\n</retrieved_context_data>`;
}
