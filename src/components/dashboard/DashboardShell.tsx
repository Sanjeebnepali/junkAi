"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from "react";
import type { HistoryQuestion } from "@/lib/types";
import { Sidebar } from "./Sidebar";
import { SidebarIcon } from "./icons";
import {
  SIDEBAR_DEFAULT,
  getSidebarWidthServerSnapshot,
  getSidebarWidthSnapshot,
  setSidebarWidth,
  subscribeToSidebarWidth,
} from "./sidebar-width-store";

const MOBILE_QUERY = "(max-width: 720px)";

function subscribeToMobileQuery(callback: () => void) {
  const mobile = window.matchMedia(MOBILE_QUERY);
  mobile.addEventListener("change", callback);
  return () => mobile.removeEventListener("change", callback);
}

function getIsMobileSnapshot(): boolean {
  return window.matchMedia(MOBILE_QUERY).matches;
}

function getIsMobileServerSnapshot(): boolean {
  return false;
}

interface DashboardShellProps {
  historyItems: HistoryQuestion[];
  activeQuestionIds: string[];
  isHistoryLoading?: boolean;
  onSelectHistory: (question: HistoryQuestion) => void;
  onNewQuestion: () => void;
  onToggleShareable: (questionId: string, nextIsShareable: boolean) => Promise<void>;
  onDeleteQuestion: (questionId: string) => Promise<void>;
  onClearHistory: () => Promise<void>;
  userEmail: string | null;
  onSignOut: () => void;
  children: ReactNode;
}

export function DashboardShell({
  historyItems,
  activeQuestionIds,
  isHistoryLoading,
  onSelectHistory,
  onNewQuestion,
  onToggleShareable,
  onDeleteQuestion,
  onClearHistory,
  userEmail,
  onSignOut,
  children,
}: DashboardShellProps) {
  // Sidebar defaults open on desktop / closed on mobile, but a manual
  // toggle always wins over that derived default once the user has one.
  const isMobile = useSyncExternalStore(
    subscribeToMobileQuery,
    getIsMobileSnapshot,
    getIsMobileServerSnapshot,
  );
  const [manualOpen, setManualOpen] = useState<boolean | null>(null);
  const open = manualOpen ?? !isMobile;

  const width = useSyncExternalStore(
    subscribeToSidebarWidth,
    getSidebarWidthSnapshot,
    getSidebarWidthServerSnapshot,
  );
  const [dragging, setDragging] = useState(false);
  const asideRef = useRef<HTMLElement>(null);

  // Global, not scoped to a focused element on purpose - the sidebar's
  // "New question" button advertises Ctrl/Cmd+K, so it needs to fire even
  // while the student is mid-typing in the composer, the same way it would
  // in any chat app that offers this shortcut.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        onNewQuestion();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onNewQuestion]);

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!dragging || !asideRef.current) return;
    const rect = asideRef.current.getBoundingClientRect();
    setSidebarWidth(event.clientX - rect.left);
  }

  const shellStyle = { "--sidebar-w": `${width}px` } as CSSProperties;

  return (
    <div className="shell" data-sidebar={open ? "open" : "closed"} style={shellStyle}>
      <aside ref={asideRef} className="sidebar">
        <Sidebar
          historyItems={historyItems}
          activeQuestionIds={activeQuestionIds}
          isLoading={isHistoryLoading}
          onSelectHistory={onSelectHistory}
          onNewQuestion={onNewQuestion}
          onToggleShareable={onToggleShareable}
          onDeleteQuestion={onDeleteQuestion}
          onClearHistory={onClearHistory}
          userEmail={userEmail}
          onSignOut={onSignOut}
          onToggleCollapse={() => setManualOpen(!open)}
        />
        <div
          className={dragging ? "resize-handle dragging" : "resize-handle"}
          role="presentation"
          onPointerDown={(event) => {
            setDragging(true);
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={handlePointerMove}
          onPointerUp={(event) => {
            setDragging(false);
            event.currentTarget.releasePointerCapture(event.pointerId);
          }}
          onDoubleClick={() => setSidebarWidth(SIDEBAR_DEFAULT)}
        />
      </aside>

      <div className="main">
        <div className="topbar">
          <button
            className="icon-btn"
            type="button"
            aria-label="Open sidebar"
            onClick={() => setManualOpen(true)}
          >
            <SidebarIcon />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
