import { NewPlanForm } from "./new-plan-form";
import { SignedOut } from "@/components/signed-out";
import { aiStatus } from "@/lib/ai";
import { teacherContext } from "@/lib/teacher";

export default async function NewPlanPage() {
  const session = await teacherContext();
  if (!session.ok) return <SignedOut reason={session.reason} />;
  const status = aiStatus();
  return (
    <>
      <div className="page-head">
        <div>
          <h1>New plan</h1>
          <p className="lede">Bring the sources, pick the number of days, and Homeroom will draft an outline you can edit.</p>
        </div>
      </div>
      <NewPlanForm mode={status.mode} model={status.model} />
    </>
  );
}
