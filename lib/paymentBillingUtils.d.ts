export const INITIAL_ACTIVE_ROLE_TYPES: Set<string>;
export const INITIAL_OPERATIONAL_ROLE_TYPES: Set<string>;

export interface InvoiceLineItem {
  id: string;
  kind: 'equipment' | 'venue' | 'extra';
  name: string;
  qty: number;
  unitPrice: number;
}

export interface ParsedPaymentMetadata {
  invoiceOrNumber: string;
  issuedBy: string;
  issuedAt: string;
  items: InvoiceLineItem[];
  accountantNotes: string;
}

export interface CrossReferenceEvaluation {
  invoiceOrNumber: string;
  clientOrNumber: string;
  orMatches: boolean;
  amountMatches: boolean;
  hasReceipt: boolean;
  isCompleteMatch: boolean;
}

export function getInitialWorkflowStageStatus(
  roleType: string,
  hasInitialParallelStages?: boolean,
): 'pending' | 'waiting';

export function normalizeInitialWorkflowStages<T extends { roleType: string; stageOrder?: number }>(
  stages?: T[],
): Array<T & { stageOrder: number; status: 'pending' | 'waiting' }>;

export function countReservationDays(reservation: any): number;

export function buildInitialInvoiceItems(reservation: any): InvoiceLineItem[];

export function calculateInvoiceTotal(
  items?: Array<{ unitPrice?: number; fee?: number; amount?: number; qty?: number; multiplier?: number }>,
): number;

export function serializePaymentNotes(params?: {
  invoiceOrNumber?: string;
  issuedBy?: string;
  issuedAt?: string;
  items?: Array<Partial<InvoiceLineItem> & { desc?: string; amount?: number; fee?: number; multiplier?: number }>;
  accountantNotes?: string;
}): string;

export function parsePaymentMetadata(payment: any): ParsedPaymentMetadata;

export function evaluateCrossReferenceMatch(payment: any): CrossReferenceEvaluation;

export function computeStageTransitionsAfterApproval<
  T extends { id: string; roleType: string; status: string; stageOrder?: number; stageName?: string },
>(params: {
  allStages?: T[];
  approvedStageId: string;
  approvedRoleType: string;
}): {
  stagesToActivate: T[];
  isFullyApproved: boolean;
};

export const PAYMENT_METHODS: Array<{ value: string; label: string }>;
export const EXTERNAL_RATE_DISCLAIMER: string;
export function formatPaymentMethodLabel(method?: string | null): string;
export function estimateExternalCost(params?: {
  venueFeePerDay?: number;
  equipmentItems?: Array<{ qty?: number; fee?: number; rentalFee?: number }>;
  days?: number;
  refundableDeposit?: number;
}): {
  venueTotal: number;
  equipmentTotal: number;
  rentalSubtotal: number;
  refundableDeposit: number;
  grandTotal: number;
  disclaimer: string;
};
