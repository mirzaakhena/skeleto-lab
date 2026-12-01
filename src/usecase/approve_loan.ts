import { approve, loanStageOf, type LoanStage } from "../entity/loan.js";
import type { LoanGateway } from "../gateway/loan_gateway.js";
import type { ReminderGateway } from "../gateway/reminder_gateway.js";

export type ApproveLoanRequest = { readonly loanId: string; readonly now: Date };
export type ApproveLoanResponse = { readonly loanId: string; readonly stage: LoanStage; readonly dueAt: Date; readonly reminded: boolean };
export type ApproveLoan = (request: ApproveLoanRequest) => Promise<ApproveLoanResponse>;

/**
 * Pustakawan menyetujui peminjaman
 *
 * Buku diserahkan, masa pinjam dimulai, dan pengingat jatuh tempo dijadwalkan.
 *
 * @UseCase {"actor": "Pustakawan", "transitions": [{"state": "LoanStage", "from": "Requested", "to": "Borrowed", "main": true}]}
 */
export function implApproveLoan(loans: LoanGateway, reminders: ReminderGateway): ApproveLoan {
  return async ({ loanId, now }) => {
    const loan = await loans.findLoan(loanId);
    // Step: Peminjaman harus ada
    if (loan === undefined) throw new Error(`loan ${loanId} does not exist`);
    // Recommendation 261201150004: Batasi 3 buku per anggota sekaligus, sama seperti perpustakaan umum lain. Menunggu keputusan pemilik atas 261201150003.
    // TechDebt 261201150003: Bolehkah satu anggota meminjam lebih dari 3 buku sekaligus? Belum diputuskan; sekarang tanpa batas.
    // Step: Mulai masa pinjam dan hitung jatuh tempo
    const approved = approve(loan, now);
    await loans.saveLoan(approved);
    let reminded = true;
    try {
      // Step: Jadwalkan pengingat jatuh tempo
      await reminders.schedule(loanId, approved.dueAt as Date);
    } catch {
      // Step: Pengingat gagal, persetujuan tetap berlaku
      reminded = false;
    }
    return { loanId, stage: loanStageOf(approved, now), dueAt: approved.dueAt as Date, reminded };
  };
}
