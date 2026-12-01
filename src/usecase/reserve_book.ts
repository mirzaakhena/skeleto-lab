import { bookAvailabilityOf } from "../entity/book.js";
import { reservationStageOf, type ReservationStage } from "../entity/reservation.js";
import type { LoanGateway } from "../gateway/loan_gateway.js";
import type { ReservationGateway } from "../gateway/reservation_gateway.js";

export type ReserveBookRequest = { readonly reservationId: string; readonly bookId: string; readonly memberId: string; readonly now: Date };
export type ReserveBookResponse = { readonly reservationId: string; readonly stage: ReservationStage };
export type ReserveBook = (request: ReserveBookRequest) => Promise<ReserveBookResponse>;

/**
 * Anggota mereservasi buku
 *
 * Anggota mengantre untuk buku yang sedang dipinjam orang lain.
 *
 * @UseCase {"actor": "Anggota", "transitions": [{"state": "ReservationStage", "from": null, "to": "Waiting", "main": true}]}
 */
export function implReserveBook(loans: LoanGateway, reservations: ReservationGateway): ReserveBook {
  return async ({ reservationId, bookId, memberId, now }) => {
    const book = await loans.findBook(bookId);
    if (book === undefined) throw new Error(`book ${bookId} does not exist`);
    // Decision 261201163001: Hanya buku yang sedang dipinjam yang bisa direservasi; buku yang tersedia langsung diajukan peminjamannya. Diputuskan pemilik 2026-12-01.
    if (bookAvailabilityOf(book, await loans.loansOfBook(bookId)) === "Available") throw new Error(`book ${bookId} is available, request a loan instead`);
    const reservation = { id: reservationId, bookId, memberId, requestedAt: now };
    await reservations.saveReservation(reservation);
    return { reservationId, stage: reservationStageOf(reservation, now) };
  };
}
