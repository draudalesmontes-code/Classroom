import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { getPlan, insertDeck, listSources } from "@/lib/data";
import { teacherContext } from "@/lib/teacher";

export function StartBlankDay({ planId, day }: { planId: string; day: number }) {
  async function start() {
    "use server";

    const session = await teacherContext();
    if (!session.ok) redirect("/login");
    const userId = session.teacher.id;
    const plan = await getPlan(userId, planId);
    if (!plan || plan.status !== "ready" || day < 1 || day > plan.dayCount) notFound();
    if ((await listSources(userId, planId)).length) notFound();

    // insert_deck keeps the existing deck if another tab opened this day first.
    const title = `Day ${day}`;
    await insertDeck(userId, planId, day, title, [{ title, bullets: [], notes: "", citations: [] }]);
    revalidatePath("/");
    revalidatePath(`/plans/${planId}`, "layout");
    redirect(`/plans/${planId}/days/${day}`);
  }

  return (
    <form action={start}>
      <button className="button secondary" type="submit">Start a blank deck</button>
    </form>
  );
}
