import "server-only";

import { SlidingWindowRateLimiter } from "@/lib/domain/rate-limiter";
import {
  SupabaseAssetStorage,
  SupabaseDeckRepository,
  SupabaseQuotaRepository,
  SupabaseRevisionRepository,
  SupabaseTeacherProfileRepository,
} from "@/lib/adapters/supabase";
import { AssetService } from "@/lib/services/asset-service";
import { AutosaveService } from "@/lib/services/autosave-service";
import { QuotaService } from "@/lib/services/quota-service";
import { StyleMemoryService } from "@/lib/services/style-memory-service";

export interface AppServices {
  autosave: AutosaveService;
  quota: QuotaService;
  styleMemory: StyleMemoryService;
  assets: AssetService;
  rateLimiter: SlidingWindowRateLimiter;
}

const sharedRateLimiter = new SlidingWindowRateLimiter();

let cachedServices: AppServices | null = null;

/** Composition root wiring concrete Supabase adapters into application services. */
export function getServices(): AppServices {
  if (cachedServices) return cachedServices;

  const deckRepo = new SupabaseDeckRepository();
  const revisionRepo = new SupabaseRevisionRepository();
  const profileRepo = new SupabaseTeacherProfileRepository();
  const quotaRepo = new SupabaseQuotaRepository();
  const assetStorage = new SupabaseAssetStorage();

  cachedServices = {
    autosave: new AutosaveService(deckRepo, revisionRepo),
    quota: new QuotaService(quotaRepo, sharedRateLimiter),
    styleMemory: new StyleMemoryService(profileRepo),
    assets: new AssetService(assetStorage),
    rateLimiter: sharedRateLimiter,
  };

  return cachedServices;
}
