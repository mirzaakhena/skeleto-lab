import { reservationStageOf, type ReservationStage } from "../entity/reservation.js";
import type { ReservationGateway } from "../gateway/reservation_gateway.js";

export type CancelReservationRequest = { readonly reservationId: string; readonly now: Date };
export type CancelReservationResponse = { readonly reservationId: string; readonly stage: ReservationStage };
export type CancelReservation = (request: CancelReservationRequest) => Promise<CancelReservationResponse>;

/**
 * Anggota membatalkan reservasi
 *
 * Berlaku selama masih menunggu atau siap diambil.
 *
 * @UseCase {"actor": "Anggota", "transitions": [{"state": "ReservationStage", "from": ["Waiting", "Ready"], "to": "Cancelled"}]}
 */
export function implCancelReservation(reservations: ReservationGateway): CancelReservation {
  return async ({ reservationId, now }) => {
    const reservation = await reservations.findReservation(reservationId);
    const stage = reservation === undefined ? undefined : reservationStageOf(reservation, now);
    if (reservation === undefined || (stage !== "Waiting" && stage !== "Ready")) throw new Error(`reservation ${reservationId} cannot be cancelled`);
    const cancelled = { ...reservation, closedAt: now, closedAs: "Cancelled" as const };
    await reservations.saveReservation(cancelled);
    return { reservationId, stage: reservationStageOf(cancelled, now) };
  };
}
