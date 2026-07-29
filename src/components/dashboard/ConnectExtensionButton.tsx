"use client";

import { useState } from "react";
import { getClientAccessToken } from "@/lib/supabase";

type CopyState = "idle" | "pending" | "success" | "error";
const FLASH_DURATION_MS = 2000;

export function ConnectExtensionButton() {
  const [state, setState] = useState<CopyState>("idle");

  async function handleClick() {
    setState("pending");
    const token = await getClientAccessToken();
    if (!token) {
      setState("error");
      window.setTimeout(() => setState("idle"), FLASH_DURATION_MS);
      return;
    }

    try {
      await navigator.clipboard.writeText(token);
      setState("success");
    } catch {
      setState("error");
    }
    window.setTimeout(() => setState("idle"), FLASH_DURATION_MS);
  }

  const label =
    state === "pending"
      ? "Copying…"
      : state === "success"
        ? "Copied — paste into the extension"
        : state === "error"
          ? "Couldn't copy — try again"
          : "Connect extension";

  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={handleClick}
        disabled={state === "pending"}
        className="rounded-sm border border-border bg-paper px-2 py-1.5 text-left text-xs text-ink-faint hover:text-ink disabled:opacity-50"
      >
        {label}
      </button>
      <p className="text-[10px] leading-tight text-ink-faint">
        Copies a token for the JunkAi browser extension. Expires in about an
        hour — reconnect if checks stop working.
      </p>
    </div>
  );
}
