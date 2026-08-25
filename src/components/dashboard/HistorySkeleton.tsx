"use client";

export function HistorySkeleton() {
  return (
    <div className="history-list">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="history-skeleton-item">
          <div className="skeleton-line skeleton-title" />
          <div className="skeleton-line skeleton-meta" />
        </div>
      ))}
    </div>
  );
}
