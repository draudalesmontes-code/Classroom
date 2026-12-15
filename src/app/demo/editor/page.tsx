import { notFound } from "next/navigation";
import { DeckEditor } from "@/app/plans/[planId]/days/[day]/deck-editor";
import { sampleDeck } from "@/lib/editor/sample-deck";
import { MONTHLY_IMAGES } from "@/lib/editor/images";

export default async function Demo({
  searchParams,
}: {
  searchParams: Promise<{ slide?: string; state?: string }>;
}) {
  if (process.env.NODE_ENV === "production" && process.env.HOMEROOM_DEMO !== "1") notFound();
  const { slide, state } = await searchParams;
  const initial = sampleDeck();
  const index = Number(slide || (state ? 4 : 1)) - 1;
  const current = initial.slides[index] ?? initial.slides[0];
  if (state === "locked") current.locked = true;
  if (state === "present-marked") current.marked = true;
  return (
    <DeckEditor
      key={slide + "-" + state}
      initial={initial}
      start={current.position}
      state={state}
      seeded={!!state}
      left={MONTHLY_IMAGES}
      context="Topic: Photosynthesis"
    />
  );
}
