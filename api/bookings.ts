import type { VercelRequest, VercelResponse } from '@vercel/node';
import { PrismaClient } from '@prisma/client';
import { verifyToken } from '../lib/auth.js';
import { createBookingSchema } from '../lib/schemas.js';
import { isSameDepartment, resolveSponsorRouting } from '../lib/departmentUtils.js';
import { resolveStudentBookingIdentity } from '../lib/sponsorRoutingUtils.js';
import { findBookingConflict, formatConflictMessage } from '../lib/conflictUtils.js';
import { expireOverduePendingReservations } from '../lib/expirationUtils.js';
import { cancelReservation } from '../lib/cancellationUtils.js';
import {
  formatResourceConflictMessage,
  resolveRequestedResources,
  validateResourceAvailability,
} from '../lib/resourceAvailabilityUtils.js';
import { normalizeInitialWorkflowStages } from '../lib/paymentBillingUtils.js';

const prisma = new PrismaClient();

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const tokenUser = verifyToken(req);
  if (!tokenUser) return res.status(401).json({ error: 'Unauthorized' });
  // --- GET: Fetch all reservations with relations ---
  if (req.method === 'GET') {
    try {
      await expireOverduePendingReservations(prisma);
      const reservations = await prisma.reservation.findMany({
        include: {
          user: true,
          facility: true,
          workflowStages: { orderBy: { stageOrder: 'asc' } },
          personnel: true,
          resourceRequests: { include: { resource: true } },
          payments: true
        },
        orderBy: { createdAt: 'desc' }
      });
      return res.status(200).json(reservations);
    } catch (error: any) {
      return res.status(500).json({ error: 'Failed to fetch bookings', details: String(error) });
    }
  }

  // --- POST: Create a new reservation ---
  if (req.method === 'POST') {
    try {
      const parsed = createBookingSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Validation failed', details: parsed.error.format() });
      }
      
      const {
        purpose, activityType, expectedAttendees, suspendClasses,
        timeStart, timeEnd, dates, dateTimes, userEmail, facilityName,
        workflowStages, personnelNeeded, equipmentRequests,
        adviserName, adviserEmail, layoutFileUrl, layoutDescription, agreedToGuidelines
      } = parsed.data;

      // Try exact match first, then fuzzy match on the display name
      let facility = await prisma.facility.findFirst({ where: { name: { equals: facilityName, mode: 'insensitive' } } });
      if (!facility) {
        // Fallback: search by partial name (e.g. "Auditorium" matches "Main Auditorium")
        facility = await prisma.facility.findFirst({ where: { name: { contains: facilityName.split(' ')[0], mode: 'insensitive' } } });
      }
      if (!facility) {
        // Last resort: use any available facility and store name in purpose
        facility = await prisma.facility.findFirst();
      }
      if (!facility) return res.status(404).json({ error: `No facilities found in database. Please contact admin.` });

      const user = await prisma.user.findUnique({ where: { email: userEmail } });
      if (!user) return res.status(404).json({ error: `User "${userEmail}" not found` });

      const endMs = new Date(timeEnd || timeStart).getTime();
      if (Number.isNaN(endMs) || endMs <= Date.now()) {
        return res.status(400).json({
          error: 'Cannot submit a reservation request for an event date that has already passed.',
        });
      }

      // Prevent double-booking against already approved/confirmed reservations
      const approvedReservations = await prisma.reservation.findMany({
        where: { status: { in: ['approved', 'confirmed'] } },
        include: { facility: true },
      });
      const bookingConflict = findBookingConflict(
        {
          facilityName: facilityName || facility.name,
          timeStart,
          timeEnd,
          dates: dates || null,
          dateTimes: dateTimes || null,
        },
        approvedReservations,
      );
      if (bookingConflict) {
        return res.status(409).json({
          error: formatConflictMessage(bookingConflict),
          conflict: bookingConflict,
        });
      }

      // Resolve requested resources (including aliases and dynamically added DB items) and check live stock
      const resolvedResources = await resolveRequestedResources(prisma, {
        equipmentRequests: equipmentRequests as Record<string, number> | undefined,
        resourceRequests: (req.body as any)?.resourceRequests,
      });

      const resourceValidation = await validateResourceAvailability(prisma, {
        requestedItems: resolvedResources.items,
        schedule: {
          dates,
          dateTimes,
          timeStart,
          timeEnd,
        },
      });
      if (!resourceValidation.ok) {
        const conflictMsg = formatResourceConflictMessage(resourceValidation.conflicts);
        return res.status(409).json({
          code: 'RESOURCE_CONFLICT',
          error: conflictMsg,
          message: conflictMsg,
          conflicts: resourceValidation.conflicts,
        });
      }

      const isSportsPalaceReservation = facility.name.toLowerCase().includes('sports palace');

      let stagesData = (workflowStages || []).map((stage: any) => ({
        stageOrder: stage.stageOrder,
        stageName: stage.stageName,
        roleType: stage.roleType,
        status: stage.status || 'waiting'
      }));

      // Authoritatively lock student requesting org & OSA directory adviser on the backend
      let effectiveRequestingOrg = (parsed.data as any).requestingOrg || user.department || null;
      let effectiveAdviserName = adviserName || null;
      let effectiveAdviserEmail = adviserEmail || null;
      let studentIdentity: ReturnType<typeof resolveStudentBookingIdentity> | null = null;

      if (user.role === 'student') {
        studentIdentity = resolveStudentBookingIdentity(user, (parsed.data as any).requestingOrg);
        if (!studentIdentity.ok) {
          return res.status(403).json({ error: studentIdentity.error });
        }
        effectiveRequestingOrg = studentIdentity.requestingOrg || user.department || null;
        effectiveAdviserName = studentIdentity.adviserName;
        effectiveAdviserEmail = studentIdentity.adviserEmail;
      }

      const sponsorRouting = resolveSponsorRouting(effectiveRequestingOrg, user.department);

      // ENFORCE WORKFLOW ON BACKEND
      // Stage 1: Organization Adviser (student-org requests only) & Safety Officer → Dean/Dept Head (skipped for university-wide orgs) → Venue Coordinator
      // Stage 4: GBMO + Sports Development Office co-approval for Sports Palace only
      // Stage 5: VP for Administration & Auxiliary Services
      if (user.role !== 'guest' && activityType !== 'guest') {
        const includeOrgAdviser = studentIdentity
          ? studentIdentity.includeOrganizationAdviser
          : activityType === 'student';
        stagesData = [
          ...(includeOrgAdviser
            ? [{ stageOrder: 0, stageName: 'Organization Adviser (Accountable Signatory)', roleType: 'organization-adviser', status: 'pending' }]
            : []),
          { stageOrder: 1, stageName: 'Safety Officer (Safety Compliance)', roleType: 'safety-officer', status: 'pending' },
          ...(sponsorRouting.shouldSkipDeanStage
            ? []
            : [{ stageOrder: 2, stageName: 'Dean / Department Head', roleType: 'initial-faculty', status: 'pending' }]),
          { stageOrder: 3, stageName: 'Venue Coordinator (GBMO Staff)', roleType: 'venue-coordinator', status: 'pending' },
          {
            stageOrder: 4,
            stageName: isSportsPalaceReservation
              ? 'GBMO & Sports Development Office Co-Approval (Sports Palace)'
              : 'Grounds and Buildings Superintendent',
            roleType: isSportsPalaceReservation ? 'sports-development-office' : 'final-admin',
            status: 'pending'
          },
          { stageOrder: 5, stageName: 'VP for Administration & Auxiliary Services', roleType: 'vp-admin', status: 'waiting' },
        ];
      }

      // GUEST WORKFLOW: 7 stages — Accountant sets billing/OR first alongside initial checks, guest uploads receipt, Accountant re-validates, VPAA final
      if (user.role === 'guest' || activityType === 'guest') {
        stagesData = [
          { stageOrder: 1, stageName: 'Safety Officer (Safety Compliance)', roleType: 'safety-officer', status: 'pending' },
          { stageOrder: 2, stageName: 'Venue Coordinator (GBMO Staff)', roleType: 'venue-coordinator', status: 'pending' },
          { stageOrder: 3, stageName: 'Grounds and Buildings Superintendent (Initial Check)', roleType: 'final-admin', status: 'waiting' },
          { stageOrder: 4, stageName: 'Chief Financial Officer (Billing & Invoice Generation)', roleType: 'accountant', status: 'pending' },
          { stageOrder: 5, stageName: 'Client Proof of Payment Submission', roleType: 'client-receipt-submission', status: 'waiting' },
          { stageOrder: 6, stageName: 'Chief Financial Officer Re-Validation (Cross-Reference Proof)', roleType: 'accountant-revalidation', status: 'waiting' },
          { stageOrder: 7, stageName: 'VP for Administration & Auxiliary Services (Final Confirmation)', roleType: 'vp-admin', status: 'waiting' },
        ];
      }

      // STUDENT FUNDRAISING WORKFLOW: 6 stages — keeps Dean (unless university-wide org), adds CFO before VP
      if (user.role !== 'guest' && activityType !== 'guest' && (req.body as any).isFundraising === true) {
        const includeOrgAdviser = studentIdentity
          ? studentIdentity.includeOrganizationAdviser
          : activityType === 'student';
        stagesData = [
          ...(includeOrgAdviser
            ? [{ stageOrder: 0, stageName: 'Organization Adviser (Accountable Signatory)', roleType: 'organization-adviser', status: 'pending' }]
            : []),
          { stageOrder: 1, stageName: 'Safety Officer (Safety Compliance)', roleType: 'safety-officer', status: 'pending' },
          ...(sponsorRouting.shouldSkipDeanStage
            ? []
            : [{ stageOrder: 2, stageName: 'Dean / Department Head', roleType: 'initial-faculty', status: 'pending' }]),
          { stageOrder: 3, stageName: 'Venue Coordinator (GBMO Staff)', roleType: 'venue-coordinator', status: 'pending' },
          { stageOrder: 4, stageName: 'Grounds and Buildings Superintendent', roleType: 'final-admin', status: 'pending' },
          { stageOrder: 5, stageName: 'Chief Financial Officer (Payment Verification)', roleType: 'accountant', status: 'waiting' },
          { stageOrder: 6, stageName: 'VP for Administration & Auxiliary Services', roleType: 'vp-admin', status: 'waiting' },
        ];
      }

      // Build resource requests list using resolved catalog entries (with fee snapshot)
      const resourceData = resolvedResources.items.map((item) => ({
        resourceId: String(item.resourceId),
        quantityRequested: item.quantityRequested,
        feeSnapshot: item.feeSnapshot,
      }));

      // --- DYNAMIC APPROVALS FOR RESOURCES & FACILITIES ---
      // Check if LED Wall is requested -> needs NSTP Approval
      if (resolvedResources.hasLedWall) {
        stagesData.push({
          stageOrder: 2, // arbitrary parallel order
          stageName: 'NSTP Coordinator (LED Wall Approval)',
          roleType: 'nstp-coordinator',
          status: 'pending'
        });
      }
      // Check if ICT equipment/resources are requested -> needs ICT Approval
      if (resolvedResources.hasIctResource) {
        stagesData.push({
          stageOrder: 2,
          stageName: 'ICT Director (Computer Approval)',
          roleType: 'ict-director',
          status: 'pending'
        });
      }
      
      // Keep payment/revalidation/VP stages strictly ordered after initial stages and normalize initial statuses
      const orderedStages = [...stagesData].sort((a: any, b: any) => {
        const rank = (r: string) => {
          if (r === 'client-receipt-submission') return 90;
          if (r === 'accountant-revalidation') return 91;
          if (r === 'vp-admin' || r === 'final-admin-final') return 99;
          return 10;
        };
        const ra = rank(a.roleType);
        const rb = rank(b.roleType);
        if (ra !== rb) return ra - rb;
        return (a.stageOrder || 0) - (b.stageOrder || 0);
      });
      stagesData = normalizeInitialWorkflowStages(orderedStages).map((s: any, idx: number) => ({
        stageOrder: idx + 1,
        stageName: s.stageName,
        roleType: s.roleType,
        status: s.status,
      }));

      const requesterDept = sponsorRouting.shouldSkipDeanStage ? null : sponsorRouting.targetDepartment;
      const reservation = await prisma.reservation.create({
        data: {
          purpose,
          activityType: activityType || 'student',
          requestingOrg: effectiveRequestingOrg,
          expectedAttendees: parseInt(expectedAttendees as string) || 0,
          suspendClasses: suspendClasses || false,
          timeStart: new Date(timeStart),
          timeEnd: new Date(timeEnd),
          dates: dates || null,
          dateTimes: dateTimes || null,
          userId: user.id,
          facilityId: facility.id,
          adviserName: effectiveAdviserName,
          adviserEmail: effectiveAdviserEmail,
          adviserStatus: effectiveAdviserName ? 'pending' : 'not_required',
          layoutFileUrl,
          layoutDescription,
          agreedToGuidelines: agreedToGuidelines || false,
          workflowStages: { create: stagesData },
          personnel: personnelNeeded && personnelNeeded.length > 0 
            ? { create: personnelNeeded.map((role: string) => ({ role })) } 
            : undefined,
          resourceRequests: resourceData.length > 0
            ? { create: resourceData }
            : undefined
        },
        include: {
          facility: true,
          user: true,
          workflowStages: { orderBy: { stageOrder: 'asc' } }
        }
      });

      // Notify submitter
      await prisma.notification.create({
        data: {
          type: 'submission',
          title: 'Request Submitted ✅',
          message: `Your reservation for "${facility.name}" has been submitted and is pending approval.`,
          userId: user.id,
          reservationId: reservation.id
        }
      });

      // Notify all initial pending approvers (including Accountant for guest/fundraising billing)
      const pendingStages = reservation.workflowStages.filter((s: any) => s.status === 'pending');
      const notifiedApprovers = new Set<string>();
      for (const pStage of pendingStages) {
        const approvers = await findApproversByRole(pStage.roleType, pStage.stageName, requesterDept || '');
        for (const approver of approvers) {
          if (notifiedApprovers.has(approver.id)) continue;
          notifiedApprovers.add(approver.id);
          await prisma.notification.create({
            data: {
              type: 'pending',
              title: 'New Request Needs Your Review',
              message: `${user.name} submitted a facility reservation for "${facility.name}" requiring your review (${pStage.stageName}).`,
              userId: approver.id,
              reservationId: reservation.id
            }
          });
        }
      }

      // Notify relevant staff based on personnelNeeded
      if (personnelNeeded && personnelNeeded.length > 0) {
        const staffUsers = await prisma.user.findMany({
          where: { role: 'staff', subtype: { in: personnelNeeded } }
        });
        const eventDate = new Date(timeStart).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
        for (const staffMember of staffUsers) {
          await prisma.notification.create({
            data: {
              type: 'personnel',
              title: '📋 Personnel Assignment',
              message: `You are needed for an event at "${facility.name}" on ${eventDate}. Purpose: ${purpose}`,
              userId: staffMember.id,
              reservationId: reservation.id
            }
          });
        }
      }

      // ── Notify adviser (parallel to approval chain) ──────────────────────────
      if (effectiveAdviserName && effectiveAdviserEmail) {
        const adviserUser = await prisma.user.findFirst({ where: { email: effectiveAdviserEmail } });
        if (adviserUser) {
          await prisma.notification.create({
            data: {
              type: 'adviser',
              title: '📋 Adviser Confirmation Requested',
              message: `${user.name} has named you as the adviser for their reservation at "${facility.name}". Please confirm your attendance from your dashboard.`,
              userId: adviserUser.id,
              reservationId: reservation.id
            }
          });
        }
      }

      // ── Resource proximity notification (1-hour buffer) ──
      // After creating new resource requests, check if any resource on the same day
      // has ANOTHER booking starting within 1 hour after this booking ends.
      if (resourceData.length > 0) {
        const bookingEnd = new Date(timeEnd);
        const bufferEnd = new Date(bookingEnd.getTime() + 60 * 60 * 1000); // +1 hour
        const bookingDate = new Date(timeStart);
        bookingDate.setHours(0, 0, 0, 0);
        const nextDay = new Date(bookingDate.getTime() + 24 * 60 * 60 * 1000);

        for (const rd of resourceData) {
          // Find next booking using same resource on same day that starts in [timeEnd, timeEnd+1hr]
          const nextBookings = await (prisma as any).resourceRequest.findMany({
            where: {
              resourceId: rd.resourceId,
              status: { not: 'returned' },
              reservation: {
                status: { notIn: ['rejected', 'expired', 'cancelled'] },
                timeStart: { gte: bookingEnd, lte: bufferEnd },
              }
            },
            include: { reservation: { include: { user: true, facility: true } } }
          });

          for (const nb of nextBookings) {
            const nextStart = new Date(nb.reservation.timeStart);
            const resource = await (prisma as any).resource.findUnique({ where: { id: rd.resourceId }, select: { name: true } });
            // Notify the requester of the current (new) booking
            await prisma.notification.create({
              data: {
                type: 'resource-proximity',
                title: '⏰ Equipment Return Reminder',
                message: `Your event at "${facility.name}" ends at ${bookingEnd.toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit' })}. Another booking needs the same resource (${resource?.name}) at ${nextStart.toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit' })} — less than 1 hour later. Please ensure timely equipment return.`,
                userId: user.id,
                reservationId: reservation.id
              }
            });
          }
        }
      }

      return res.status(201).json(reservation);
    } catch (error: any) {
      console.error('POST /api/bookings error:', error);
      return res.status(500).json({ error: 'Failed to create booking. Please check your data and try again.' });
    }
  }

  // --- PATCH: Edit a pending reservation ---
  if (req.method === 'PATCH') {
    try {
      await expireOverduePendingReservations(prisma);
      const { id, purpose, timeStart, timeEnd, expectedAttendees, suspendClasses, personnelNeeded } = req.body || {};
      if (!id) return res.status(400).json({ error: 'Reservation ID required' });

      const existing = await prisma.reservation.findUnique({ where: { id } });
      if (!existing) return res.status(404).json({ error: 'Reservation not found' });
      if (existing.userId !== tokenUser.id) return res.status(403).json({ error: 'Forbidden: not your reservation' });
      if (existing.status === 'cancelled') return res.status(400).json({ error: 'Cancelled reservations cannot be edited' });
      if (existing.status === 'expired') return res.status(400).json({ error: 'Expired reservations cannot be edited' });
      if (existing.status !== 'pending') return res.status(400).json({ error: 'Only pending reservations can be edited' });

      const updated = await prisma.reservation.update({
        where: { id },
        data: {
          ...(purpose && { purpose }),
          ...(timeStart && { timeStart: new Date(timeStart) }),
          ...(timeEnd && { timeEnd: new Date(timeEnd) }),
          ...(expectedAttendees !== undefined && { expectedAttendees: parseInt(expectedAttendees) || 0 }),
          ...(suspendClasses !== undefined && { suspendClasses }),
          // Reset workflow: all stages back to waiting, first back to pending
          workflowStages: {
            updateMany: { where: { reservationId: id }, data: { status: 'waiting', approvedAt: null, comments: null } }
          },
          // Replace personnel if provided
          ...(personnelNeeded !== undefined && {
            personnel: {
              deleteMany: { reservationId: id },
              create: (personnelNeeded as string[]).map((role: string) => ({ role }))
            }
          })
        },
        include: { facility: true, user: true, workflowStages: { orderBy: { stageOrder: 'asc' } } }
      });

      // Reset first stage back to pending
      const firstStage = await prisma.workflowStage.findFirst({
        where: { reservationId: id },
        orderBy: { stageOrder: 'asc' }
      });
      if (firstStage) {
        await prisma.workflowStage.update({ where: { id: firstStage.id }, data: { status: 'pending' } });
      }

      await prisma.notification.create({
        data: {
          type: 'pending',
          title: 'Request Updated',
          message: `Your reservation has been updated and resubmitted for approval.`,
          userId: existing.userId,
          reservationId: id
        }
      });

      return res.status(200).json(updated);
    } catch (error: any) {
      console.error('PATCH /api/bookings error:', error);
      return res.status(500).json({ error: 'Failed to update booking. Please check your data and try again.' });
    }
  }

  // --- DELETE: Cancel a pending reservation while preserving history and notifying approvers ---
  if (req.method === 'DELETE') {
    try {
      await expireOverduePendingReservations(prisma);
      const id = req.body?.id || req.query?.id;
      const reason = req.body?.reason || '';
      if (!id) return res.status(400).json({ error: 'Reservation ID required' });

      const result = await cancelReservation({
        prisma,
        reservationId: String(id),
        actorUser: tokenUser as any,
        reason,
        findApproversByStage: (stage: any, requesterDept = '') =>
          findApproversByRole(stage.roleType || '', stage.stageName || '', requesterDept),
      });

      if (!result.ok) {
        return res.status(result.status).json({ error: result.error });
      }

      return res.status(200).json({
        success: true,
        message: 'Reservation cancelled',
        reservation: result.reservation,
      });
    } catch (error: any) {
      console.error('DELETE /api/bookings error:', error);
      return res.status(500).json({ error: 'Failed to cancel booking', details: String(error) });
    }
  }

  // ─── ADVISER CONFIRMATION FLOW ────────────────────────────────────────────
  // All adviser API calls use /api/bookings?type=adviser

  if (req.query.type === 'adviser') {

    // GET: fetch reservations where this user is the named adviser
    if (req.method === 'GET') {
      try {
        await expireOverduePendingReservations(prisma);
        const { email } = req.query;
        if (!email) return res.status(400).json({ error: 'email required' });
        const reservations = await prisma.reservation.findMany({
          where: {
            status: { notIn: ['expired', 'cancelled'] },
            OR: [
              { adviserEmail: String(email), adviserStatus: { in: ['pending', 'declined', 'endorsed'] } },
              { endorsedAdviserEmail: String(email), adviserStatus: 'endorsed' },
            ]
          },
          include: {
            user: { select: { name: true, email: true, department: true } },
            facility: { select: { name: true } },
            workflowStages: { orderBy: { stageOrder: 'asc' } }
          },
          orderBy: { createdAt: 'desc' }
        });
        return res.status(200).json(reservations);
      } catch (err: any) {
        return res.status(500).json({ error: 'Failed to fetch adviser queue', details: String(err) });
      }
    }

    // PATCH: confirm / decline / gbmo_override
    if (req.method === 'PATCH') {
      try {
        const { reservationId, action, declineReason, endorsedAdviserName, endorsedAdviserEmail, overrideAdviserName, overrideAdviserEmail } = req.body;
        if (!reservationId || !action) return res.status(400).json({ error: 'reservationId and action required' });

        const reservation = await prisma.reservation.findUnique({
          where: { id: reservationId },
          include: { user: true, facility: true }
        });
        if (!reservation) return res.status(404).json({ error: 'Reservation not found' });
        if (reservation.status === 'cancelled') {
          return res.status(400).json({ error: 'This reservation was cancelled by the requester.' });
        }
        if (reservation.status === 'expired') {
          return res.status(400).json({ error: 'This reservation has expired because its event date has already passed.' });
        }

        let updateData: any = {};
        const notifs: any[] = [];

        if (action === 'confirm') {
          updateData = { adviserStatus: 'confirmed' };
          notifs.push({ type: 'adviser', title: '✅ Adviser Confirmed Attendance', message: `Your adviser (${reservation.adviserName}) confirmed attendance for "${reservation.facility.name}".`, userId: reservation.userId, reservationId });
        }
        else if (action === 'decline') {
          if (!declineReason?.trim()) return res.status(400).json({ error: 'Decline reason is required' });
          updateData = { adviserStatus: endorsedAdviserEmail ? 'endorsed' : 'declined', adviserDeclineReason: declineReason.trim(), ...(endorsedAdviserName ? { endorsedAdviserName } : {}), ...(endorsedAdviserEmail ? { endorsedAdviserEmail } : {}) };
          notifs.push({ type: 'adviser', title: '⚠️ Adviser Cannot Attend', message: `${reservation.adviserName} cannot attend "${reservation.facility.name}". Reason: "${declineReason.trim()}"${endorsedAdviserName ? ` Endorsed replacement: ${endorsedAdviserName}.` : ' GBMO will be notified to assign one.'}`, userId: reservation.userId, reservationId });
          const gbmos = await prisma.user.findMany({ where: { role: 'admin', subtype: 'gbmo' } });
          for (const g of gbmos) notifs.push({ type: 'adviser', title: '⚠️ Adviser Declined — Action May Be Needed', message: `Adviser ${reservation.adviserName} declined "${reservation.facility.name}" (by ${reservation.user.name}). Reason: "${declineReason.trim()}"${endorsedAdviserName ? ` Endorsed: ${endorsedAdviserName}.` : ''}`, userId: g.id, reservationId });
          if (endorsedAdviserEmail) {
            const endorsed = await prisma.user.findFirst({ where: { email: endorsedAdviserEmail } });
            if (endorsed) notifs.push({ type: 'adviser', title: '📋 You Have Been Endorsed as Adviser', message: `${reservation.adviserName} endorsed you as replacement adviser for "${reservation.facility.name}" (by ${reservation.user.name}).`, userId: endorsed.id, reservationId });
          }
        }
        else if (action === 'gbmo_override') {
          const caller = await prisma.user.findFirst({ where: { email: tokenUser.email } });
          if (!caller || caller.role !== 'admin' || caller.subtype !== 'gbmo') return res.status(403).json({ error: 'Only GBMO admin can override adviser assignment' });
          if (!overrideAdviserName || !overrideAdviserEmail) return res.status(400).json({ error: 'New adviser name and email are required' });
          updateData = { adviserName: overrideAdviserName, adviserEmail: overrideAdviserEmail, adviserStatus: 'pending', adviserDeclineReason: null, endorsedAdviserName: null, endorsedAdviserEmail: null };
          const newAdv = await prisma.user.findFirst({ where: { email: overrideAdviserEmail } });
          if (newAdv) notifs.push({ type: 'adviser', title: '📋 You Have Been Assigned as Adviser', message: `GBMO assigned you as adviser for "${reservation.facility.name}" (by ${reservation.user.name}).`, userId: newAdv.id, reservationId });
          notifs.push({ type: 'adviser', title: '👤 Adviser Reassigned by GBMO', message: `GBMO assigned ${overrideAdviserName} as adviser for your reservation at "${reservation.facility.name}".`, userId: reservation.userId, reservationId });
        }
        else if (action === 'gbmo_proceed_without_adviser') {
          const caller = await prisma.user.findFirst({ where: { email: tokenUser.email } });
          if (!caller || caller.role !== 'admin' || caller.subtype !== 'gbmo') return res.status(403).json({ error: 'Only GBMO admin can clear an event to proceed without adviser' });
          const { proceedReason } = req.body;
          if (!proceedReason?.trim()) return res.status(400).json({ error: 'A reason is required for this override' });
          // Store GBMO reason in adviserDeclineReason field (repurposed as "GBMO override note")
          updateData = { adviserStatus: 'gbmo_approved_no_adviser', adviserDeclineReason: proceedReason.trim() };
          // Notify requester
          notifs.push({
            type: 'adviser',
            title: '✅ GBMO Cleared Your Event to Proceed',
            message: `GBMO has reviewed your adviser situation for "${reservation.facility.name}" and cleared the event to proceed without a confirmed adviser. GBMO note: "${proceedReason.trim()}"`,
            userId: reservation.userId,
            reservationId
          });
          // Notify original adviser (informational)
          if (reservation.adviserEmail) {
            const advUser = await prisma.user.findFirst({ where: { email: reservation.adviserEmail } });
            if (advUser) notifs.push({
              type: 'adviser',
              title: 'ℹ️ Event Cleared to Proceed Without Your Confirmation',
              message: `GBMO has cleared the event "${reservation.facility.name}" (by ${reservation.user.name}) to proceed without a confirmed adviser. No further action needed on your end.`,
              userId: advUser.id,
              reservationId
            });
          }
        }
        else {
          return res.status(400).json({ error: 'Invalid action' });
        }

        const updated = await prisma.reservation.update({ where: { id: reservationId }, data: updateData, include: { facility: true, user: true } });
        for (const n of notifs) await prisma.notification.create({ data: n });
        return res.status(200).json({ success: true, reservation: updated });
      } catch (err: any) {
        return res.status(500).json({ error: 'Failed to update adviser status', details: String(err) });
      }
    }
  }

  return res.status(405).json({ message: 'Method not allowed' });
}

// Helper: find approver users by their role type using subtype
async function findApproversByRole(roleType: string, stageName: string, requesterDept = '') {
  const name = stageName.toLowerCase();

  // Stage 1: Safety Officer
  if (roleType === 'safety-officer' || name.includes('safety')) {
    return prisma.user.findMany({ where: { role: 'staff', subtype: 'safety_officer' } });
  }

  // Stage 2: Dean / Department Head / Faculty
  if (roleType === 'initial-faculty' || name.includes('dean') || name.includes('department head') || name.includes('sac')) {
    const facultyUsers = await prisma.user.findMany({ where: { role: 'faculty' } });
    return facultyUsers.filter((u: any) => {
      if (u.subtype === 'advisor') return false;
      if (!requesterDept) return true;
      return isSameDepartment(u.endorsedByDepartment || u.department, requesterDept);
    });
  }

  // Stage 3: Venue Coordinator (GBMO Staff)
  if (roleType === 'venue-coordinator' || name.includes('venue') || name.includes('coordinator')) {
    return prisma.user.findMany({ where: { role: 'staff', subtype: 'venue_coordinator' } });
  }

  // Stage 4: Sports Development Office (Staff) + optional GBMO co-approval for Sports Palace only
  if (roleType === 'sports-development-office' || name.includes('sports development office') || name.includes('sports palace co-approval')) {
    return prisma.user.findMany({
      where: {
        OR: [
          { role: 'staff', subtype: 'sports_development_office' },
          ...(name.includes('gbmo') ? [{ role: 'admin', subtype: 'gbmo' }] : []),
        ],
      },
    });
  }

  // Stage 4: Grounds and Buildings Superintendent (GBMO Admin)
  if (roleType === 'final-admin' || name.includes('superintendent') || name.includes('gbmo') || name.includes('grounds')) {
    return prisma.user.findMany({ where: { role: 'admin', subtype: 'gbmo' } });
  }

  // Stage 5: VP for Administration & Auxiliary Services
  if (roleType === 'vp-admin' || name.includes('vp') || name.includes('vice president') || name.includes('auxiliary')) {
    return prisma.user.findMany({ where: { role: 'admin', subtype: 'vp_administration' } });
  }

  // Accountant (Guest Stage 4 - records initial payment from cashier)
  if (roleType === 'accountant' || name.includes('accountant') || name.includes('payment verification') || name.includes('records initial')) {
    return prisma.user.findMany({ where: { role: 'staff', subtype: 'accountant' } });
  }

  // Accountant Re-Validation (Guest Stage 6 - confirms guest's uploaded receipt matches)
  if (roleType === 'accountant-revalidation' || name.includes('re-validation') || name.includes('financial officer re')) {
    return prisma.user.findMany({ where: { role: 'staff', subtype: 'accountant' } });
  }

  // Client Receipt Submission (Stage 5 - system-gated, no human approver)
  if (roleType === 'client-receipt-submission') {
    return []; // No human notified — the system handles this automatically
  }

  // NSTP Coordinator
  if (roleType === 'nstp-coordinator' || name.includes('nstp')) {
    return prisma.user.findMany({ where: { department: 'NSTP' } });
  }

  // ICT Director
  if (roleType === 'ict-director' || name.includes('ict')) {
    return prisma.user.findMany({ where: { department: 'ICT' } });
  }

  // Fallback: all admins
  return prisma.user.findMany({ where: { role: 'admin' } });
}
