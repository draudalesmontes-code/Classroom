import { aiStatus } from "@/lib/ai";
import { notFound } from "next/navigation";
import { buildSample, writeSample } from "./actions";
import { DemoFlow } from "./flow";

export default async function Demo({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  if (process.env.NODE_ENV === "production" && process.env.HOMEROOM_DEMO !== "1") notFound();
  const { step } = await searchParams;
  const form = new FormData();
  form.set("useSample", "1");
  const sample = step === "outline" || step === "editor" ? await buildSample(form) : null;
  const decks = sample && step === "editor" ? await writeSample(sample.outline, sample.context) : [];
  return <>
    {!sample && <small className="demo-mode">{aiStatus().mode === "codex-local" ? "Local Codex" : "Mock demo"}</small>}
    <DemoFlow initial={sample} initialDecks={decks} />
  </>;
}
