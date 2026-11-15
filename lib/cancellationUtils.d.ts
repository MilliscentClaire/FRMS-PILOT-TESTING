export function formatRequesterRoleLabel(role?: string | null): string;
export function buildCancellationComment(
  user?: { name?: string | null; role?: string | null } | null,
  reason?: string | null,
): string;
export function cancelReservation(params: {
  prisma: any;
  reservationId: string;
  actorUser?: { id?: string; name?: string; email?: string; role?: string } | null;
  reason?: string;
  findApproversByStage?: (stage: any, requesterDept?: string) => Promise<any[]>;
}): Promise<{ ok: boolean; status: number; error?: string; reservation?: any }>;
