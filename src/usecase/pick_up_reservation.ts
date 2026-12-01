import { reservationStageOf, type ReservationStage } from "../entity/reservation.js";
import type { ReservationGateway } from "../gateway/reservation_gateway.js";

export type PickUpReservationRequest = { readonly reservationId: string; readonly now: Date };
export type PickUpReservationResponse = { readonly reservationId: string; readonly stage: ReservationStage };
export type PickUpReservation = (request: PickUpReservationRequest) => Promise<PickUpReservationResponse>;

/**
 * Anggota mengambil reservasi
 *
 * Buku yang disisihkan diambil sebelum kedaluwarsa.
 *
 * @UseCase {"actor": "Anggota", "transitions": [{"state": "ReservationStage", "from": "Ready", "to": "Fulfilled", "main": true}]}
 */
export function implPickUpReservation(reservations: ReservationGateway): PickUpReservation {
  return async ({ reservationId, now }) => {
    const reservation = await reservations.findReservation(reservationId);
    if (reservation === undefined || reservationStageOf(reservation, now) !== "Ready") throw new Error(`reservation ${reservationId} is not ready`);
    const fulfilled = { ...reservation, closedAt: now, closedAs: "Fulfilled" as const };
    await reservations.saveReservation(fulfilled);
    return { reservationId, stage: reservationStageOf(fulfilled, now) };
  };
}
