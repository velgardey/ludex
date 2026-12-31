import type { Run } from "./types.ts";

/** A compact, stable description users can use to distinguish saved runs. */
export function describeRun(run: Run, index: number): string {
  const progress = [
    run.watchedEpisodeIds.length
      ? `${run.watchedEpisodeIds.length} episodes watched`
      : undefined,
    run.skippedEpisodeIds.length
      ? `${run.skippedEpisodeIds.length} skipped`
      : undefined,
    run.minutes ? `${run.minutes} minutes played` : undefined,
    run.storyCompleted ? "story complete" : undefined,
  ].filter(Boolean);
  return `Run ${index + 1}${progress.length ? ` · ${progress.join(" · ")}` : " · No progress yet"}`;
}

/** Resolve only a user-selected existing run; undefined means start a new one. */
export function selectedRun(runs: Run[], runId?: string): Run | undefined {
  return runId ? runs.find((run) => run.id === runId) : undefined;
}
