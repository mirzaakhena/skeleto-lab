import { loanStageOf } from "../entity/loan.js";
import type { LoanGateway } from "../gateway/loan_gateway.js";

export type GetLoanAdviceRequest = { readonly loanId: string; readonly now: Date };
export type GetLoanAdviceResponse = { readonly loanId: string; readonly advice: string };
export type GetLoanAdvice = (request: GetLoanAdviceRequest) => Promise<GetLoanAdviceResponse>;

/**
 * Pustakawan meminta saran tindak lanjut
 *
 * Saran yang diberikan bergantung pada tahap peminjaman saat ini.
 *
 * @UseCase {"actor": "Pustakawan"}
 */
export function implGetLoanAdvice(loans: LoanGateway): GetLoanAdvice {
  return async ({ loanId, now }) => {
    const loan = await loans.findLoan(loanId);
    // Step: Peminjaman harus ada
    if (loan === undefined) throw new Error(`loan ${loanId} does not exist`);
    let advice: string;
    switch (loanStageOf(loan, now)) {
      case "Requested":
        // Step: Menunggu persetujuan pustakawan
        advice = "Setujui atau tolak pengajuan";
        break;
      case "Borrowed":
        // Step: Tunggu buku dikembalikan
        advice = "Tidak ada tindakan";
        break;
      case "Overdue":
        // Step: Hubungi anggota, denda akan ditagih saat dikembalikan
        advice = "Hubungi anggota";
        break;
      default:
        // Step: Tidak ada tindak lanjut
        advice = "Selesai";
    }
    return { loanId, advice };
  };
}
