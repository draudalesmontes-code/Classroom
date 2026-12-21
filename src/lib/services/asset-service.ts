import { err, type AppError, type Result } from "@/lib/domain/result";
import { validateUploadedFile } from "@/lib/domain/upload-validation";
import type { AssetStorage, StoredAsset } from "@/lib/ports/asset-storage";

export const MAX_IMAGE_ASSET_BYTES = 5 * 1024 * 1024;

export class AssetService {
  constructor(private readonly storage: AssetStorage) {}

  async uploadImage(input: {
    userId: string;
    deckId?: string;
    filename: string;
    claimedMime?: string;
    bytes: Uint8Array;
    maxBytes?: number;
  }): Promise<Result<StoredAsset, AppError>> {
    if (!input.userId) return err("UNAUTHORIZED", "Sign in to upload images.");

    const validated = await validateUploadedFile({
      bytes: input.bytes,
      filename: input.filename,
      claimedMime: input.claimedMime,
      allowed: ["png", "jpeg", "webp"],
      maxBytes: input.maxBytes ?? MAX_IMAGE_ASSET_BYTES,
    });
    if (!validated.ok) return validated;

    return this.storage.upload({
      userId: input.userId,
      deckId: input.deckId,
      filename: input.filename,
      mimeType: validated.value.mimeType,
      bytes: validated.value.bytes,
    });
  }

  async storeAiIllustration(input: {
    userId: string;
    deckId?: string;
    base64Png: string;
    description?: string;
  }): Promise<Result<StoredAsset, AppError>> {
    if (!input.userId) return err("UNAUTHORIZED", "Sign in to store illustrations.");
    const raw = input.base64Png.replace(/^data:image\/png;base64,/i, "").trim();
    if (!raw) return err("VALIDATION_ERROR", "Illustration payload is empty.");

    const bytes = new Uint8Array(Buffer.from(raw, "base64"));
    const slug = (input.description ?? "illustration")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "illustration";

    return this.uploadImage({
      userId: input.userId,
      deckId: input.deckId,
      filename: `ai-${slug}.png`,
      claimedMime: "image/png",
      bytes,
    });
  }

  async createSignedUrl(userId: string, path: string, expiresInSeconds = 3600): Promise<Result<string, AppError>> {
    if (!userId) return err("UNAUTHORIZED", "Sign in to view stored assets.");
    return this.storage.createSignedUrl(userId, path, expiresInSeconds);
  }

  async removeAssets(userId: string, paths: string[]): Promise<Result<void, AppError>> {
    if (!userId) return err("UNAUTHORIZED", "Sign in to delete assets.");
    if (!paths.length) return { ok: true, value: undefined };
    return this.storage.remove(userId, paths);
  }
}
