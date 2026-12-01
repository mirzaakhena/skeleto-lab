import type { Fine } from "../entity/fine.js";

/**
 * Gerbang data denda
 *
 * Menyimpan dan membaca denda.
 *
 * @Gateway {"system": "database"}
 */
export function implFineGateway(): FineGateway {
  const fines = new Map<string, Fine>();
  return {
    async findFine(id) { return fines.get(id); },
    async saveFine(fine) { fines.set(fine.id, fine); },
    async fineOfLoan(loanId) { return [...fines.values()].find((fine) => fine.loanId === loanId); },
  };
}

export type FineGateway = {
  findFine(id: string): Promise<Fine | undefined>;
  saveFine(fine: Fine): Promise<void>;
  fineOfLoan(loanId: string): Promise<Fine | undefined>;
};
