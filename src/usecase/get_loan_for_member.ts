import { loanStageOf, type LoanStage } from "../entity/loan.js";
import type { LoanGateway } from "../gateway/loan_gateway.js";

export type GetLoanForMemberRequest = { readonly loanId: string; readonly memberId: string; readonly now: Date };
export type GetLoanForMemberResponse = { readonly loanId: string; readonly stage: LoanStage; readonly dueAt?: Date };
export type GetLoanForMember = (request: GetLoanForMemberRequest) => Promise<GetLoanForMemberResponse>;

/**
 * Anggota melihat peminjamannya
 *
 * Anggota hanya melihat tahap dan jatuh tempo peminjamannya sendiri.
 *
 * @UseCase {"actor": "Anggota"}
 */
export function implGetLoanForMember(loans: LoanGateway): GetLoanForMember {
  return async ({ loanId, memberId, now }) => {
    const loan = await loans.findLoan(loanId);
    if (loan === undefined || loan.memberId !== memberId) throw new Error(`loan ${loanId} does not exist`);
    return { loanId, stage: loanStageOf(loan, now), dueAt: loan.dueAt };
  };
}
