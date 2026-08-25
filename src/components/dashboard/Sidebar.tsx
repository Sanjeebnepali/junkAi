import Image from "next/image";
import type { HistoryQuestion } from "@/lib/types";
import { PlusIcon, SidebarIcon } from "./icons";
import { HistoryItem } from "./HistoryItem";
import { HistorySkeleton } from "./HistorySkeleton";
import { ConnectExtensionButton } from "./ConnectExtensionButton";

interface SidebarProps {
  historyItems: HistoryQuestion[];
  activeQuestionIds: string[];
  isLoading?: boolean;
  onSelectHistory: (question: HistoryQuestion) => void;
  onNewQuestion: () => void;
  onToggleShareable: (questionId: string, nextIsShareable: boolean) => Promise<void>;
  onDeleteQuestion: (questionId: string) => Promise<void>;
  onClearHistory: () => Promise<void>;
  userEmail: string | null;
  onSignOut: () => void;
  onToggleCollapse: () => void;
}

export function Sidebar({
  historyItems,
  activeQuestionIds,
  isLoading,
  onSelectHistory,
  onNewQuestion,
  onToggleShareable,
  onDeleteQuestion,
  onClearHistory,
  userEmail,
  onSignOut,
  onToggleCollapse,
}: SidebarProps) {
  async function handleClearHistory() {
    if (
      !window.confirm(
        "Clear all history? This removes every question from your history and can't be undone.",
      )
    ) {
      return;
    }
    await onClearHistory();
  }

  const initial = (userEmail ?? "?").charAt(0).toUpperCase();

  return (
    <>
      <div className="brand-row">
        <span className="brand">
          <Image src="/brand/logo-mark.png" alt="" width={18} height={18} />
          Kwellix
        </span>
        <button
          className="icon-btn"
          type="button"
          aria-label="Toggle sidebar"
          onClick={onToggleCollapse}
        >
          <SidebarIcon />
        </button>
      </div>

      <button className="new-question-btn" type="button" onClick={onNewQuestion}>
        <PlusIcon />
        New question
        <span className="kbd">Ctrl K</span>
      </button>

      <div className="history-label-row">
        <span className="history-label">History</span>
        {historyItems.length > 0 && (
          <button type="button" className="clear-history-btn" onClick={handleClearHistory}>
            Clear all
          </button>
        )}
      </div>
      <div className="history-wrap">
        {isLoading ? (
          <HistorySkeleton />
        ) : (
          <div className="history-list">
            {historyItems.map((item) => (
              <HistoryItem
                key={item.id}
                item={item}
                isActive={activeQuestionIds.includes(item.id)}
                onSelect={() => onSelectHistory(item)}
                onToggleShareable={onToggleShareable}
                onDelete={onDeleteQuestion}
              />
            ))}
          </div>
        )}
        <div className="history-fade" />
      </div>

      <ConnectExtensionButton />

      <div className="account-row">
        <span className="avatar">{initial}</span>
        <span className="account-name">{userEmail ?? "…"}</span>
        <button className="signout-link" type="button" onClick={onSignOut}>
          Sign out
        </button>
      </div>
    </>
  );
}
