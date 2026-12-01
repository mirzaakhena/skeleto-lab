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
  };
}

export type FineGateway = {
  findFine(id: string): Promise<Fine | undefined>;
  saveFine(fine: Fine): Promise<void>;
};
