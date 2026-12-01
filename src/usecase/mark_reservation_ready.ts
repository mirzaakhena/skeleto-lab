import { reservationStageOf, type ReservationStage } from "../entity/reservation.js";
import type { ReservationGateway } from "../gateway/reservation_gateway.js";

export type MarkReservationReadyRequest = { readonly reservationId: string; readonly now: Date };
export type MarkReservationReadyResponse = { readonly reservationId: string; readonly stage: ReservationStage };
export type MarkReservationReady = (request: MarkReservationReadyRequest) => Promise<MarkReservationReadyResponse>;

/**
 * Pustakawan menyiapkan reservasi
 *
 * Buku sudah kembali dan disisihkan untuk anggota pertama dalam antrean.
 *
 * @UseCase {"actor": "Pustakawan", "transitions": [{"state": "ReservationStage", "from": "Waiting", "to": "Ready", "main": true}]}
 */
export function implMarkReservationReady(reservations: ReservationGateway): MarkReservationReady {
  return async ({ reservationId, now }) => {
    const reservation = await reservations.findReservation(reservationId);
    if (reservation === undefined || reservationStageOf(reservation, now) !== "Waiting") throw new Error(`reservation ${reservationId} is not waiting`);
    // TechDebt 261201163002: Berapa lama reservasi yang siap boleh ditahan? Sekarang dua hari tanpa keputusan pemilik.
    const ready = { ...reservation, readyAt: now };
    await reservations.saveReservation(ready);
    return { reservationId, stage: reservationStageOf(ready, now) };
  };
}
