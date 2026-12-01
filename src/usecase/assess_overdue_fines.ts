import type { LoanGateway } from "../gateway/loan_gateway.js";
import type { FineGateway } from "../gateway/fine_gateway.js";

export type AssessOverdueFinesRequest = { readonly now: Date };
export type AssessOverdueFinesResponse = { readonly assessed: number };
export type AssessOverdueFines = (request: AssessOverdueFinesRequest) => Promise<AssessOverdueFinesResponse>;

/**
 * Sistem menagih semua denda yang tertunda
 *
 * Dijalankan penjadwal tiap malam untuk semua peminjaman yang dikembalikan terlambat dan belum ditagih.
 *
 * @UseCase {"actor": "Sistem", "transitions": [{"state": "FineStatus", "from": null, "to": "Unpaid", "main": true}]}
 */
export function implAssessOverdueFines(loans: LoanGateway, fines: FineGateway): AssessOverdueFines {
  return async ({ now }) => {
    // Step: Ambil peminjaman yang dikembalikan terlambat
    const late = await loans.returnedLateLoans();
    let assessed = 0;
    // Step: Untuk tiap peminjaman terlambat
    for (const loan of late) {
      // Step: Lewati yang sudah ditagih
      if ((await fines.fineOfLoan(loan.id)) !== undefined) continue;
      // Step: Tagih denda keterlambatan
      await fines.saveFine({ id: `fine-${loan.id}`, loanId: loan.id, memberId: loan.memberId, amount: 1000, issuedAt: now });
      assessed++;
    }
    return { assessed };
  };
}
