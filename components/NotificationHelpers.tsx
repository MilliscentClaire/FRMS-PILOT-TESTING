import type { Notification } from "./NotificationCenter";

export function createApprovalNotification(
  requestId: string,
  requestName: string,
  approverName: string,
): Notification {
  return {
    id: `notif-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    type: "approval",
    title: "Request Approved",
    message: `Your facility reservation request has been approved by ${approverName}.`,
    requestId,
    requestName,
    timestamp: new Date(),
    read: false,
  };
}

export function createRejectionNotification(
  requestId: string,
  requestName: string,
  approverName: string,
  reason?: string,
): Notification {
  return {
    id: `notif-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    type: "rejection",
    title: "Request Rejected",
    message: reason
      ? `Your request was rejected by ${approverName}. Reason: ${reason}`
      : `Your request was rejected by ${approverName}.`,
    requestId,
    requestName,
    timestamp: new Date(),
    read: false,
  };
}

export function createPendingNotification(
  requestId: string,
  requestName: string,
  nextApproverName: string,
): Notification {
  return {
    id: `notif-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    type: "pending",
    title: "Pending Approval",
    message: `Your request is now pending review by ${nextApproverName}.`,
    requestId,
    requestName,
    timestamp: new Date(),
    read: false,
  };
}

export function createPaymentNotification(
  requestId: string,
  requestName: string,
  amount?: number,
): Notification {
  return {
    id: `notif-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    type: "payment",
    title: "Payment Required",
    message: amount
      ? `Your event has been approved. Please proceed with payment of ₱${amount.toLocaleString()}.`
      : "Your event has been approved. Please proceed with payment processing.",
    requestId,
    requestName,
    timestamp: new Date(),
    read: false,
  };
}

export function createFinalApprovalNotification(
  requestId: string,
  requestName: string,
): Notification {
  return {
    id: `notif-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    type: "approval",
    title: "Request Fully Approved",
    message:
      "Your facility reservation request has been fully approved and is now confirmed.",
    requestId,
    requestName,
    timestamp: new Date(),
    read: false,
  };
}

export function createCancelledNotification(
  requestId: string,
  requestName: string,
  requesterName: string,
  requesterRole?: string,
  reason?: string,
): Notification {
  const actorLabel = requesterRole
    ? `${requesterName} (${requesterRole})`
    : requesterName;
  const reasonSuffix = reason ? ` Reason: ${reason}` : "";
  return {
    id: `notif-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    type: "cancelled",
    title: "Reservation Cancelled by User",
    message: `${actorLabel} cancelled the reservation request for ${requestName}.${reasonSuffix}`,
    requestId,
    requestName,
    timestamp: new Date(),
    read: false,
  };
}
