export declare const ACTIVE_RESERVATION_STATUSES: string[];
export declare const ACTIVE_RESOURCE_REQUEST_STATUSES: string[];
export declare const TERMINAL_RESERVATION_STATUSES: string[];
export declare const VALID_RESOURCE_REQUEST_STATUSES: string[];
export declare const RESOURCE_ID_TO_DB_NAME: Record<string, string>;
export declare const FRONTEND_TO_DB_NAME_ALIASES: Record<string, string>;

export declare function normalizeResourceKey(raw: string): string;
export declare function resolveResourceRecord<T extends { id: string | number; name: string }>(
  key: string,
  resources?: T[]
): T | null;

export declare function getUsableResourceQuantity(resource: any): number;

export interface ScheduleWindow {
  start: Date;
  end: Date;
}

export declare function extractScheduleWindows(schedule?: {
  dates?: any;
  dateTimes?: any;
  timeStart?: Date | string | null;
  timeEnd?: Date | string | null;
  startDate?: Date | string | null;
  endDate?: Date | string | null;
}): ScheduleWindow[];

export declare function doWindowsOverlap(a: ScheduleWindow, b: ScheduleWindow): boolean;

export declare function computeInventoryAvailability(
  prisma: any,
  options?: {
    startDate?: Date | string | null;
    endDate?: Date | string | null;
    dates?: any;
    dateTimes?: any;
    excludeReservationId?: number | string | null;
    now?: Date;
  }
): Promise<{
  availability: Record<string, number>;
  availabilityById: Record<string, number>;
  resources: any[];
}>;

export declare function resolveRequestedResources(
  prisma: any,
  input?: {
    equipmentRequests?: Record<string, number> | null;
    resourceRequests?: Array<{ resourceId?: string | number; name?: string; quantityRequested?: number }> | null;
  }
): Promise<{
  items: Array<{
    resourceId: string | number;
    resource: any;
    quantityRequested: number;
    feeSnapshot: number;
  }>;
  hasIctResource: boolean;
  hasLedWall: boolean;
}>;

export declare function validateResourceAvailability(
  prisma: any,
  input?: {
    requestedItems?: Array<{
      resourceId: string | number;
      quantityRequested: number;
      resource?: { name?: string };
      resourceName?: string;
    }>;
    schedule?: {
      startDate?: Date | string | null;
      endDate?: Date | string | null;
      timeStart?: Date | string | null;
      timeEnd?: Date | string | null;
      dates?: any;
      dateTimes?: any;
    };
    excludeReservationId?: number | string | null;
    now?: Date;
  }
): Promise<{
  ok: boolean;
  conflicts: Array<{
    resourceId: string | number;
    resourceName: string;
    requested: number;
    available: number;
  }>;
  availability: Record<string, number>;
  availabilityById: Record<string, number>;
}>;

export declare function formatResourceConflictMessage(
  conflicts?: Array<{
    resourceId: string | number;
    resourceName: string;
    requested: number;
    available: number;
  }>
): string;

export declare function applyEquipmentRequestUpdate(
  prisma: any,
  input?: {
    id?: number | string;
    status?: string;
    user?: { id?: number } | null;
  }
): Promise<{
  updated?: any;
  errorStatus?: number;
  error?: string;
}>;
