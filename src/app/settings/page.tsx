import { setPassword } from "@/app/login/actions";
import { SignedOut } from "@/components/signed-out";
import { aiStatus } from "@/lib/ai";
import { DEFAULT_MODEL } from "@/lib/ai/pricing";
import { usageRecent, usageTotals } from "@/lib/data";
import { formatUsd, formatWhen, operationLabel } from "@/lib/labels";
import { LIMITS } from "@/lib/limits";
import { teacherContext } from "@/lib/teacher";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string; error?: string; saved?: string }>;
}) {
  const query = await searchParams;
  const session = await teacherContext();
  if (!session.ok) return <SignedOut />;
  const [totals, recent, status] = await Promise.all([
    usageTotals(session.teacher.id),
    usageRecent(session.teacher.id),
    Promise.resolve(aiStatus()),
  ]);
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Usage</h1>
          <p className="lede">
            {status.mode === "codex-local" ? "Local Codex is enabled." : status.mode === "openai"
              ? `OpenAI is on, using ${status.model}. Every call records the model, token counts, and an estimated cost.`
              : `The sample planner is on because OPENAI_API_KEY is empty. Add that variable in the Vercel project and Homeroom will use ${status.model}.`}
          </p>
        </div>
      </div>
      <section className="panel stack">
        <h2>Password</h2>
        {query.welcome ? <p>Welcome. Set a password so you can sign in without the email link.</p> : null}
        {query.saved ? <p role="status">Password saved.</p> : null}
        {query.error === "password" ? (
          <p className="alert" role="alert">
            Use at least 12 characters, and type the same password twice.
          </p>
        ) : null}
        <form className="stack" action={setPassword}>
          <label>
            New password
            <input name="password" type="password" autoComplete="new-password" minLength={12} required />
          </label>
          <label>
            Confirm password
            <input name="confirm" type="password" autoComplete="new-password" minLength={12} required />
          </label>
          <button className="button" type="submit">
            Save password
          </button>
        </form>
      </section>
      <section className="panel">
        <p>
          Configured model: <strong>{status.model}</strong>
          {status.model === DEFAULT_MODEL ? "" : ` (default is ${DEFAULT_MODEL})`}. Change it with the OPENAI_MODEL environment variable.
        </p>
        <p className="fine">
          Estimates use OpenAI's published standard rates from December 2026. Cached input is priced lower when the API reports it. A model
          missing from Homeroom's rate table is estimated at {DEFAULT_MODEL} rates. Your OpenAI invoice is the bill. The cap is{" "}
          {LIMITS.maxAiCallsPerDay} calls or ${LIMITS.maxAiUsdPerDay.toFixed(2)} in a rolling 24 hours.
        </p>
      </section>
      <div className="totals">
        <article className="total">
          <span>Calls</span>
          <strong>{totals.calls}</strong>
        </article>
        <article className="total">
          <span>Input tokens</span>
          <strong>{totals.inputTokens.toLocaleString("en-US")}</strong>
        </article>
        <article className="total">
          <span>Output tokens</span>
          <strong>{totals.outputTokens.toLocaleString("en-US")}</strong>
        </article>
        <article className="total">
          <span>Estimated cost</span>
          <strong>{formatUsd(totals.cost)}</strong>
        </article>
      </div>
      {recent.length === 0 ? (
        <section className="panel">
          <p>No OpenAI calls yet. Sample outlines are not logged here.</p>
        </section>
      ) : (
        <table className="usage">
          <caption className="fine">Recent AI calls</caption>
          <thead>
            <tr>
              <th>When</th>
              <th>Action</th>
              <th>Model</th>
              <th>Input</th>
              <th>Output</th>
              <th>Estimate</th>
            </tr>
          </thead>
          <tbody>
            {recent.map((row) => (
              <tr key={`${row.createdAt}-${row.operation}-${row.model}`}>
                <td>{formatWhen(row.createdAt)}</td>
                <td>{operationLabel(row.operation)}</td>
                <td>{row.model}</td>
                <td>{row.inputTokens.toLocaleString("en-US")}</td>
                <td>{row.outputTokens.toLocaleString("en-US")}</td>
                <td>{formatUsd(row.cost)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
