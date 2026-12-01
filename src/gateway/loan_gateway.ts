import type { Book } from "../entity/book.js";
import type { Loan } from "../entity/loan.js";

/**
 * Gerbang data peminjaman
 *
 * Menyimpan dan membaca buku dan peminjaman.
 *
 * @Gateway {"system": "database"}
 */
export function implLoanGateway(): LoanGateway {
  const books = new Map<string, Book>();
  const loans = new Map<string, Loan>();
  return {
    async findBook(id) { return books.get(id); },
    async findLoan(id) { return loans.get(id); },
    async loansOfBook(bookId) { return [...loans.values()].filter((loan) => loan.bookId === bookId); },
    async saveLoan(loan) { loans.set(loan.id, loan); },
    async returnedLateLoans() { return [...loans.values()].filter((loan) => loan.returnedAt !== undefined && loan.dueAt !== undefined && loan.returnedAt.getTime() > loan.dueAt.getTime()); },
  };
}

export type LoanGateway = {
  findBook(id: string): Promise<Book | undefined>;
  findLoan(id: string): Promise<Loan | undefined>;
  loansOfBook(bookId: string): Promise<readonly Loan[]>;
  saveLoan(loan: Loan): Promise<void>;
  returnedLateLoans(): Promise<readonly Loan[]>;
};
