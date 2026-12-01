import type { Reservation } from "../entity/reservation.js";

/**
 * Gerbang data reservasi
 *
 * Menyimpan dan membaca reservasi.
 *
 * @Gateway {"system": "database"}
 */
export function implReservationGateway(): ReservationGateway {
  const reservations = new Map<string, Reservation>();
  return {
    async findReservation(id) { return reservations.get(id); },
    async saveReservation(reservation) { reservations.set(reservation.id, reservation); },
  };
}

export type ReservationGateway = {
  findReservation(id: string): Promise<Reservation | undefined>;
  saveReservation(reservation: Reservation): Promise<void>;
};
