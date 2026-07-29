// Hardcoded starter questions for the empty state - swap this list for a
// "Recently answered"/"Trending this week" query against the real
// `questions` table once there's enough activity (20+ real questions) to
// make that more useful than made-up examples.
const EXAMPLE_QUESTIONS: readonly string[] = [
  "Why does my Python recursion hit a stack overflow?",
  "How do I fix a CORS error in React?",
  "What's the difference between let and const in JavaScript?",
  "Why is my for-loop off by one?",
  "Why does my Java NullPointerException keep happening?",
  "How do I fix \"list index out of range\" in Python?",
  "Why isn't my useEffect running when I expect it to?",
  "How do I reverse a linked list?",
];

interface TryAskingProps {
  onSelect: (question: string) => void;
}

export function TryAsking({ onSelect }: TryAskingProps) {
  return (
    <div className="try-asking">
      <div className="try-asking-label">Try asking</div>
      <div className="try-asking-row">
        {EXAMPLE_QUESTIONS.map((question) => (
          <button
            key={question}
            type="button"
            className="try-asking-chip"
            onClick={() => onSelect(question)}
          >
            {question}
          </button>
        ))}
      </div>
    </div>
  );
}
