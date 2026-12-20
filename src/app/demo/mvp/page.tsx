import { notFound } from "next/navigation";
import { buildSample, writeSample } from "./actions";
import { DemoFlow } from "./flow";

export default async function Demo({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  if (process.env.NODE_ENV === "production" && process.env.HOMEROOM_DEMO !== "1") notFound();
  const { step } = await searchParams;
  const sample = step === "outline" || step === "editor" ? await buildSample(new FormData()) : null;
  const decks = sample && step === "editor" ? await writeSample(sample.outline, sample.context) : [];
  return <DemoFlow initial={sample} initialDecks={decks} />;
}
