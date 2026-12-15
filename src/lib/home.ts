export type StageName = "sources" | "outline" | "slides";
export type StageState = "waiting" | "active" | "done" | "error";

export type StageView = {
  id: StageName;
  label: string;
  state: StageState;
  estimate: string;
};

export type StageJob = {
  stage: string;
  status: string;
  dayIndex: number;
};

const LABELS: Record<StageName, string> = {
  sources: "Sources",
  outline: "Outline",
  slides: "Slides",
};

export function parseTeachingField(value: string): { title: string; urls: string[] } {
  const matches = value.match(/https:\/\/[^\s<>"']+/gi) ?? [];
  const urls = [...new Set(matches.map((url) => url.replace(/[),.;]+$/g, "")))];
  const title = value
    .replace(/https:\/\/[^\s<>"']+/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 140);
  return { title, urls };
}

export function describeStages(input: { status: string; dayCount: number; jobs: StageJob[] }): StageView[] {
  const week = input.dayCount > 1;
  const estimate = (id: StageName) => {
    if (id === "sources") return "About 20 seconds";
    if (id === "outline") return "About 1 minute";
    return week ? "About 4 minutes" : "About 2 minutes";
  };
  const jobs = (stage: StageName) => input.jobs.filter((job) => job.stage === stage);
  const sourcesJobs = jobs("sources");
  const outlineJobs = jobs("outline");
  const slideJobs = jobs("slides");
  const pastSources = ["draft", "outlining", "outline", "generating", "ready", "error"].includes(input.status);

  let sources: StageState = "waiting";
  if (sourcesJobs.some((job) => job.status === "running")) sources = "active";
  else if (sourcesJobs.some((job) => job.status === "error")) sources = "error";
  else if (sourcesJobs.some((job) => job.status === "done") || pastSources) sources = "done";

  const outlineDone =
    ["outline", "generating", "ready"].includes(input.status) || outlineJobs.some((job) => job.status === "done");
  const outlineActive = !outlineDone && (input.status === "outlining" || outlineJobs.some((job) => job.status === "running"));
  let outline: StageState = "waiting";
  if (outlineActive) outline = "active";
  else if (outlineDone) outline = "done";
  else if (outlineJobs.some((job) => job.status === "error") || (input.status === "error" && slideJobs.length === 0)) outline = "error";

  const slidesActive = input.status === "generating" || slideJobs.some((job) => job.status === "running");
  const slidesDone =
    input.status === "ready" || (slideJobs.length > 0 && slideJobs.every((job) => job.status === "done") && !slidesActive);
  let slides: StageState = "waiting";
  if (slidesActive) slides = "active";
  else if (slidesDone) slides = "done";
  else if (slideJobs.some((job) => job.status === "error")) slides = "error";

  if (outline !== "waiting" || slides !== "waiting") {
    if (sources === "waiting") sources = "done";
  }
  if (slides !== "waiting" && outline === "waiting") outline = "done";

  return (["sources", "outline", "slides"] as const).map((id) => ({
    id,
    label: LABELS[id],
    estimate: estimate(id),
    state: id === "sources" ? sources : id === "outline" ? outline : slides,
  }));
}

export function pendingStages(dayCount: number): StageView[] {
  return describeStages({
    status: "reading",
    dayCount,
    jobs: [{ stage: "sources", status: "running", dayIndex: 0 }],
  });
}
