/**
 * Shared billing, invoice itemization, cross-referencing, and workflow gating helpers
 * for FREAS payment and VPAA approval workflows.
 */

export const INITIAL_ACTIVE_ROLE_TYPES = new Set([
  'safety-officer',
  'initial-faculty',
  'venue-coordinator',
  'sports-development-office',
  'nstp-coordinator',
  'ict-director',
  'accountant',
]);

export const INITIAL_OPERATIONAL_ROLE_TYPES = new Set([
  'safety-officer',
  'initial-faculty',
  'venue-coordinator',
  'sports-development-office',
  'nstp-coordinator',
  'ict-director',
]);

/**
 * Determine initial stage status at reservation creation.
 * Initial reviewers and Accountant (for manual billing & OR input) receive the request
 * right away ('pending'), whereas client receipt submission, Accountant cross-reference
 * re-validation, initial-admin check (when parallel reviewers exist), and final VPAA
 * approval remain 'waiting' until their prerequisites are completed.
 */
export function getInitialWorkflowStageStatus(roleType, hasInitialParallelStages = true) {
  if (roleType === 'client-receipt-submission' || roleType === 'accountant-revalidation') {
    return 'waiting';
  }
  if (roleType === 'vp-admin' || roleType === 'final-admin-final') {
    return 'waiting';
  }
  if (roleType === 'final-admin') {
    return hasInitialParallelStages ? 'waiting' : 'pending';
  }
  if (INITIAL_ACTIVE_ROLE_TYPES.has(roleType)) {
    return 'pending';
  }
  return 'waiting';
}

/**
 * Normalize an array of workflow stage definitions with deterministic initial statuses.
 */
export function normalizeInitialWorkflowStages(stages = []) {
  const hasInitialParallelStages = stages.some((s) =>
    INITIAL_OPERATIONAL_ROLE_TYPES.has(s.roleType),
  );
  return stages.map((stage, idx) => ({
    ...stage,
    stageOrder: stage.stageOrder || idx + 1,
    status: getInitialWorkflowStageStatus(stage.roleType, hasInitialParallelStages),
  }));
}

/**
 * Count number of scheduled dates in a reservation (defaults to 1).
 */
export function countReservationDays(reservation) {
  if (!reservation) return 1;
  try {
    if (reservation.dates) {
      const parsed =
        typeof reservation.dates === 'string'
          ? JSON.parse(reservation.dates)
          : reservation.dates;
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.length;
      }
    }
  } catch {
    // Fall through to default 1 day
  }
  return 1;
}

/**
 * Build initial itemized billing rows from a reservation's requested equipment/resources
 * and optional venue rental row. All unit prices start at 0 so the Accountant enters
 * pricing manually (never auto-priced on submission).
 */
export function buildInitialInvoiceItems(reservation) {
  const items = [];

  if (reservation && Array.isArray(reservation.resourceRequests)) {
    reservation.resourceRequests.forEach((rr, idx) => {
      const qty = Math.max(1, parseInt(String(rr?.quantityRequested ?? 1), 10) || 1);
      const name = rr?.resource?.name || rr?.name || `Equipment #${idx + 1}`;
      items.push({
        id: String(rr?.resourceId || rr?.id || `equip-${idx}`),
        kind: 'equipment',
        name,
        qty,
        unitPrice: 0,
      });
    });
  } else if (reservation && reservation.equipmentNeeded) {
    try {
      const parsed =
        typeof reservation.equipmentNeeded === 'string'
          ? JSON.parse(reservation.equipmentNeeded)
          : reservation.equipmentNeeded;
      if (Array.isArray(parsed)) {
        parsed.forEach((entry, idx) => {
          const text = String(entry || '').trim();
          if (!text) return;
          const match = text.match(/^(.*?)\s*(?:\(|x|×)\s*(\d+)\s*\)?$/i);
          items.push({
            id: `legacy-equip-${idx}`,
            kind: 'equipment',
            name: match ? match[1].trim() : text,
            qty: match ? Math.max(1, parseInt(match[2], 10) || 1) : 1,
            unitPrice: 0,
          });
        });
      }
    } catch {
      // Ignore malformed legacy equipment field
    }
  }

  const facilityName = reservation?.facility?.name || 'Facility';
  items.push({
    id: 'venue-rental',
    kind: 'venue',
    name: `${facilityName} Venue Rental`,
    qty: countReservationDays(reservation),
    unitPrice: 0,
  });

  return items;
}

/**
 * Compute total amount due across all itemized rows (sum of unitPrice * qty).
 */
export function calculateInvoiceTotal(items = []) {
  if (!Array.isArray(items)) return 0;
  const raw = items.reduce((sum, item) => {
    const rawUnit = item?.unitPrice ?? item?.fee ?? item?.amount ?? 0;
    const rawQty = item?.qty ?? item?.multiplier ?? 1;
    const unit = Math.max(0, Number(rawUnit) || 0);
    const qty = Math.max(1, Number(rawQty) || 1);
    return sum + unit * qty;
  }, 0);
  return Math.round(raw * 100) / 100;
}

/**
 * Serialize Accountant-issued OR number, itemized pricing, and notes into Payment.notes JSON.
 */
export function serializePaymentNotes({
  invoiceOrNumber = '',
  issuedBy = '',
  issuedAt = '',
  items = [],
  accountantNotes = '',
} = {}) {
  const normalizedItems = Array.isArray(items)
    ? items
        .map((item, idx) => ({
          id: String(item?.id || `item-${idx}`),
          kind: item?.kind === 'venue' ? 'venue' : item?.kind === 'extra' ? 'extra' : 'equipment',
          name: String(item?.name ?? item?.desc ?? '').trim(),
          qty: Math.max(1, Number(item?.qty ?? item?.multiplier ?? 1) || 1),
          unitPrice: Math.max(0, Number(item?.unitPrice ?? item?.fee ?? item?.amount ?? 0) || 0),
        }))
        .filter((item) => item.name.length > 0)
    : [];

  return JSON.stringify({
    kind: 'accountant_invoice_v1',
    invoiceOrNumber: String(invoiceOrNumber || '').trim(),
    issuedBy: String(issuedBy || '').trim(),
    issuedAt: issuedAt || new Date().toISOString(),
    items: normalizedItems,
    accountantNotes: String(accountantNotes || '').trim(),
  });
}

/**
 * Parse Payment metadata cleanly across structured v1 invoices, legacy JSON item lists,
 * and plain text notes.
 */
export function parsePaymentMetadata(payment) {
  const fallback = {
    invoiceOrNumber: '',
    issuedBy: '',
    issuedAt: '',
    items: [],
    accountantNotes: '',
  };
  if (!payment) return fallback;

  const rawNotes = typeof payment.notes === 'string' ? payment.notes.trim() : '';
  if (!rawNotes) {
    return {
      ...fallback,
      invoiceOrNumber: payment.orNumber || '',
    };
  }

  try {
    const parsed = JSON.parse(rawNotes);
    if (parsed && typeof parsed === 'object' && parsed.kind === 'accountant_invoice_v1') {
      const items = Array.isArray(parsed.items)
        ? parsed.items.map((item, idx) => ({
            id: String(item?.id || `item-${idx}`),
            kind: item?.kind || 'equipment',
            name: String(item?.name ?? item?.desc ?? 'Item'),
            qty: Math.max(1, Number(item?.qty ?? item?.multiplier ?? 1) || 1),
            unitPrice: Math.max(0, Number(item?.unitPrice ?? item?.fee ?? item?.amount ?? 0) || 0),
          }))
        : [];
      return {
        invoiceOrNumber: String(parsed.invoiceOrNumber || ''),
        issuedBy: String(parsed.issuedBy || ''),
        issuedAt: String(parsed.issuedAt || ''),
        items,
        accountantNotes: String(parsed.accountantNotes || ''),
      };
    }

    if (Array.isArray(parsed)) {
      const items = parsed.map((item, idx) => ({
        id: String(item?.id || `legacy-${idx}`),
        kind: item?.kind || 'equipment',
        name: String(item?.name ?? item?.desc ?? 'Item'),
        qty: Math.max(1, Number(item?.qty ?? item?.multiplier ?? 1) || 1),
        unitPrice: Math.max(0, Number(item?.unitPrice ?? item?.fee ?? item?.amount ?? 0) || 0),
      }));
      return {
        ...fallback,
        items,
      };
    }
  } catch {
    // Not pure JSON; check for legacy "[{...}] \n[CFO Note]: ..." hybrid strings
    const arrayPrefixMatch = rawNotes.match(/^(\[[\s\S]*?\])\s*\n?([\s\S]*)$/);
    if (arrayPrefixMatch) {
      try {
        const legacyItems = JSON.parse(arrayPrefixMatch[1]);
        if (Array.isArray(legacyItems)) {
          return {
            ...fallback,
            items: legacyItems.map((item, idx) => ({
              id: String(item?.id || `legacy-${idx}`),
              kind: item?.kind || 'equipment',
              name: String(item?.name ?? item?.desc ?? 'Item'),
              qty: Math.max(1, Number(item?.qty ?? item?.multiplier ?? 1) || 1),
              unitPrice: Math.max(0, Number(item?.unitPrice ?? item?.fee ?? item?.amount ?? 0) || 0),
            })),
            accountantNotes: arrayPrefixMatch[2].trim(),
          };
        }
      } catch {
        // Ignore parse error and fall back to raw note string
      }
    }
  }

  return {
    ...fallback,
    accountantNotes: rawNotes,
  };
}

/**
 * Evaluate whether the client's submitted proof of payment matches the Accountant's
 * personally inputted invoice (OR number and total amount due).
 */
export function evaluateCrossReferenceMatch(payment) {
  if (!payment) {
    return {
      invoiceOrNumber: '',
      clientOrNumber: '',
      orMatches: false,
      amountMatches: false,
      hasReceipt: false,
      isCompleteMatch: false,
    };
  }
  const meta = parsePaymentMetadata(payment);
  const invoiceOrNumber = String(meta.invoiceOrNumber || '').trim();
  const clientOrNumber = String(payment.orNumber || '').trim();

  const orMatches = Boolean(
    invoiceOrNumber &&
      clientOrNumber &&
      invoiceOrNumber.toLowerCase() === clientOrNumber.toLowerCase(),
  );

  const due = Number(payment.amountDue) || 0;
  const paid = Number(payment.amountPaid) || 0;
  const amountMatches = due > 0 && paid > 0 && Math.abs(due - paid) < 0.01;
  const hasReceipt = Boolean(payment.receiptPhotoUrl);

  return {
    invoiceOrNumber,
    clientOrNumber,
    orMatches,
    amountMatches,
    hasReceipt,
    isCompleteMatch: orMatches && amountMatches && hasReceipt,
  };
}

/**
 * Determine which waiting workflow stages should transition to 'pending' when a stage
 * is approved, and whether the reservation has finished all stages (including VPAA).
 */
export function computeStageTransitionsAfterApproval({
  allStages = [],
  approvedStageId,
  approvedRoleType,
}) {
  const simulated = allStages.map((s) =>
    s.id === approvedStageId ? { ...s, status: 'approved' } : s,
  );

  const stagesToActivate = [];
  const markedPendingIds = new Set();

  const queueActivation = (stage) => {
    if (stage && stage.status === 'waiting' && !markedPendingIds.has(stage.id)) {
      markedPendingIds.add(stage.id);
      stagesToActivate.push(stage);
    }
  };

  // 1. Accountant approves initial billing & pricing -> immediately activate Client Proof of Payment
  if (approvedRoleType === 'accountant') {
    const clientStage = simulated.find(
      (s) => s.roleType === 'client-receipt-submission',
    );
    queueActivation(clientStage);
  }

  // 2. When all initial operational reviewers are approved, activate final-admin (if waiting)
  const initialStages = simulated.filter((s) =>
    INITIAL_OPERATIONAL_ROLE_TYPES.has(s.roleType),
  );
  if (initialStages.every((s) => s.status === 'approved')) {
    const finalAdminStage = simulated.find(
      (s) => s.roleType === 'final-admin' && s.status === 'waiting',
    );
    queueActivation(finalAdminStage);
  }

  // 3. Final Approver (VPAA / vp-admin) ONLY activates once ALL non-VP stages are approved
  const nonVpStages = simulated.filter(
    (s) => s.roleType !== 'vp-admin' && s.roleType !== 'final-admin-final',
  );
  if (nonVpStages.every((s) => s.status === 'approved')) {
    for (const vpStage of simulated) {
      if (
        (vpStage.roleType === 'vp-admin' || vpStage.roleType === 'final-admin-final') &&
        vpStage.status === 'waiting'
      ) {
        queueActivation(vpStage);
      }
    }
  }

  // 4. Determine whether EVERY stage in the reservation is now approved
  const afterActivation = simulated.map((s) =>
    markedPendingIds.has(s.id) ? { ...s, status: 'pending' } : s,
  );
  const isFullyApproved = afterActivation.every((s) => s.status === 'approved');

  return {
    stagesToActivate,
    isFullyApproved,
  };
}

export const PAYMENT_METHODS = [
  { value: 'university_teller', label: 'University Teller (Cashier OR)' },
  { value: 'unc_bank_deposit', label: 'UNC Bank Account (Bank Deposit Slip)' },
];

export function formatPaymentMethodLabel(method) {
  const found = PAYMENT_METHODS.find((m) => m.value === method);
  return found ? found.label : 'University Teller (Cashier OR)';
}

export const EXTERNAL_RATE_DISCLAIMER =
  'Indicative estimate only: commercial rates are confidential, reviewed annually or semi-annually by the CFO, and subject to price variance. Final official invoices are issued by Accounting within ~half a day upon receipt of a fully accomplished facility sheet.';

/**
 * Compute preliminary external rental + equipment + optional refundable security deposit estimate.
 */
export function estimateExternalCost({
  venueFeePerDay = 0,
  equipmentItems = [],
  days = 1,
  refundableDeposit = 0,
} = {}) {
  const safeDays = Math.max(1, Number(days) || 1);
  const venueTotal = Math.max(0, Number(venueFeePerDay) || 0) * safeDays;
  const equipmentTotal = (Array.isArray(equipmentItems) ? equipmentItems : []).reduce((sum, it) => {
    const qty = Math.max(0, Number(it?.qty ?? 0) || 0);
    const fee = Math.max(0, Number(it?.fee ?? it?.rentalFee ?? 0) || 0);
    return sum + qty * fee * safeDays;
  }, 0);
  const rentalSubtotal = Math.round((venueTotal + equipmentTotal) * 100) / 100;
  const safeDeposit = Math.max(0, Number(refundableDeposit) || 0);
  const grandTotal = Math.round((rentalSubtotal + safeDeposit) * 100) / 100;
  return {
    venueTotal,
    equipmentTotal,
    rentalSubtotal,
    refundableDeposit: safeDeposit,
    grandTotal,
    disclaimer: EXTERNAL_RATE_DISCLAIMER,
  };
}
