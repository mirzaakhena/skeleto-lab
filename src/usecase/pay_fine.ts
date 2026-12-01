import { fineStatusOf, type FineStatus } from "../entity/fine.js";
import type { FineGateway } from "../gateway/fine_gateway.js";

export type PayFineRequest = { readonly fineId: string; readonly now: Date };
export type PayFineResponse = { readonly fineId: string; readonly status: FineStatus };
export type PayFine = (request: PayFineRequest) => Promise<PayFineResponse>;

/**
 * Anggota membayar denda
 *
 * Denda yang belum dibayar menjadi lunas.
 *
 * @UseCase {"actor": "Anggota", "transitions": [{"state": "FineStatus", "from": "Unpaid", "to": "Paid", "main": true}]}
 */
export function implPayFine(fines: FineGateway): PayFine {
  return async ({ fineId, now }) => {
    const fine = await fines.findFine(fineId);
    if (fine === undefined || fineStatusOf(fine) !== "Unpaid") throw new Error(`fine ${fineId} cannot be paid`);
    const paid = { ...fine, paidAt: now };
    await fines.saveFine(paid);
    return { fineId, status: fineStatusOf(paid) };
  };
}
