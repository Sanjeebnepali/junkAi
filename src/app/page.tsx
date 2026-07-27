import { Header } from "@/components/header";
import { AskPanel } from "@/components/ask-panel";

export default function Home() {
  return (
    <div className="flex min-h-full flex-1 flex-col items-center bg-zinc-50 dark:bg-black">
      <Header />
      <main className="flex w-full flex-1 flex-col items-center px-6 py-12">
        <AskPanel />
      </main>
    </div>
  );
}
