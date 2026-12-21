import type { UsageEvent } from "@/lib/ai/types";

export type ModelTask =
  | "outline"
  | "deck_generation"
  | "image_generation"
  | "style_summary"
  | "text_edit"
  | "animation_spec";

export type ImageQuality = "low" | "medium" | "high";

export interface ModelRoute {
  task: ModelTask;
  model: string;
  tier: "primary" | "fast" | "image";
  imageQuality?: ImageQuality;
  /** Quota weight per generated image (high quality is opt-in and tighter-capped). */
  imageQuotaWeight?: number;
}

export interface ModelRouter {
  resolve(task: ModelTask): ModelRoute;
  resolveOperation(operation: UsageEvent["operation"]): ModelRoute;
}

export interface ModelRouterEnv {
  HOMEROOM_MODEL_PRIMARY?: string;
  OPENAI_MODEL?: string;
  HOMEROOM_MODEL_FAST?: string;
  HOMEROOM_IMAGE_MODEL?: string;
  HOMEROOM_IMAGE_QUALITY?: string;
  [key: string]: string | undefined;
}

export const DEFAULT_PRIMARY_MODEL = "gpt-5.4-mini";
export const DEFAULT_FAST_MODEL = "gpt-4.1-nano";
export const DEFAULT_IMAGE_MODEL = "gpt-image-2";
export const DEFAULT_IMAGE_QUALITY: ImageQuality = "medium";

export function parseImageQuality(raw?: string): ImageQuality {
  const clean = (raw ?? "").trim().toLowerCase();
  if (clean === "low" || clean === "medium" || clean === "high") return clean;
  return DEFAULT_IMAGE_QUALITY;
}

export function imageQuotaWeight(quality: ImageQuality): number {
  switch (quality) {
    case "high":
      return 4; // High quality is opt-in and tighter-capped against monthly quota
    case "medium":
      return 1;
    case "low":
      return 1;
  }
}

export function operationToModelTask(operation: UsageEvent["operation"]): ModelTask {
  switch (operation) {
    case "generateOutline":
      return "outline";
    case "generateDeck":
    case "generateSlide":
      return "deck_generation";
    case "generateIllustration":
      return "image_generation";
    case "suggestAnimations":
      return "animation_spec";
    case "regenerateSlides":
    case "regenerateElements":
    case "regenerateText":
    case "chatEdit":
    default:
      return "text_edit";
  }
}

export class EnvModelRouter implements ModelRouter {
  private readonly primaryModel: string;
  private readonly fastModel: string;
  private readonly imageModel: string;
  private readonly imageQuality: ImageQuality;

  constructor(env: ModelRouterEnv = process.env) {
    this.primaryModel =
      env.HOMEROOM_MODEL_PRIMARY?.trim() || env.OPENAI_MODEL?.trim() || DEFAULT_PRIMARY_MODEL;
    this.fastModel = env.HOMEROOM_MODEL_FAST?.trim() || DEFAULT_FAST_MODEL;
    this.imageModel = env.HOMEROOM_IMAGE_MODEL?.trim() || DEFAULT_IMAGE_MODEL;
    this.imageQuality = parseImageQuality(env.HOMEROOM_IMAGE_QUALITY);
  }

  resolve(task: ModelTask): ModelRoute {
    switch (task) {
      case "outline":
      case "deck_generation":
        return { task, model: this.primaryModel, tier: "primary" };
      case "text_edit":
      case "style_summary":
      case "animation_spec":
        return { task, model: this.fastModel, tier: "fast" };
      case "image_generation":
        return {
          task,
          model: this.imageModel,
          tier: "image",
          imageQuality: this.imageQuality,
          imageQuotaWeight: imageQuotaWeight(this.imageQuality),
        };
    }
  }

  resolveOperation(operation: UsageEvent["operation"]): ModelRoute {
    return this.resolve(operationToModelTask(operation));
  }
}

export function createModelRouter(env?: ModelRouterEnv): ModelRouter {
  return new EnvModelRouter(env);
}
