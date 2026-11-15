import { describe, expect, it } from 'vitest';
import {
  buildInitialInvoiceItems,
  calculateInvoiceTotal,
  computeStageTransitionsAfterApproval,
  evaluateCrossReferenceMatch,
  getInitialWorkflowStageStatus,
  normalizeInitialWorkflowStages,
  parsePaymentMetadata,
  serializePaymentNotes,
} from '../lib/paymentBillingUtils.js';
import { workflowEngine } from '../components/WorkflowEngine';

describe('Accountant Billing, Multiplier & VPAA Gating Workflow', () => {
  it('initializes guest workflow with Accountant pending and receipt/revalidation/VPAA waiting', () => {
    const chain = workflowEngine.generateApprovalChain({
      requestingDepartment: 'External Organization',
      activityType: 'guest',
      facility: 'E-Library',
      isGuest: true,
    });
    const normalized = normalizeInitialWorkflowStages(chain);

    const statusByRole = Object.fromEntries(
      normalized.map((s) => [s.roleType, s.status]),
    );

    expect(statusByRole['safety-officer']).toBe('pending');
    expect(statusByRole['venue-coordinator']).toBe('pending');
    expect(statusByRole['accountant']).toBe('pending');
    expect(statusByRole['final-admin']).toBe('waiting');
    expect(statusByRole['client-receipt-submission']).toBe('waiting');
    expect(statusByRole['accountant-revalidation']).toBe('waiting');
    expect(statusByRole['vp-admin']).toBe('waiting');
  });

  it('pre-loads requested equipment with requested quantity multipliers and zero manual prices (no auto ₱3,500)', () => {
    const reservation = {
      facility: { name: 'E-Library', rentalFee: 3500 },
      dates: JSON.stringify(['2026-11-19T00:00:00.000Z', '2026-11-20T00:00:00.000Z']),
      resourceRequests: [
        {
          resourceId: 'res-flag',
          quantityRequested: 3,
          resource: { name: 'UNC Flag', rentalFee: 150 },
        },
        {
          resourceId: 'res-mic',
          quantityRequested: 2,
          resource: { name: 'Wireless Microphone', rentalFee: 200 },
        },
      ],
    };

    const items = buildInitialInvoiceItems(reservation);

    expect(items).toEqual([
      { id: 'res-flag', kind: 'equipment', name: 'UNC Flag', qty: 3, unitPrice: 0 },
      {
        id: 'res-mic',
        kind: 'equipment',
        name: 'Wireless Microphone',
        qty: 2,
        unitPrice: 0,
      },
      {
        id: 'venue-rental',
        kind: 'venue',
        name: 'E-Library Venue Rental',
        qty: 2,
        unitPrice: 0,
      },
    ]);
    expect(calculateInvoiceTotal(items)).toBe(0);

    // Accountant manually inputs unit prices per equipment + venue
    items[0].unitPrice = 100; // 100 * 3 = 300
    items[1].unitPrice = 250; // 250 * 2 = 500
    items[2].unitPrice = 1500; // 1500 * 2 = 3000
    expect(calculateInvoiceTotal(items)).toBe(3800);
  });

  it('preserves Accountant OR# and itemized breakdown across client proof submission for Stage 6 cross-reference', () => {
    const notes = serializePaymentNotes({
      invoiceOrNumber: 'OR-2026-0881',
      issuedBy: 'Sheryl M. Bascuña',
      items: [
        { id: 'res-flag', kind: 'equipment', name: 'UNC Flag', qty: 3, unitPrice: 100 },
      ],
      accountantNotes: 'Pay at UNC Cashier Window 2',
    });

    const payment = {
      amountDue: 300,
      amountPaid: 300,
      orNumber: 'or-2026-0881', // Client typed submitted OR#
      receiptPhotoUrl: 'data:image/jpeg;base64,fake',
      notes,
    };

    const parsed = parsePaymentMetadata(payment);
    expect(parsed.invoiceOrNumber).toBe('OR-2026-0881');
    expect(parsed.items).toHaveLength(1);
    expect(parsed.items[0].qty).toBe(3);

    const matchEval = evaluateCrossReferenceMatch(payment);
    expect(matchEval.orMatches).toBe(true);
    expect(matchEval.amountMatches).toBe(true);
    expect(matchEval.hasReceipt).toBe(true);
    expect(matchEval.isCompleteMatch).toBe(true);

    const mismatchEval = evaluateCrossReferenceMatch({
      ...payment,
      orNumber: 'OR-WRONG',
      amountPaid: 250,
    });
    expect(mismatchEval.orMatches).toBe(false);
    expect(mismatchEval.amountMatches).toBe(false);
    expect(mismatchEval.isCompleteMatch).toBe(false);
  });

  it('advances workflow strictly: Accountant -> Client Receipt -> Accountant Re-Validation -> VPAA last', () => {
    const baseStages = [
      { id: 's1', stageOrder: 1, stageName: 'Safety', roleType: 'safety-officer', status: 'pending' },
      { id: 's2', stageOrder: 2, stageName: 'Venue', roleType: 'venue-coordinator', status: 'pending' },
      { id: 's3', stageOrder: 3, stageName: 'GBMO', roleType: 'final-admin', status: 'waiting' },
      { id: 's4', stageOrder: 4, stageName: 'Accountant', roleType: 'accountant', status: 'pending' },
      { id: 's5', stageOrder: 5, stageName: 'Client Proof', roleType: 'client-receipt-submission', status: 'waiting' },
      { id: 's6', stageOrder: 6, stageName: 'Accountant Reval', roleType: 'accountant-revalidation', status: 'waiting' },
      { id: 's7', stageOrder: 7, stageName: 'VPAA', roleType: 'vp-admin', status: 'waiting' },
    ];

    // Step 1: Accountant approves billing even if Safety/Venue are still open -> informs client right away
    const afterAccountant = computeStageTransitionsAfterApproval({
      allStages: baseStages,
      approvedStageId: 's4',
      approvedRoleType: 'accountant',
    });
    expect(afterAccountant.stagesToActivate.map((s) => s.roleType)).toEqual([
      'client-receipt-submission',
    ]);
    expect(afterAccountant.isFullyApproved).toBe(false);

    // Step 2: Client submits receipt (s5 approved, s6 pending) & operational stages finish,
    // Accountant approves s6 -> VPAA finally becomes pending!
    const readyForReval = [
      { ...baseStages[0], status: 'approved' },
      { ...baseStages[1], status: 'approved' },
      { ...baseStages[2], status: 'approved' },
      { ...baseStages[3], status: 'approved' },
      { ...baseStages[4], status: 'approved' }, // checked!
      { ...baseStages[5], status: 'pending' },
      { ...baseStages[6], status: 'waiting' },
    ];
    const afterReval = computeStageTransitionsAfterApproval({
      allStages: readyForReval,
      approvedStageId: 's6',
      approvedRoleType: 'accountant-revalidation',
    });
    expect(afterReval.stagesToActivate.map((s) => s.roleType)).toEqual(['vp-admin']);
    expect(afterReval.isFullyApproved).toBe(false);

    // Step 3: VPAA approves last stage -> fully approved
    const readyForVp = readyForReval.map((s) =>
      s.id === 's6' ? { ...s, status: 'approved' } : s.id === 's7' ? { ...s, status: 'pending' } : s,
    );
    const afterVp = computeStageTransitionsAfterApproval({
      allStages: readyForVp,
      approvedStageId: 's7',
      approvedRoleType: 'vp-admin',
    });
    expect(afterVp.stagesToActivate).toEqual([]);
    expect(afterVp.isFullyApproved).toBe(true);
  });

  it('keeps helper status logic consistent for non-payment operational stages', () => {
    expect(getInitialWorkflowStageStatus('safety-officer', true)).toBe('pending');
    expect(getInitialWorkflowStageStatus('final-admin', true)).toBe('waiting');
    expect(getInitialWorkflowStageStatus('final-admin', false)).toBe('pending');
    expect(getInitialWorkflowStageStatus('client-receipt-submission', true)).toBe('waiting');
    expect(getInitialWorkflowStageStatus('accountant-revalidation', true)).toBe('waiting');
    expect(getInitialWorkflowStageStatus('vp-admin', true)).toBe('waiting');
  });
});
