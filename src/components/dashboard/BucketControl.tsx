"use client";

import { useState, type ChangeEvent } from "react";

const UNLINK_VALUE = "__unlink__";
const ERROR_FLASH_MS = 1500;

export interface BucketOption {
  id: string;
  label: string;
}

interface BucketControlProps {
  bucketId: string;
  bucketLabel: string;
  /** Every bucket seen so far in this conversation, including the current one - see page.tsx. */
  conversationBuckets: BucketOption[];
  onChange: (targetBucketId: string | null) => Promise<void>;
}

// Native <select>, not a custom popover - matches the "cancel-after, not
// confirm-before, takes effect immediately" interaction already documented
// on HistoryItem's shareable toggle, and needs no new dependency.
export function BucketControl({
  bucketId,
  bucketLabel,
  conversationBuckets,
  onChange,
}: BucketControlProps) {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  const otherBuckets = conversationBuckets.filter((bucket) => bucket.id !== bucketId);

  async function handleChange(event: ChangeEvent<HTMLSelectElement>) {
    const value = event.target.value;
    if (value === bucketId) return;

    setPending(true);
    try {
      await onChange(value === UNLINK_VALUE ? null : value);
    } catch {
      setFailed(true);
      window.setTimeout(() => setFailed(false), ERROR_FLASH_MS);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      <select
        value={bucketId}
        onChange={handleChange}
        disabled={pending}
        aria-label="Topic bucket"
        title={failed ? "Couldn't move - try again" : "Change which topic this is grouped under"}
        className="rounded-sm border border-border bg-paper px-1.5 py-1 text-xs text-ink-faint hover:text-ink disabled:opacity-50"
        style={failed ? { borderColor: "#cf222e" } : undefined}
      >
        <option value={bucketId}>🔗 {bucketLabel}</option>
        {otherBuckets.map((bucket) => (
          <option key={bucket.id} value={bucket.id}>
            {bucket.label}
          </option>
        ))}
        <option value={UNLINK_VALUE}>Not related</option>
      </select>
      {pending && (
        <span className="optimistic-badge">
          <span className="optimistic-spinner" />
          Syncing...
        </span>
      )}
    </div>
  );
}
