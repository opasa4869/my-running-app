import { Suspense } from "react";
import GoalAchievement from "@/components/GoalAchievement";

export default function Home() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-amber-50/50 to-stone-100 font-sans dark:from-stone-950 dark:to-stone-900">
      <main className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <Suspense
          fallback={
            <div className="flex min-h-[300px] items-center justify-center">
              <div className="h-10 w-10 animate-spin rounded-full border-2 border-orange-500 border-t-transparent" />
            </div>
          }
        >
          <GoalAchievement />
        </Suspense>
      </main>
    </div>
  );
}
