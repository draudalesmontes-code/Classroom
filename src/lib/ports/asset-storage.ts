import type { Result, AppError } from "@/lib/domain/result";

export interface UploadAssetInput {
  userId: string;
  deckId?: string;
  filename: string;
  mimeType: string;
  bytes: Uint8Array;
}

export interface StoredAsset {
  /** Storage object path (e.g. "<userId>/<deckId>/<uuid>.png") or data URL in demo mode. */
  path: string;
  /** Display URL (signed URL in Supabase mode, data URL in demo mode). */
  url: string;
  mimeType: string;
  bytes: number;
}

export interface AssetStorage {
  upload(input: UploadAssetInput): Promise<Result<StoredAsset, AppError>>;
  createSignedUrl(userId: string, path: string, expiresInSeconds?: number): Promise<Result<string, AppError>>;
  remove(userId: string, paths: string[]): Promise<Result<void, AppError>>;
}
