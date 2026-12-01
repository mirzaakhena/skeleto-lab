export type ExtendLoanRequest = { readonly loanId: string; readonly now: Date };
export type ExtendLoanResponse = { readonly loanId: string; readonly dueAt: Date };
export type ExtendLoan = (request: ExtendLoanRequest) => Promise<ExtendLoanResponse>;

/**
 * Anggota memperpanjang peminjaman
 *
 * Menambah masa pinjam sekali sebelum jatuh tempo.
 *
 * @UseCase {"actor": "Anggota", "transitions": [{"state": "LoanStage", "from": "Borrowed", "to": "Borrowed"}]}
 */
export function implExtendLoan(): ExtendLoan {
  // TechDebt Planned Loans: perpanjangan belum dibangun; aturan berapa kali dan berapa hari belum diputuskan.
  return async () => {
    throw new Error("not implemented");
  };
}
