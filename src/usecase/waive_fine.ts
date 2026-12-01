import { fineStatusOf, type FineStatus } from "../entity/fine.js";
import type { FineGateway } from "../gateway/fine_gateway.js";

export type WaiveFineRequest = { readonly fineId: string; readonly now: Date };
export type WaiveFineResponse = { readonly fineId: string; readonly status: FineStatus };
export type WaiveFine = (request: WaiveFineRequest) => Promise<WaiveFineResponse>;

/**
 * Pustakawan membebaskan denda
 *
 * Tagihan dihapus tanpa pembayaran.
 *
 * @UseCase {"actor": "Pustakawan", "transitions": [{"state": "FineStatus", "from": "Unpaid", "to": "Waived"}]}
 */
export function implWaiveFine(fines: FineGateway): WaiveFine {
  return async ({ fineId, now }) => {
    const fine = await fines.findFine(fineId);
    if (fine === undefined || fineStatusOf(fine) !== "Unpaid") throw new Error(`fine ${fineId} cannot be waived`);
    const waived = { ...fine, waivedAt: now };
    await fines.saveFine(waived);
    return { fineId, status: fineStatusOf(waived) };
  };
}
