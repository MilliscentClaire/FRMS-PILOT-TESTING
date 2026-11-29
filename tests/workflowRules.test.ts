import { describe, it, expect } from "vitest";
import {
  getInitialStageStatus,
  getUnlockableStages,
  isWorkflowComplete,
  getStageTrack,
} from "../lib/workflowRules";
import { workflowEngine } from "../components/WorkflowEngine";

describe("Dual-track workflowRules & WorkflowEngine", () => {
  it("puts Organization Adviser at Stage 1 for student org requests and fixes VPAA surname to Palmiano", () => {
    const chain = workflowEngine.generateApprovalChain({
      requestingDepartment: "College of Computer Studies",
      activityType: "student",
      facility: "Sports Palace",
    });

    expect(chain[0].roleType).toBe("organization-adviser");
    const vpaa = chain.find((s) => s.roleType === "vp-admin");
    expect(vpaa?.approver.name).toBe("Engr. Leon B. Palmiano IV");
  });

  it("runs External Guest Track B (Accountant Invoice) simultaneously with Track A, while locking GBMO and VPAA", () => {
    const chain = workflowEngine.generateApprovalChain({
      requestingDepartment: "External Organization",
      activityType: "guest",
      facility: "Sports Palace",
      isGuest: true,
    });

    const stages: { id: string; roleType: string; status: string }[] = chain.map((s, idx) => ({
      id: `st-${idx + 1}`,
      roleType: s.roleType,
      status: getInitialStageStatus(s.roleType, chain),
    }));

    // Track partitioning
    expect(getStageTrack("safety-officer")).toBe("A");
    expect(getStageTrack("final-admin")).toBe("A");
    expect(getStageTrack("accountant")).toBe("B");
    expect(getStageTrack("client-receipt-submission")).toBe("B");
    expect(getStageTrack("accountant-revalidation")).toBe("B");
    expect(getStageTrack("vp-admin")).toBe("FINAL");

    // Initial statuses: Safety + Venue Coord + Sports Dev (for Sports Palace) + Accountant start pending
    const byRole = (r: string) => stages.find((s) => s.roleType === r)!;
    expect(byRole("safety-officer").status).toBe("pending");
    expect(byRole("venue-coordinator").status).toBe("pending");
    expect(byRole("sports-development-office").status).toBe("pending");
    expect(byRole("accountant").status).toBe("pending");
    expect(byRole("final-admin").status).toBe("waiting");
    expect(byRole("client-receipt-submission").status).toBe("waiting");
    expect(byRole("accountant-revalidation").status).toBe("waiting");
    expect(byRole("vp-admin").status).toBe("waiting");

    // Approving Accountant early unlocks ONLY client-receipt-submission (not VPAA, not GBMO)
    byRole("accountant").status = "approved";
    expect(getUnlockableStages(stages).map((s) => s.roleType)).toEqual([
      "client-receipt-submission",
    ]);

    // Approving Safety & Venue Coordinator without Sports Dev still keeps GBMO waiting
    byRole("client-receipt-submission").status = "pending";
    byRole("safety-officer").status = "approved";
    expect(getUnlockableStages(stages)).toEqual([]);
    byRole("venue-coordinator").status = "approved";
    expect(getUnlockableStages(stages)).toEqual([]);

    // Approving Sports Development Office too unlocks GBMO
    byRole("sports-development-office").status = "approved";
    expect(getUnlockableStages(stages).map((s) => s.roleType)).toEqual([
      "final-admin",
    ]);

    // Approving GBMO alone still keeps VPAA locked until Track B finishes
    byRole("final-admin").status = "approved";
    expect(getUnlockableStages(stages)).toEqual([]);

    // Completing Track B unlocks VPAA
    byRole("client-receipt-submission").status = "approved";
    byRole("accountant-revalidation").status = "pending";
    byRole("accountant-revalidation").status = "approved";
    expect(getUnlockableStages(stages).map((s) => s.roleType)).toEqual([
      "vp-admin",
    ]);

    byRole("vp-admin").status = "approved";
    expect(isWorkflowComplete(stages)).toBe(true);
  });
});
