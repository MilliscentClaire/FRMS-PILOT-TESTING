import type { VercelRequest, VercelResponse } from '@vercel/node';
import { PrismaClient } from '@prisma/client';
import { verifyToken } from '../lib/auth.js';
import { computeStageTransitionsAfterApproval, serializePaymentNotes } from '../lib/paymentBillingUtils.js';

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
      const {
        reservationId,
        amountDue,
        notes,
        orNumber,
        items,
        issuedBy,
        accountantNotes,
        paymentDeadlineHours = 48,
        skipNotification = false,
        id,
        action,
        rejectionReason,
        verifiedBy,
        performedBy,
      } = req.body;
      
      // Handle /api/payments/verify logic
      if (id && action) {
        const payment = await prisma.payment.findUnique({
          where: { id },
          include: {
            reservation: {
              include: {
                user: true,
                facility: true,
                workflowStages: { orderBy: { stageOrder: 'asc' } },
              }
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

        const stages = payment.reservation?.workflowStages || [];
        const stage5 = stages.find((s: any) => s.roleType === 'client-receipt-submission');
        const stage6 = stages.find((s: any) => s.roleType === 'accountant-revalidation');

        if (action === 'verified') {
          if (stage6 && stage6.status !== 'approved') {
            await prisma.workflowStage.update({
              where: { id: stage6.id },
              data: {
                status: 'approved',
                comments: 'Proof of payment cross-referenced against invoice and verified.',
                approvedAt: new Date(),
              }
            });
          }

          const refreshedStages = await prisma.workflowStage.findMany({
            where: { reservationId: payment.reservationId },
            orderBy: { stageOrder: 'asc' },
          });
          const { stagesToActivate, isFullyApproved } = computeStageTransitionsAfterApproval({
            allStages: refreshedStages,
            approvedStageId: stage6?.id || '',
            approvedRoleType: 'accountant-revalidation',
          });

          for (const nextStage of stagesToActivate) {
            await prisma.workflowStage.update({
              where: { id: nextStage.id },
              data: { status: 'pending' },
            });
            const vpUsers = await prisma.user.findMany({
              where: { role: 'admin', subtype: 'vp_administration' },
            });
            for (const vp of vpUsers) {
              await prisma.notification.create({
                data: {
                  type: 'pending',
                  title: 'Final Approval Required (VPAA)',
                  message: `The payment proof for "${payment.reservation?.facility?.name}" has been verified by the Accountant. Final VPAA approval is now required.`,
                  userId: vp.id,
                  reservationId: payment.reservationId,
                },
              });
            }
          }

          if (isFullyApproved) {
            await prisma.reservation.update({
              where: { id: payment.reservationId },
              data: { status: 'confirmed' },
            });
          }
        } else if (action === 'rejected') {
          if (stage5) {
            await prisma.workflowStage.update({
              where: { id: stage5.id },
              data: {
                status: 'pending',
                comments: `Proof of payment mismatch/rejected: ${rejectionReason || 'Please resubmit valid receipt'}.`,
                approvedAt: null,
              }
            });
          }
          if (stage6) {
            await prisma.workflowStage.update({
              where: { id: stage6.id },
              data: {
                status: 'waiting',
                comments: 'Waiting for client to resubmit corrected proof of payment.',
                approvedAt: null,
              }
            });
          }
        }

        // Notify client of verification result
        const notifMessage = action === 'verified'
          ? `Your proof of payment for "${payment.reservation?.facility?.name}" has been verified by ${verifiedBy || 'Accountant'} and forwarded to VPAA for final approval.`
          : `Your payment proof for "${payment.reservation?.facility?.name}" was flagged for resubmission. Reason: ${rejectionReason}. Please upload an updated receipt.`;

        await prisma.notification.create({
          data: {
            type: 'payment',
            title: action === 'verified' ? 'Payment Proof Verified — Forwarded to VPAA' : 'Payment Proof Returned — Resubmission Required',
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

      // Handle Create/Update Accountant Billing Record
      if (!reservationId || amountDue === undefined) {
        return res.status(400).json({ error: 'reservationId and amountDue required' });
      }
      const paymentDeadline = new Date();
      paymentDeadline.setHours(paymentDeadline.getHours() + paymentDeadlineHours);

      const serializedNotes = Array.isArray(items)
        ? serializePaymentNotes({
            invoiceOrNumber: orNumber || '',
            issuedBy: issuedBy || '',
            items,
            accountantNotes: accountantNotes || '',
          })
        : (notes || null);

      const existing = await prisma.payment.findFirst({
        where: { reservationId },
        orderBy: { createdAt: 'desc' },
      });
      const paymentData: any = {
        amountDue: parseFloat(amountDue),
        amountPaid: existing ? existing.amountPaid : 0,
        paymentStatus: existing && existing.paymentStatus === 'verified' ? 'verified' : 'unpaid',
        orNumber: orNumber !== undefined ? (String(orNumber).trim() || null) : existing?.orNumber || null,
        notes: serializedNotes,
        paymentDeadline,
      };
      const payment = existing
        ? await prisma.payment.update({
            where: { id: existing.id },
            data: paymentData,
            include: {
              reservation: {
                include: {
                  user: { select: { name: true, email: true } },
                  facility: { select: { name: true } },
                },
              },
            },
          })
        : await prisma.payment.create({
            data: { reservationId, ...paymentData },
            include: {
              reservation: {
                include: {
                  user: { select: { name: true, email: true } },
                  facility: { select: { name: true } },
                },
              },
            },
          });

      if (!skipNotification) {
        const reservation = await prisma.reservation.findUnique({
          where: { id: reservationId },
          include: { user: true, facility: true },
        });
        if (reservation) {
          await prisma.notification.create({
            data: {
              type: 'payment',
              title: 'Billing Invoice Ready — Submit Proof of Payment',
              message: `Your billing for "${reservation.facility.name}" (${orNumber ? `Ref/OR#: ${orNumber}, ` : ''}Amount Due: ₱${parseFloat(amountDue).toFixed(2)}) has been prepared by the Accountant. Please settle payment at the University Cashier and upload your receipt.`,
              userId: reservation.userId,
              reservationId: reservation.id,
            },
          });
        }
      }
      return res.status(existing ? 200 : 201).json(payment);
    } catch (error) {
      return res.status(500).json({ error: 'Failed to handle POST request' });
    }
  }

  if (req.method === 'PATCH') {
    try {
      const { id, amountPaid, amountDue, paymentMethod, paymentStatus, orNumber, paymentDate, receiptPhotoUrl, verifiedBy, notes } = req.body;
      if (!id) return res.status(400).json({ error: 'Payment ID required' });
      
      const updateData: any = {};
      if (amountPaid !== undefined) updateData.amountPaid = parseFloat(amountPaid);
      if (amountDue !== undefined) updateData.amountDue = parseFloat(amountDue);
      if (paymentMethod) updateData.paymentMethod = paymentMethod;
      if (paymentStatus) updateData.paymentStatus = paymentStatus;
      if (orNumber !== undefined) updateData.orNumber = orNumber;
      if (receiptPhotoUrl !== undefined) updateData.receiptPhotoUrl = receiptPhotoUrl;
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

      // Auto-approve Client Proof of Payment stage & activate Accountant Re-Validation stage
      if (updateData.paymentStatus === 'pending_verification' && payment.reservation) {
        const stages = (payment.reservation as any).workflowStages || [];
        const stage5 = stages.find((s: any) => s.roleType === 'client-receipt-submission');
        const stage6 = stages.find((s: any) => s.roleType === 'accountant-revalidation');

        if (stage5 && stage5.status !== 'approved') {
          await prisma.workflowStage.update({
            where: { id: stage5.id },
            data: {
              status: 'approved',
              comments: `Proof of payment submitted by client (OR#: ${orNumber || 'N/A'}, Amount: ₱${amountPaid ?? '0'}).`,
              approvedAt: new Date()
            }
          });
        }
        if (stage6 && stage6.status === 'waiting') {
          await prisma.workflowStage.update({
            where: { id: stage6.id },
            data: { status: 'pending' }
          });
        }
        const accountants = await prisma.user.findMany({ where: { role: 'staff', subtype: 'accountant' } });
        for (const acc of accountants) {
          await prisma.notification.create({
            data: {
              type: 'payment',
              title: 'Proof of Payment Ready for Cross-Reference',
              message: `${(payment.reservation as any).user?.name || 'Client'} submitted proof of payment for "${(payment.reservation as any).facility?.name}" (OR#: ${orNumber || 'N/A'}). Please cross-reference against your issued invoice in Approval Management.`,
              userId: acc.id,
              reservationId: payment.reservationId
            }
          });
        }
      }

      return res.json(payment);
    } catch (error) {
      return res.status(500).json({ error: 'Failed to update payment' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
