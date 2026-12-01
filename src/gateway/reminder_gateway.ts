/**
 * Gerbang pengingat
 *
 * Mengirim pengingat jatuh tempo ke anggota.
 *
 * @Gateway {"system": "email"}
 */
export function implReminderGateway(): ReminderGateway {
  const scheduled: { loanId: string; at: Date }[] = [];
  return { async schedule(loanId, at) { scheduled.push({ loanId, at }); } };
}

export type ReminderGateway = { schedule(loanId: string, at: Date): Promise<void> };
