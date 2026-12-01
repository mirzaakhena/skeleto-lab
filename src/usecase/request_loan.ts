import type { LoanStage } from "../entity/loan.js";
import { bookAvailabilityOf } from "../entity/book.js";
import type { LoanGateway } from "../gateway/loan_gateway.js";

export type RequestLoanRequest = { readonly loanId: string; readonly bookId: string; readonly memberId: string; readonly now: Date };
export type RequestLoanResponse = { readonly loanId: string; readonly stage: LoanStage };
export type RequestLoan = (request: RequestLoanRequest) => Promise<RequestLoanResponse>;

/**
 * Anggota mengajukan peminjaman
 *
 * Anggota meminta sebuah buku yang sedang tersedia; pustakawan yang menyetujuinya kemudian.
 *
 * @UseCase {"actor": "Anggota", "transitions": [{"state": "LoanStage", "from": null, "to": "Requested", "main": true}]}
 */
export function implRequestLoan(loans: LoanGateway): RequestLoan {
  return async ({ loanId, bookId, memberId, now }) => {
    const book = await loans.findBook(bookId);
    // Step: Buku harus terdaftar
    if (book === undefined) throw new Error(`book ${bookId} does not exist`);
    // Decision 261201150001: Buku yang sedang dipinjam tidak bisa diajukan; anggota menunggu sampai buku dikembalikan. Diputuskan pemilik 2026-12-01.
    // Step: Buku yang sedang dipinjam tidak bisa diajukan
    if (bookAvailabilityOf(book, await loans.loansOfBook(bookId)) === "OnLoan") throw new Error(`book ${bookId} is on loan`);
    // Assumption 261201150002: Waktu datang dari Request, bukan dari konteks, karena use case tidak membaca konteks (UC-11). Menunggu konfirmasi pemilik.
    // Step: Simpan pengajuan
    await loans.saveLoan({ id: loanId, bookId, memberId, requestedAt: now });
    return { loanId, stage: "Requested" };
  };
}
