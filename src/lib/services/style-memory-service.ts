import { err, ok, type AppError, type Result } from "@/lib/domain/result";
import type {
  StyleSampleType,
  TeacherPreferences,
  TeacherProfile,
  TeacherProfileRepository,
} from "@/lib/ports/teacher-profile-repository";

const MAX_STYLE_SUMMARY_CHARS = 2_000;

export class StyleMemoryService {
  constructor(private readonly profiles: TeacherProfileRepository) {}

  async getProfile(userId: string): Promise<Result<TeacherProfile | null, AppError>> {
    if (!userId) return err("UNAUTHORIZED", "Sign in to load your teaching style profile.");
    return this.profiles.getProfile(userId);
  }

  async saveStyleSample(input: {
    userId: string;
    styleSummary: string;
    sampleName: string;
    sampleType: StyleSampleType;
  }): Promise<Result<TeacherProfile, AppError>> {
    if (!input.userId) return err("UNAUTHORIZED", "Sign in to save your teaching style.");
    const cleanSummary = input.styleSummary.replace(/\s+/g, " ").trim().slice(0, MAX_STYLE_SUMMARY_CHARS);
    if (!cleanSummary) {
      return err("VALIDATION_ERROR", "Style summary cannot be empty.");
    }
    const cleanName = input.sampleName.trim().slice(0, 160) || `sample.${input.sampleType}`;
    return this.profiles.upsertProfile({
      userId: input.userId,
      styleSummary: cleanSummary,
      styleSampleName: cleanName,
      styleSampleType: input.sampleType,
    });
  }

  async clearStyleSample(userId: string): Promise<Result<TeacherProfile, AppError>> {
    if (!userId) return err("UNAUTHORIZED", "Sign in to update your teaching style.");
    return this.profiles.upsertProfile({
      userId,
      styleSummary: null,
      styleSampleName: null,
      styleSampleType: null,
    });
  }

  async updatePreferences(
    userId: string,
    preferences: Partial<TeacherPreferences>,
  ): Promise<Result<TeacherProfile, AppError>> {
    if (!userId) return err("UNAUTHORIZED", "Sign in to update preferences.");
    if (preferences.defaultClassMinutes !== undefined) {
      const mins = preferences.defaultClassMinutes;
      if (!Number.isFinite(mins) || mins < 10 || mins > 180) {
        return err("VALIDATION_ERROR", "Class length must be between 10 and 180 minutes.");
      }
    }
    if (preferences.defaultDayCount !== undefined) {
      const days = preferences.defaultDayCount;
      if (!Number.isInteger(days) || days < 1 || days > 5) {
        return err("VALIDATION_ERROR", "Default day count must be between 1 and 5.");
      }
    }
    const existing = await this.profiles.getProfile(userId);
    if (!existing.ok) return existing;
    const merged: TeacherPreferences = {
      ...(existing.value?.preferences ?? {}),
      ...preferences,
    };
    return this.profiles.upsertProfile({
      userId,
      preferences: merged,
    });
  }
}
