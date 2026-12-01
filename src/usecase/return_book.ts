import { giveBack, loanStageOf, type LoanStage } from "../entity/loan.js";
import type { LoanGateway } from "../gateway/loan_gateway.js";

export type ReturnBookRequest = { readonly loanId: string; readonly now: Date };
export type ReturnBookResponse = { readonly loanId: string; readonly stage: LoanStage };
export type ReturnBook = (request: ReturnBookRequest) => Promise<ReturnBookResponse>;

/**
 * Anggota mengembalikan buku
 *
 * Berlaku juga untuk peminjaman yang sudah terlambat; keterlambatan tidak menolak pengembalian.
 *
 * @UseCase {"actor": "Anggota", "transitions": [{"state": "LoanStage", "from": ["Borrowed", "Overdue"], "to": "Returned", "main": true}, {"state": "BookAvailability", "from": "OnLoan", "to": "Available", "main": true}]}
 */
export function implReturnBook(loans: LoanGateway): ReturnBook {
  return async ({ loanId, now }) => {
    const loan = await loans.findLoan(loanId);
    if (loan === undefined) throw new Error(`loan ${loanId} does not exist`);
    const returned = giveBack(loan, now);
    await loans.saveLoan(returned);
    return { loanId, stage: loanStageOf(returned, now) };
  };
}
