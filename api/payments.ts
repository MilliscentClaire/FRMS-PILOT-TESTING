import type { VercelRequest, VercelResponse } from '@vercel/node';
import { PrismaClient } from '@prisma/client';
import { verifyToken } from '../lib/auth.js';

const prisma = new PrismaClient();

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const tokenUser = verifyToken(req);
  if (!tokenUser) return res.status(401).json({ error: 'Unauthorized' });
  if (req.method === 'GET') {
    try {
      const { userEmail } = req.query;
      const whereClause = userEmail ? { reservation: { user: { email: String(userEmail) } } } : {};
      const payments = await prisma.payment.findMany({
        where: whereClause,
        include: {
          reservation: {
            include: {
              user: { select: { name: true, email: true, role: true } },
              facility: { select: { name: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });
      return res.json(payments);
    } catch (error) {
      return res.status(500).json({ error: 'Failed to fetch payments' });
    }
  }

  if (req.method === 'POST') {
    try {
      const { reservationId, amountDue, notes, id, action, rejectionReason, verifiedBy, performedBy } = req.body;
      
      // Handle /api/payments/verify logic
      if (id && action) {
        const payment = await prisma.payment.findUnique({
          where: { id },
          include: {
            reservation: {
              include: { user: true, facility: true }
            }
          }
        });
        if (!payment) return res.status(404).json({ error: 'Payment not found' });

        const newStatus = action === 'verified' ? 'verified' : 'rejected';
        const updatedPayment = await prisma.payment.update({
          where: { id },
          data: {
            paymentStatus: newStatus,
            verifiedBy: action === 'verified' ? verifiedBy : null,
            verifiedAt: action === 'verified' ? new Date() : null,
            rejectionReason: action === 'rejected' ? rejectionReason : null,
          },
        });

        // SRS 3.1.6: Change reservation status from 'approved' → 'confirmed' when verified
        if (action === 'verified') {
          await prisma.reservation.update({
            where: { id: payment.reservationId },
            data: { status: 'confirmed' },
          });

          // AUTO-ADVANCE WORKFLOW: If the accountant verifies the payment,
          // it means Stage 6 (accountant-revalidation) is completed!
          const stages = await prisma.workflowStage.findMany({
            where: { reservationId: payment.reservationId },
            orderBy: { stageOrder: 'asc' }
          });
          
          const stage6 = stages.find((s: any) => s.roleType === 'accountant-revalidation');
          const stage7 = stages.find((s: any) => s.roleType === 'vp-admin');

          if (stage6 && stage6.status === 'pending') {
            await prisma.workflowStage.update({
              where: { id: stage6.id },
              data: { status: 'approved', comments: 'Payment verified and confirmed in Payments tab.', approvedAt: new Date() }
            });
          }
          if (stage7 && stage7.status === 'waiting') {
            await prisma.workflowStage.update({
              where: { id: stage7.id },
              data: { status: 'pending' }
            });
            
            // Notify the VP
            const vpUsers = await prisma.user.findMany({ where: { role: 'admin' } });
            for (const vp of vpUsers) {
              if (vp.email === 'admin.vp@unc.edu.ph' || vp.name.includes('VP')) {
                await prisma.notification.create({
                  data: {
                    type: 'pending',
                    title: 'Final Confirmation Required',
                    message: `The payment for "${payment.reservation?.facility?.name}" has been verified. Final confirmation is now required.`,
                    userId: vp.id,
                    reservationId: payment.reservationId
                  }
                });
              }
            }
          }
        } else if (action === 'rejected') {
          // If rejected, reset workflow stages back to client submission
          const stages = await prisma.workflowStage.findMany({
            where: { reservationId: payment.reservationId },
            orderBy: { stageOrder: 'asc' }
          });
          
          const stage5 = stages.find((s: any) => s.roleType === 'client-receipt-submission');
          const stage6 = stages.find((s: any) => s.roleType === 'accountant-revalidation');

          if (stage5) {
            await prisma.workflowStage.update({
              where: { id: stage5.id },
              data: { status: 'pending', comments: `Receipt rejected: ${rejectionReason}. Please resubmit.` }
            });
          }
          if (stage6) {
            await prisma.workflowStage.update({
              where: { id: stage6.id },
              data: { status: 'waiting', comments: 'Waiting for client to resubmit receipt.' }
            });
          }
        }

        // SRS 4.1.3: Notify client of verification result
        const notifMessage = action === 'verified'
          ? `Your payment for "${payment.reservation?.facility?.name}" has been verified by ${verifiedBy}. Your reservation is now CONFIRMED. 🎉`
          : `Your payment proof for "${payment.reservation?.facility?.name}" was rejected. Reason: ${rejectionReason}. Please resubmit.`;

        await prisma.notification.create({
          data: {
            type: 'payment',
            title: action === 'verified' ? 'Payment Verified — Booking Confirmed!' : 'Payment Rejected — Action Required',
            message: notifMessage,
            userId: payment.reservation!.userId,
            reservationId: payment.reservationId,
          },
        });

        // Log audit
        if (performedBy) {
          const performer = await prisma.user.findUnique({ where: { email: performedBy } });
          if (performer) {
            await prisma.auditLog.create({
              data: {
                action: action === 'verified' ? 'PAYMENT_VERIFIED' : 'PAYMENT_REJECTED',
                entityType: 'Payment',
                entityId: id,
                oldValue: JSON.stringify({ status: 'pending_verification' }),
                newValue: JSON.stringify({ status: newStatus, verifiedBy, rejectionReason }),
                performedBy,
                userId: performer.id,
              },
            });
          }
        }
        return res.json(updatedPayment);
      }

      // Handle standard /api/payments (Create Payment)
      if (!reservationId || amountDue === undefined) {
        return res.status(400).json({ error: 'reservationId and amountDue required' });
      }
      const payment = await prisma.payment.create({
        data: { reservationId, amountDue: parseFloat(amountDue), notes },
        include: {
          reservation: {
            include: {
              user: { select: { name: true, email: true } },
              facility: { select: { name: true } },
            },
          },
        },
      });
      return res.status(201).json(payment);
    } catch (error) {
      return res.status(500).json({ error: 'Failed to handle POST request' });
    }
  }

  if (req.method === 'PATCH') {
    try {
      const { id, amountPaid, paymentMethod, paymentStatus, orNumber, paymentDate, verifiedBy, notes } = req.body;
      if (!id) return res.status(400).json({ error: 'Payment ID required' });
      
      const updateData: any = {};
      if (amountPaid !== undefined) updateData.amountPaid = parseFloat(amountPaid);
      if (paymentMethod) updateData.paymentMethod = paymentMethod;
      if (paymentStatus) updateData.paymentStatus = paymentStatus;
      if (orNumber) updateData.orNumber = orNumber;
      if (notes !== undefined) updateData.notes = notes;
      if (paymentDate) updateData.paymentDate = new Date(paymentDate);
      if (verifiedBy) {
        updateData.verifiedBy = verifiedBy;
        updateData.verifiedAt = new Date();
      }

      const payment = await prisma.payment.update({
        where: { id },
        data: updateData,
        include: {
          reservation: {
            include: {
              user: { select: { name: true, email: true } },
              facility: { select: { name: true } },
              workflowStages: { orderBy: { stageOrder: 'asc' } },
            },
          },
        },
      });

      // AUTO-ADVANCE WORKFLOW: If guest just submitted their receipt proof,
      // auto-approve Stage 5 (client-receipt-submission) and activate Stage 6 (accountant-revalidation)
      if (updateData.paymentStatus === 'pending_verification' && payment.reservation) {
        const stages = (payment.reservation as any).workflowStages || [];
        const stage5 = stages.find((s: any) => s.roleType === 'client-receipt-submission');
        const stage6 = stages.find((s: any) => s.roleType === 'accountant-revalidation');

        if (stage5 && stage5.status === 'pending') {
          // Mark Stage 5 as approved (system-gated)
          await prisma.workflowStage.update({
            where: { id: stage5.id },
            data: { status: 'approved', comments: 'Receipt submitted by client.', approvedAt: new Date() }
          });
        }
        if (stage6 && stage6.status === 'waiting') {
          // Activate Stage 6 for the accountant
          await prisma.workflowStage.update({
            where: { id: stage6.id },
            data: { status: 'pending' }
          });
          // Notify all accountant staff to re-validate
          const accountants = await prisma.user.findMany({ where: { role: 'staff', subtype: 'accountant' } });
          for (const acc of accountants) {
            await prisma.notification.create({
              data: {
                type: 'pending',
                title: '📊 Receipt Re-Validation Required',
                message: `The guest for "${(payment.reservation as any).facility?.name}" has submitted their copy of the Official Receipt. Please go to Approval Management to cross-check and validate it against the cashier ledger.`,
                userId: acc.id,
                reservationId: payment.reservationId
              }
            });
          }
        }
      }

      return res.json(payment);
    } catch (error) {
      return res.status(500).json({ error: 'Failed to update payment' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
