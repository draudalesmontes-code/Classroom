import { aiStatus } from "@/lib/ai";
import { notFound } from "next/navigation";
import { DemoFlow } from "./flow";

export default function Demo() {
  if (process.env.NODE_ENV === "production" && process.env.HOMEROOM_DEMO !== "1") notFound();
  return <>
    <small className="demo-mode">{aiStatus().mode === "codex-local" ? "Local Codex" : "Mock demo"}</small>
    <DemoFlow />
  </>;
}
