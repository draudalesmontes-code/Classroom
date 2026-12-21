import type { Result, AppError } from "@/lib/domain/result";

export type QuotaKind = "usd" | "image";
export type QuotaStatus = "reserved" | "committed" | "released";

export interface QuotaReservation {
  reservationId: string;
  status: QuotaStatus;
  used?: number;
  cap?: number;
  idempotent: boolean;
}

export interface ReserveQuotaInput {
  userId: string;
  kind: QuotaKind;
  amount: number;
  cap: number;
  windowStartIso: string;
  idempotencyKey: string;
}

export interface QuotaRepository {
  reserve(input: ReserveQuotaInput): Promise<Result<QuotaReservation, AppError>>;
  commit(userId: string, reservationId: string, actualAmount?: number): Promise<Result<void, AppError>>;
  release(userId: string, reservationId: string): Promise<Result<void, AppError>>;
}
