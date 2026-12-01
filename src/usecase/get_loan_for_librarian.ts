import { loanStageOf, type LoanStage } from "../entity/loan.js";
import type { LoanGateway } from "../gateway/loan_gateway.js";

export type GetLoanForLibrarianRequest = { readonly loanId: string; readonly now: Date };
export type GetLoanForLibrarianResponse = { readonly loanId: string; readonly memberId: string; readonly bookId: string; readonly stage: LoanStage };
export type GetLoanForLibrarian = (request: GetLoanForLibrarianRequest) => Promise<GetLoanForLibrarianResponse>;

/**
 * Pustakawan melihat peminjaman
 *
 * Pustakawan melihat siapa meminjam buku apa dan di tahap mana.
 *
 * @UseCase {"actor": "Pustakawan"}
 */
export function implGetLoanForLibrarian(loans: LoanGateway): GetLoanForLibrarian {
  return async ({ loanId, now }) => {
    const loan = await loans.findLoan(loanId);
    if (loan === undefined) throw new Error(`loan ${loanId} does not exist`);
    return { loanId, memberId: loan.memberId, bookId: loan.bookId, stage: loanStageOf(loan, now) };
  };
}
