import type { ScoreRow } from "./types.js";

export async function fetchScores(): Promise<ScoreRow[]> {
  try {
    const res = await fetch("/api/scores");
    if (!res.ok) return [];
    return (await res.json()) as ScoreRow[];
  } catch {
    return [];
  }
}

export async function submitScore(name: string, score: number): Promise<boolean> {
  try {
    const res = await fetch("/api/scores", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, score }),
    });
    return res.ok;
  } catch {
    return false;
  }
}