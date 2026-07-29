// Per-site selectors for content-script.js. Loaded before it (see
// manifest.json) as a plain global, same pattern as config.js's
// API_BASE_URL. Kept separate from content-script.js's interception/popup
// logic since this list only grows as more platforms get verified and
// would otherwise dominate that file.
//
// A note that applies to every responseContainerSelector below: each one
// matches every response in the thread, not just the latest. That's
// intentional - content-script.js's getLatestResponseContainer() always
// takes the last match itself. Do NOT add a ":last-of-type"/":last-child"
// suffix to try to scope these to "the newest response" - those pseudo
// classes only work correctly among true DOM siblings of the same tag,
// which per-message containers usually aren't (verified the hard way on
// claude.ai).
const SITE_CONFIGS = {
  "chatgpt.com": {
    // Verified via live DOM inspection (2026-07-29).
    inputSelector: "#prompt-textarea",
    sendButtonSelector: "[data-testid='send-button']",
    responseContainerSelector: "[data-message-author-role='assistant']",
  },
  "claude.ai": {
    // Verified via live DOM inspection (2026-07-29).
    inputSelector: "[data-testid='chat-input']",
    sendButtonSelector: "button[aria-label='Send message']",
    responseContainerSelector: ".font-claude-response",
  },
  "gemini.google.com": {
    // Verified via live DOM inspection (2026-07-29).
    inputSelector: "rich-textarea .ql-editor",
    sendButtonSelector: "button[aria-label='Send message']",
    responseContainerSelector: "message-content",
  },
  "www.perplexity.ai": {
    // Verified via live DOM inspection (2026-07-29).
    inputSelector: "#ask-input",
    sendButtonSelector: 'button[aria-label="Submit"]',
    responseContainerSelector: ".prose",
  },
  "chat.qwen.ai": {
    // Verified via live DOM inspection (2026-07-29).
    inputSelector: ".message-input-textarea",
    sendButtonSelector: "button.send-button",
    responseContainerSelector: ".qwen-chat-message-assistant",
  },
  "wenxin.baidu.com": {
    // Verified via live DOM inspection (2026-07-29). yiyan.baidu.com
    // redirects here.
    inputSelector: ".ci-textarea",
    sendButtonSelector: "#ci-submit-button-ai",
    responseContainerSelector: ".ai-markdown",
  },
  "chatglm.cn": {
    // Verified via live DOM inspection (2026-07-29). Works without login
    // (as an anonymous "Visitor" account).
    inputSelector: ".input-box-inner .scroll-display-none",
    sendButtonSelector: ".enter-icon-container",
    responseContainerSelector: ".markdown-body",
  },
  "grok.com": {
    // Verified via live DOM inspection (2026-07-29). Note: the obvious
    // ".response-content-markdown" class is shared by BOTH user and
    // assistant messages here - using it alone would occasionally grab the
    // student's own question instead of the AI's answer. Must scope to
    // '[data-testid="assistant-message"]' to only match real responses.
    inputSelector: '[aria-label="Ask Grok anything"]',
    sendButtonSelector: 'button[aria-label="Submit"]',
    responseContainerSelector: '[data-testid="assistant-message"]',
  },
  "copilot.microsoft.com": {
    // Verified via live DOM inspection (2026-07-29).
    inputSelector: "#userInput",
    sendButtonSelector: 'button[aria-label="Submit message"]',
    responseContainerSelector: '[data-testid="ai-message-body"]',
  },
  "chat.mistral.ai": {
    // Verified via live DOM inspection (2026-07-29). Note: chat.mistral.ai
    // has separate Chat/Work/Code tabs (/chat, /work, /code) - this
    // targets the plain /chat surface, since that's what a student would
    // actually use to ask a question.
    inputSelector: ".ProseMirror",
    sendButtonSelector: 'button[aria-label="Send"]',
    responseContainerSelector: '[data-message-author-role="assistant"]',
  },
  "chat.deepseek.com": {
    // Verified via live DOM inspection (2026-07-29). Note: DeepSeek's
    // build uses hashed/obfuscated CSS module class names for most
    // elements (e.g. "_27c9245") which are NOT used here since they're
    // likely to change on the next deploy - these selectors instead key
    // off semantic attributes/classes ("ds-button--primary",
    // "ds-assistant-message-main-content") that read like intentional,
    // stable API surface rather than build output.
    inputSelector: 'textarea[placeholder="Message DeepSeek"]',
    sendButtonSelector: ".ds-button--primary",
    responseContainerSelector: ".ds-assistant-message-main-content",
  },
  "poe.com": {
    // Verified via live DOM inspection (2026-07-29). Note: like grok.com,
    // the obvious message-text class here is shared by BOTH user and
    // assistant bubbles - must scope to the "left side" bubble wrapper
    // (assistant replies render left-aligned, the student's own messages
    // render right-aligned) to only match real responses. Poe is a
    // multi-model wrapper - this was verified against its default
    // "Assistant" bot; other bots share the same chat UI shell.
    inputSelector: ".GrowingTextArea_textArea__ZWQbP",
    sendButtonSelector: 'button[aria-label="Send message"]',
    responseContainerSelector: '[class*="Message_leftSideMessageBubble"]',
  },
  "character.ai": {
    // Verified via live DOM inspection (2026-07-29). Note: character.ai is
    // persona/roleplay-oriented (students pick a "character" to talk to,
    // there's no neutral homepage assistant) - selectors were verified
    // against one character's chat page, but #chat-input-textarea and the
    // send button's aria-label are generic (not character-specific), so
    // they should hold across characters. Like grok.com and poe.com, the
    // obvious "[data-testid=completed-message]" is shared by BOTH user
    // and assistant messages - must scope to ".items-start" (the
    // assistant side; the student's own messages use "items-end") to only
    // match real responses.
    inputSelector: "#chat-input-textarea",
    sendButtonSelector: 'button[aria-label="Send a message..."]',
    responseContainerSelector: '.items-start > [data-testid="completed-message"]',
  },
  "pi.ai": {
    // Verified via live DOM inspection (2026-07-29). Note: responses
    // render one word per text node (fade-in animation), so don't rely on
    // finding a single node containing the full answer text when
    // re-verifying this selector.
    // Same gotcha as grok.com/poe.com/character.ai: "[data-chat-message]"
    // matches both sides - the student's own messages carry a
    // "justify-end" class the assistant's don't, so exclude that.
    inputSelector: 'textarea[placeholder="What\'s on your mind?"]',
    sendButtonSelector: 'button[aria-label="Submit text"]',
    responseContainerSelector: '[data-chat-message]:not([class*="justify-end"])',
  },
  "you.com": {
    // Verified via live DOM inspection (2026-07-29). Note: You.com
    // announced Chat is going subscription-only starting 2026-08-03 -
    // this entry may stop being reachable for free/trial accounts shortly
    // after that date.
    inputSelector: "#search-input-textarea",
    sendButtonSelector: 'button[aria-label="Submit query"]',
    // Uses a prefix match since each turn gets its own suffix
    // ("youchat-answer-turn-0", "-1", ...).
    responseContainerSelector: '[data-testid^="youchat-answer-turn"]',
  },
  "huggingface.co": {
    // Verified via live DOM inspection (2026-07-29). Note: manifest.json
    // scopes matches to huggingface.co/chat/* - huggingface.co itself is
    // a much bigger site (model/dataset hub) this extension has no
    // business running on.
    inputSelector: 'textarea[placeholder="Ask anything"]',
    sendButtonSelector: 'button[aria-label="Send message"]',
    responseContainerSelector: '[data-message-role="assistant"]',
  },
  "www.meta.ai": {
    // Verified via live DOM inspection (2026-07-29). Requires a Meta/
    // Facebook login (separate from any Google session) - the input and
    // send button work as a guest, but actually sending silently
    // discards the message and shows a login nudge until logged in.
    inputSelector: 'input[aria-label="Ask Meta AI"]',
    sendButtonSelector: 'button[aria-label="Send"]',
    responseContainerSelector: ".ur-markdown",
  },
  "www.kimi.com": {
    // Verified via live DOM inspection (2026-07-29). Note: kimi.com
    // (redirects from kimi.moonshot.cn) uses TrustDecision fingerprinting
    // and the send action failed silently on an earlier attempt in this
    // same session with no visible error - if a student reports the
    // extension "doing nothing" here, that's the likely cause, and it
    // isn't something this extension can detect or work around.
    inputSelector: ".chat-input-editor",
    sendButtonSelector: ".send-button-container",
    responseContainerSelector: ".chat-content-item-assistant",
  },
};
