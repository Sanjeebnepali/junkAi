import Image from "next/image";
import type { ReactNode } from "react";

interface HeaderProps {
  action?: ReactNode;
}

export function Header({ action }: HeaderProps) {
  return (
    <header className="flex w-full items-center justify-between border-b border-hairline px-6 py-4">
      <span className="flex items-center gap-2 font-mono text-sm font-semibold tracking-tight text-ink">
        <Image src="/brand/logo-mark.png" alt="" width={20} height={20} priority />
        Kwellix
      </span>
      {action}
    </header>
  );
}
