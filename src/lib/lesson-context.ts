import { z } from "zod";
import { parseTeachingField } from "./home";

/** About one slide for every 3 minutes 45 seconds of class. 45 minutes is about 12 slides. */
export function estimatedSlides(minutes: number): number {
  return Math.max(3, Math.round(minutes / 3.75));
}

export const SLIDE_COUNT = { min: 4, max: 30 } as const;

/** Clamp a teacher-chosen slide count to 4..30. Returns undefined when it isn't a usable number. */
export function clampSlideCount(value: unknown): number | undefined {
  const n = typeof value === "string" && value.trim() ? Number(value) : value;
  if (typeof n !== "number" || !Number.isFinite(n)) return undefined;
  return Math.max(SLIDE_COUNT.min, Math.min(SLIDE_COUNT.max, Math.round(n)));
}

/** Slides to write for one day: the teacher's count when set, otherwise the class-length estimate. */
export function deckSlideTarget(input: { slideCount?: number | null; lessonContext?: LessonContext | null }): number | undefined {
  return clampSlideCount(input.slideCount) ?? requestedSlides(input.lessonContext);
}

export function requestedSlides(context?: LessonContext | null) {
  const minutes = context?.classMinutes;
  return minutes == null ? undefined : estimatedSlides(Math.max(15, Math.min(90, minutes)));
}

export function classLengthLabel(minutes: number): string {
  return `${minutes} min · ~${estimatedSlides(minutes)} slides`;
}

const classMinutesSchema = z
  .number()
  .int()
  .refine((value) => value >= 15 && value <= 90 && value % 5 === 0, "Choose a class length from 15 to 90 minutes.");

export const lessonContextSchema = z.object({
  topic: z.string().max(140).nullable(),
  level: z.string().max(80).nullable(),
  slideLanguage: z.string().max(80).nullable(),
  textDensity: z.enum(["light", "balanced", "detailed"]).nullable(),
  learningGoals: z.string().max(800).nullable(),
  classMinutes: classMinutesSchema.nullable(),
  dayCount: z.number().int().min(1).max(5).nullable(),
  sourceLinks: z.array(z.string().max(2000)).max(3),
  sourceFiles: z.array(z.object({ name: z.string().max(180), storagePath: z.string().max(500).nullable() })).max(2),
  priorKnowledge: z.string().max(2000).nullable(),
  keyVocabulary: z.string().max(800).nullable(),
  curriculum: z.string().max(2000).nullable(),
  sourcePolicy: z.enum(["sources-only", "general-knowledge"]).nullable(),
  teachingStyle: z.string().max(1600).nullable().optional().default(null),
});

export type LessonContext = z.infer<typeof lessonContextSchema>;

const DENSITY_LABEL = { light: "Light", balanced: "Balanced", detailed: "Detailed" } as const;

export function emptyLessonContext(): LessonContext {
  return {
    topic: null,
    level: null,
    slideLanguage: null,
    textDensity: null,
    learningGoals: null,
    classMinutes: null,
    dayCount: null,
    sourceLinks: [],
    sourceFiles: [],
    priorKnowledge: null,
    keyVocabulary: null,
    curriculum: null,
    sourcePolicy: null,
    teachingStyle: null,
  };
}

export function isLessonContextEmpty(context: LessonContext): boolean {
  return (
    context.topic === null &&
    context.level === null &&
    context.slideLanguage === null &&
    context.textDensity === null &&
    context.learningGoals === null &&
    context.classMinutes === null &&
    context.dayCount === null &&
    context.sourceLinks.length === 0 &&
    context.sourceFiles.length === 0 &&
    context.priorKnowledge === null &&
    context.keyVocabulary === null &&
    context.curriculum === null &&
    context.sourcePolicy === null &&
    (context.teachingStyle ?? null) === null
  );
}

function textOrNull(value: unknown, max: number): string | null {
  const text = String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
  return text || null;
}

export function lessonContextFromForm(
  formData: FormData,
  options: { prefix?: string; dayCount?: number | null } = {},
): { ok: true; value: LessonContext | null } | { ok: false; error: string } {
  const prefix = options.prefix ?? "";
  const read = (name: string) => formData.get(prefix ? `${prefix}${name[0]!.toUpperCase()}${name.slice(1)}` : name);
  const sourceText = String(read("sourceLinks") ?? "");
  if (/http:\/\//i.test(sourceText)) return { ok: false, error: "Links need to start with https://." };
  const links = parseTeachingField(sourceText).urls;
  if (links.length > 3) return { ok: false, error: "Paste up to 3 links." };
  for (const link of links) {
    try {
      if (new URL(link).protocol !== "https:") return { ok: false, error: "Links need to start with https://." };
    } catch {
      return { ok: false, error: "One of those links needs to start with https://." };
    }
  }
  const density = textOrNull(read("textDensity"), 20);
  const policy = textOrNull(read("sourcePolicy"), 40);
  const minutesRaw = textOrNull(read("classMinutes"), 4);
  const minutes = minutesRaw === null ? null : Number(minutesRaw);
  const candidate: LessonContext = {
    topic: textOrNull(read("topic"), 140),
    level: textOrNull(read("level"), 80),
    slideLanguage: textOrNull(read("slideLanguage"), 80),
    textDensity: density === "light" || density === "balanced" || density === "detailed" ? density : null,
    learningGoals: textOrNull(read("learningGoals"), 800),
    classMinutes: minutes,
    dayCount: options.dayCount ?? null,
    sourceLinks: links,
    sourceFiles: [],
    priorKnowledge: textOrNull(read("extraInstructions") ?? read("priorKnowledge"), 800),
    keyVocabulary: textOrNull(read("keyVocabulary"), 800),
    curriculum: textOrNull(read("curriculum"), 2000),
    sourcePolicy: policy === "sources-only" || policy === "general-knowledge" ? policy : null,
    teachingStyle: textOrNull(read("teachingStyle"), 1600),
  };
  if (density && candidate.textDensity === null) return { ok: false, error: "Choose a text density from the list." };
  if (policy && candidate.sourcePolicy === null) return { ok: false, error: "Choose how sources should be used." };
  const parsed = lessonContextSchema.safeParse(candidate);
  if (!parsed.success) return { ok: false, error: "Check the lesson context and try again." };
  return { ok: true, value: isLessonContextEmpty(parsed.data) ? null : parsed.data };
}

export function readLessonContext(value: unknown): LessonContext | null {
  if (value == null) return null;
  const parsed = lessonContextSchema.safeParse(value);
  if (!parsed.success || isLessonContextEmpty(parsed.data)) return null;
  return parsed.data;
}

/** Prompt text for later outline, slide, regeneration and image calls. Unset fields are left out. */
export function lessonContextToPrompt(context: LessonContext | null | undefined): string {
  if (!context) return "";
  const lines: string[] = [];
  if (context.topic) lines.push(`Topic: ${context.topic}`);
  if (context.level) lines.push(`Student age / level: ${context.level}`);
  if (context.slideLanguage) lines.push(`Slide language: ${context.slideLanguage}`);
  if (context.textDensity) lines.push(`Text density: ${DENSITY_LABEL[context.textDensity]}`);
  if (context.learningGoals) lines.push(`Learning goals: ${context.learningGoals}`);
  if (context.classMinutes !== null) {
    lines.push(`Class length: ${context.classMinutes} minutes (about ${estimatedSlides(context.classMinutes)} slides)`);
  }
  if (context.dayCount !== null) lines.push(`Days: ${context.dayCount}`);
  const sources = [...context.sourceLinks, ...context.sourceFiles.map((file) => file.name)];
  if (sources.length > 0) {
    lines.push("Sources:");
    for (const source of sources) lines.push(`- ${source}`);
  }
  if (context.priorKnowledge) lines.push(`Extra instructions: ${context.priorKnowledge}`);
  if (context.keyVocabulary) lines.push(`Key vocabulary: ${context.keyVocabulary}`);
  if (context.curriculum) lines.push(`Curriculum or standard: ${context.curriculum}`);
  if (context.sourcePolicy === "sources-only") lines.push("Use only my sources");
  if (context.sourcePolicy === "general-knowledge") lines.push("May add general knowledge");
  if (context.teachingStyle) lines.push(`Teacher's style sample: ${context.teachingStyle}`);
  return lines.join("\n");
}
