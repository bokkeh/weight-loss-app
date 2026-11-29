"use client";

import { useEffect, useState } from "react";
import { Check, RotateCcw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { cn, localDateStr } from "@/lib/utils";

const MAGNETISM_TASKS = [
  "Start a conversation with a stranger.",
  "Give someone a genuine, specific compliment.",
  "Express one opinion without apologizing for it.",
  "Tell a story instead of simply communicating a fact.",
  "Do something playful without worrying about how you’re perceived.",
  "Introduce two people who might benefit from knowing each other.",
] as const;

function storageKey() {
  return `daily_magnetism_v1_${localDateStr()}`;
}

export default function MagnetismPage() {
  const [completed, setCompleted] = useState<boolean[]>(() => MAGNETISM_TASKS.map(() => false));
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey());
      if (saved) {
        const parsed = JSON.parse(saved) as unknown;
        if (Array.isArray(parsed)) {
          setCompleted(MAGNETISM_TASKS.map((_, index) => parsed[index] === true));
        }
      }
    } catch {
      localStorage.removeItem(storageKey());
    } finally {
      setReady(true);
    }
  }, []);

  const completedCount = completed.filter(Boolean).length;
  const progress = (completedCount / MAGNETISM_TASKS.length) * 100;
  const allComplete = completedCount === MAGNETISM_TASKS.length;

  function updateCompleted(next: boolean[]) {
    setCompleted(next);
    localStorage.setItem(storageKey(), JSON.stringify(next));
  }

  function toggleTask(index: number) {
    updateCompleted(completed.map((value, taskIndex) => taskIndex === index ? !value : value));
  }

  function resetToday() {
    updateCompleted(MAGNETISM_TASKS.map(() => false));
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full bg-violet-100 px-3 py-1 text-xs font-semibold text-violet-700 dark:bg-violet-950 dark:text-violet-300">
          <Sparkles className="h-3.5 w-3.5" />
          Daily practice
        </div>
        <h1 className="text-3xl font-bold tracking-tight">Your daily magnetism workout</h1>
        <p className="text-muted-foreground">
          Small, intentional moments that build confidence and connection.
        </p>
      </div>

      <Card className="overflow-hidden">
        <CardHeader className="border-b bg-muted/30">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <CardTitle className="text-lg">Today&apos;s checklist</CardTitle>
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {completedCount} of {MAGNETISM_TASKS.length} complete
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={resetToday}
              disabled={!ready || completedCount === 0}
              className="gap-2 text-muted-foreground"
            >
              <RotateCcw className="h-4 w-4" />
              Reset
            </Button>
          </div>
          <Progress value={progress} aria-label={`${completedCount} of ${MAGNETISM_TASKS.length} tasks complete`} />
        </CardHeader>
        <CardContent className="p-0">
          <ul className="divide-y">
            {MAGNETISM_TASKS.map((task, index) => {
              const isComplete = completed[index];
              const id = `magnetism-task-${index}`;

              return (
                <li key={task}>
                  <label
                    htmlFor={id}
                    className={cn(
                      "flex min-h-20 cursor-pointer items-center gap-4 px-5 py-4 transition-colors hover:bg-muted/40",
                      isComplete && "bg-emerald-50/60 dark:bg-emerald-950/20"
                    )}
                  >
                    <input
                      id={id}
                      type="checkbox"
                      checked={isComplete}
                      onChange={() => toggleTask(index)}
                      disabled={!ready}
                      className="peer sr-only"
                    />
                    <span
                      aria-hidden="true"
                      className={cn(
                        "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-muted-foreground/40 transition-all peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2",
                        isComplete && "border-emerald-500 bg-emerald-500 text-white"
                      )}
                    >
                      {isComplete ? <Check className="h-4 w-4" strokeWidth={3} /> : null}
                    </span>
                    <span className={cn("text-sm font-medium leading-relaxed sm:text-base", isComplete && "text-muted-foreground line-through")}>
                      {task}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>

      {allComplete ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-center dark:border-emerald-900 dark:bg-emerald-950/30">
          <p className="font-semibold text-emerald-800 dark:text-emerald-300">You completed today&apos;s workout.</p>
          <p className="mt-1 text-sm text-emerald-700/80 dark:text-emerald-400">Come back tomorrow for a fresh checklist.</p>
        </div>
      ) : null}
    </div>
  );
}
