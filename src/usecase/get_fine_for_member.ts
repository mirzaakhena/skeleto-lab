import { fineStatusOf, type FineStatus } from "../entity/fine.js";
import type { FineGateway } from "../gateway/fine_gateway.js";

export type GetFineForMemberRequest = { readonly fineId: string; readonly memberId: string };
export type GetFineForMemberResponse = { readonly fineId: string; readonly status: FineStatus; readonly amount: number };
export type GetFineForMember = (request: GetFineForMemberRequest) => Promise<GetFineForMemberResponse>;

/**
 * Anggota melihat dendanya
 *
 * Anggota hanya melihat denda atas namanya sendiri.
 *
 * @UseCase {"actor": "Anggota"}
 */
export function implGetFineForMember(fines: FineGateway): GetFineForMember {
  return async ({ fineId, memberId }) => {
    const fine = await fines.findFine(fineId);
    if (fine === undefined || fine.memberId !== memberId) throw new Error(`fine ${fineId} does not exist`);
    return { fineId, status: fineStatusOf(fine), amount: fine.amount };
  };
}
