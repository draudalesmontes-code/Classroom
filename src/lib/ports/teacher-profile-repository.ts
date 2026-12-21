import type { Result, AppError } from "@/lib/domain/result";
import type { DeckThemeId } from "@/lib/editor/themes";

export type StyleSampleType = "pptx" | "pdf";

export interface TeacherPreferences {
  defaultTheme?: DeckThemeId;
  defaultClassMinutes?: number;
  defaultAgeRange?: string;
  defaultDeckKind?: "deck" | "week";
  defaultDayCount?: number;
}

export interface TeacherProfile {
  userId: string;
  styleSummary: string | null;
  styleSampleName: string | null;
  styleSampleType: StyleSampleType | null;
  preferences: TeacherPreferences;
  updatedAt: string;
}

export interface UpsertTeacherProfileInput {
  userId: string;
  styleSummary?: string | null;
  styleSampleName?: string | null;
  styleSampleType?: StyleSampleType | null;
  preferences?: Partial<TeacherPreferences>;
}

export interface TeacherProfileRepository {
  getProfile(userId: string): Promise<Result<TeacherProfile | null, AppError>>;
  upsertProfile(input: UpsertTeacherProfileInput): Promise<Result<TeacherProfile, AppError>>;
}
