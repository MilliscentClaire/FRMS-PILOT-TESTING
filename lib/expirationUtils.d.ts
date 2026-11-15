export declare const EXPIRATION_COMMENT: string;

export function isReservationExpired(
  reservation: {
    status?: string | null;
    timeStart?: string | Date | null;
    timeEnd?: string | Date | null;
  } | null | undefined,
  now?: Date | string | number,
): boolean;

export function expireOverduePendingReservations(
  prisma: any,
  now?: Date,
): Promise<string[]>;
