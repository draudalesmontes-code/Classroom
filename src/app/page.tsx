import { HomeScreen } from "@/components/home-screen";
import { SignedOut } from "@/components/signed-out";
import { listDeckLinks, listJobs, listPlans, listSections } from "@/lib/data";
import { isUuid } from "@/lib/ids";
import { teacherContext } from "@/lib/teacher";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string; notice?: string; new?: string }>;
}) {
  const session = await teacherContext();
  if (!session.ok) return <SignedOut />;
  const query = await searchParams;
  const rawSection = query.section ?? "";
  const activeSection =
    rawSection === "unfiled" ? "unfiled" : rawSection && isUuid(rawSection) ? rawSection : null;
  const [plans, decks, sections, jobs] = await Promise.all([
    listPlans(session.teacher.id),
    listDeckLinks(session.teacher.id),
    listSections(session.teacher.id),
    listJobs(session.teacher.id),
  ]);
  const validSection =
    activeSection === "unfiled" || (activeSection && sections.some((section) => section.id === activeSection))
      ? activeSection
      : null;
  return (
    <HomeScreen
      plans={plans.map((plan) => ({
        id: plan.id,
        title: plan.title,
        dayCount: plan.dayCount,
        status: plan.status,
        updatedAt: plan.updatedAt,
        sectionId: plan.sectionId,
        sourceCount: plan.sourceCount,
        days: decks
          .filter((deck) => deck.planId === plan.id)
          .map((deck) => ({
            dayIndex: deck.dayIndex,
            title: deck.title,
            slideCount: deck.slideCount,
            theme: deck.theme,
            coverTitle: deck.coverTitle,
            coverSubtitle: deck.coverSubtitle,
          })),
      }))}
      sections={sections.map((section) => ({ id: section.id, name: section.name }))}
      jobs={jobs}
      activeSection={validSection}
      notice={query.notice && !query.notice.includes("<") ? query.notice.slice(0, 280) : null}
      teacherName={session.teacher.name}
      initialComposerOpen={query.new === "1"}
    />
  );
}
