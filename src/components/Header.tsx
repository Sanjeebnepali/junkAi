import type { ReactNode } from "react";

interface HeaderProps {
  action?: ReactNode;
}

export function Header({ action }: HeaderProps) {
  return (
    <header className="flex w-full items-center justify-between border-b border-hairline px-6 py-4">
      <span className="font-mono text-sm font-semibold tracking-tight text-ink">JunkAi</span>
      {action}
    </header>
  );
}
