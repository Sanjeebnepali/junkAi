// Loaded before content-script.js (see manifest.json), same pattern as
// site-configs.js's global SITE_CONFIGS. Cheap, local, no network call -
// decides whether a question gets Kwellix's full bank-check flow or is
// treated as off-topic and passed straight through (see content-script.js).
//
// Word-boundary matching only - naive `text.includes(keyword)` false-
// positives badly here (e.g. "java" is a substring of "javascript", so an
// includes() check would misclassify every JavaScript question as Java).
// Category slugs match Composer.tsx's category chip values exactly, so a
// detection here would (if ever wired into matching) mean the same thing
// as a student's own manual pick - see classifyQuestion's docstring below.
const CODING_CATEGORY_KEYWORDS = {
  python: ["python", "django", "flask", "pandas", "numpy", "pytorch"],
  javascript: ["javascript", "js", "react", "node", "nextjs", "vue", "angular", "typescript"],
  java: ["java", "spring", "maven", "gradle", "jdbc", "servlet"],
  "data structures": ["array", "linked list", "tree", "graph", "sorting", "algorithm", "big o", "leetcode"],
  "web dev": ["html", "css", "dom", "fetch", "api", "http", "responsive", "tailwind"],
};

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const CODING_CATEGORY_PATTERNS = Object.entries(CODING_CATEGORY_KEYWORDS).map(
  ([category, keywords]) => ({
    category,
    patterns: keywords.map((keyword) => new RegExp(`\\b${escapeRegExp(keyword)}\\b`, "i")),
  }),
);

/**
 * Returns the matching coding-category slug (same values as the web
 * dashboard's category chips in Composer.tsx), or null if the question
 * doesn't look like one of the 5 coding categories Kwellix's bank covers.
 * First matching category wins - a question isn't expected to score
 * against more than one keyword list in practice.
 */
function classifyQuestion(questionText) {
  for (const { category, patterns } of CODING_CATEGORY_PATTERNS) {
    if (patterns.some((pattern) => pattern.test(questionText))) {
      return category;
    }
  }
  return null;
}
