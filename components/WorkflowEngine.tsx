// Dynamic Workflow Engine for F.R.M.S.-UNC
// Updated per GBM Facility/Activity Sheet UNC-FM-GB-25

import { resolveSponsorRouting } from "../lib/sponsorRoutingUtils.js";

export interface ApproverInfo {
  id: string;
  name: string;
  role: string;
  email: string;
  roleType?: string;
}

export interface ApprovalStageDefinition {
  roleType:
    | "organization-adviser"
    | "safety-officer"
    | "initial-faculty"
    | "venue-coordinator"
    | "final-admin"
    | "sports-development-office"
    | "vp-admin"
    | "accountant"
    | "client-receipt-submission"
    | "accountant-revalidation";
  stageName: string;
  approver: ApproverInfo;
  priority: number;
}

export interface RequestData {
  requestingDepartment: string;
  activityType: "student" | "university" | "guest";
  facility: string;
  expectedAttendees?: number;
  suspendClasses?: boolean;
  isGuest?: boolean;
  isFundraising?: boolean; // student-sponsored fundraising triggers CFO payment stage
  isJointSponsored?: boolean; // GBMO Rule #8: jointly sponsored with outside group -> CFO billing + contract track
  formVariant?: "internal-academic" | "internal-non-academic" | "external";
  includeOrganizationAdviser?: boolean;
}

/**
 * Dynamic Workflow Engine
 * Updated routing per GBM sheet UNC-FM-GB-25:
 *
 * Stage 1 — Safety Officer (IX. Safety Compliance on the form)
 * Stage 2 — Dean / Department Head (Approved for Activity signatory)
 * Stage 3 — Venue Coordinator (GBMO initial staff)
 * Stage 4 — Grounds & Buildings Superintendent (Engr. Christian R. Encila)
 * Stage 5 — VP for Admin & Auxiliary Services (Engr. Leon B. Palmiano IV)
 *
 * Students additionally start with the Organization Adviser (accountable signatory).
 * Guests/fundraising add a parallel Accounting track (Accountant invoice -> client OR -> cross-reference)
 * that runs simultaneously with the operational track; GBMO is locked until the initial
 * operational approvers sign, and the VPAA unlocks only when both tracks are done.
 * (Routing rules live in lib/workflowRules.js and are enforced server-side.)
 */
export class WorkflowEngine {
  generateApprovalChain(requestData: RequestData): ApprovalStageDefinition[] {
    if (requestData.isGuest || requestData.activityType === "guest" || requestData.formVariant === "external") {
      return this.generateGuestApprovalChain(requestData.facility || "");
    }
    const isStudent = requestData.activityType === "student";
    const sponsorRouting = resolveSponsorRouting(requestData.requestingDepartment);
    const rawChain =
      requestData.isFundraising && isStudent
        ? this.generateStudentFundraisingChain(requestData.facility, requestData.formVariant)
        : this.generateInternalApprovalChain(requestData.facility, requestData.formVariant);
    // University-wide organizations (under OSA, not tied to a college) skip the college Dean stage
    let chain = sponsorRouting.shouldSkipDeanStage
      ? rawChain.filter((stage) => stage.roleType !== "initial-faculty")
      : rawChain;
    // GBMO Rule #8: Activities sponsored jointly with outside groups require a contract with
    // facilities, date, time, and official rental amount -> add parallel Accounting & Contract track before VPAA.
    if (requestData.isJointSponsored) {
      const hasAccountingTrack = chain.some((s) => s.roleType === "accountant-revalidation");
      if (!hasAccountingTrack) {
        const withoutOldAccountant = chain.filter((s) => s.roleType !== "accountant");
        const vpIdx = withoutOldAccountant.findIndex((s) => s.roleType === "vp-admin");
        const accountingContractStages: ApprovalStageDefinition[] = [
          {
            roleType: "accountant",
            stageName: "Chief Financial Officer - Issue Rental Billing (Joint-Sponsorship Contract)",
            approver: {
              id: "accountant",
              name: "Sheryl M. Bascuña",
              role: "Chief Financial Officer",
              email: "accountant@unc.edu.ph",
            },
            priority: 1,
          },
          {
            roleType: "client-receipt-submission",
            stageName: "Signed Contract & Proof of Payment (OR) Submission",
            approver: {
              id: "client",
              name: "Requester",
              role: "Requester",
              email: "requester@unc.edu.ph",
            },
            priority: 2,
          },
          {
            roleType: "accountant-revalidation",
            stageName: "Chief Financial Officer - Verify Signed Contract & Official Receipt",
            approver: {
              id: "accountant",
              name: "Sheryl M. Bascuña",
              role: "Chief Financial Officer",
              email: "accountant@unc.edu.ph",
            },
            priority: 3,
          },
        ];
        if (vpIdx >= 0) {
          chain = [
            ...withoutOldAccountant.slice(0, vpIdx),
            ...accountingContractStages,
            ...withoutOldAccountant.slice(vpIdx),
          ];
        } else {
          chain = [...withoutOldAccountant, ...accountingContractStages];
        }
      }
    }
    // Students filing as an organization must be endorsed by their Organization Adviser first.
    const needsOrgAdviser = requestData.includeOrganizationAdviser ?? isStudent;
    return needsOrgAdviser ? [this.organizationAdviserStage(), ...chain] : chain;
  }

  /** Organization Adviser - initial approver for student-organization requests. */
  private organizationAdviserStage(): ApprovalStageDefinition {
    return {
      roleType: "organization-adviser",
      stageName: "Organization Adviser (Accountable Signatory)",
      approver: {
        id: "organization-adviser",
        name: "Organization Adviser",
        role: "Organization Adviser",
        email: "adviser@unc.edu.ph",
      },
      priority: 0,
    };
  }

  /** Standard 5-stage chain for students, faculty, university events */
  private generateInternalApprovalChain(
    facilityName: string,
    formVariant?: "internal-academic" | "internal-non-academic" | "external",
  ): ApprovalStageDefinition[] {
    const isSportsFacility = /sports palace|covered court/i.test(facilityName);
    const isCombinedCourt = facilityName.includes("Combined") || (facilityName.includes("Court A") && facilityName.includes("Court B"));
    const venueStages: ApprovalStageDefinition[] = isSportsFacility
      ? [
          {
            roleType: "venue-coordinator",
            stageName: "Venue Coordinator (GBMO Staff)",
            approver: {
              id: "venue-coordinator",
              name: "Venue Coordinator",
              role: "Venue Coordinator",
              email: "coord.sportspalace@unc.edu.ph",
            },
            priority: 2,
          },
          {
            roleType: "sports-development-office",
            stageName: "Sports Development Office (Sports Facility Co-Approval)",
            approver: {
              id: "admin-sports-development-office",
              name: "Sports Development Office",
              role: "Sports Development Office",
              email: "sportsdev@unc.edu.ph",
            },
            priority: 2,
          },
        ]
      : [
          {
            roleType: "venue-coordinator",
            stageName: "Venue Coordinator (GBMO Staff)",
            approver: {
              id: "venue-coordinator",
              name: "Venue Coordinator",
              role: "Venue Coordinator",
              email: "coord.sportspalace@unc.edu.ph",
            },
            priority: 2,
          },
        ];
    const docTag = formVariant === "internal-non-academic"
      ? " [UNC-FM-GB-25]"
      : formVariant === "internal-academic"
        ? " [UNC-FM-GB-24 — DSAA Recommending Oversight]"
        : "";
    const finalAdminStageName = (isCombinedCourt
      ? "Grounds and Buildings Superintendent (Special 1,000 Occupancy Clearance - Engr. Christian R. Encila)"
      : "Grounds and Buildings Superintendent (Final Admin Clearance - Engr. Christian R. Encila)") + docTag;

    return [
      {
        roleType: "safety-officer",
        stageName: "Safety Officer (Safety Compliance)",
        approver: {
          id: "safety-officer",
          name: "Safety Officer",
          role: "Safety Officer",
          email: "safety.officer@unc.edu.ph",
        },
        priority: 0,
      },
      {
        roleType: "initial-faculty",
        stageName: "Dean / Department Head",
        approver: {
          id: "dean-dept-head",
          name: "Dean / Department Head",
          role: "Dean / Department Head",
          email: "dean.cs@unc.edu.ph",
        },
        priority: 1,
      },
      ...venueStages,
      {
        roleType: "final-admin",
        stageName: finalAdminStageName,
        approver: {
          id: "admin-gbmo",
          name: "Engr. Christian R. Encila",
          role: "Grounds and Buildings Superintendent",
          email: "admin.gbmo@unc.edu.ph",
        },
        priority: 3,
      },
      {
        roleType: "vp-admin",
        stageName: "VP for Administration & Auxiliary Services",
        approver: {
          id: "vp-admin",
          name: "Engr. Leon B. Palmiano IV",
          role: "VP for Administration & Auxiliary Services",
          email: "admin.vp@unc.edu.ph",
        },
        priority: 4,
      },
    ];
  }

  /**
   * Student Fundraising chain (Rule 7), with SDO co-approval for Sports Palace & Covered Courts.
   */
  private generateStudentFundraisingChain(
    facilityName: string,
    _formVariant?: "internal-academic" | "internal-non-academic" | "external",
  ): ApprovalStageDefinition[] {
    const isSportsFacility = /sports palace|covered court/i.test(facilityName);
    return [
      {
        roleType: "safety-officer",
        stageName: "Safety Officer (Safety Compliance)",
        approver: {
          id: "safety-officer",
          name: "Safety Officer",
          role: "Safety Officer",
          email: "safety.officer@unc.edu.ph",
        },
        priority: 0,
      },
      {
        roleType: "initial-faculty",
        stageName: "Dean / Department Head",
        approver: {
          id: "dean-dept-head",
          name: "Dean / Department Head",
          role: "Dean / Department Head",
          email: "dean.cs@unc.edu.ph",
        },
        priority: 1,
      },
      {
        roleType: "venue-coordinator",
        stageName: "Venue Coordinator (GBMO Staff)",
        approver: {
          id: "venue-coordinator",
          name: "Venue Coordinator",
          role: "Venue Coordinator",
          email: "coord.sportspalace@unc.edu.ph",
        },
        priority: 2,
      },
      ...(isSportsFacility
        ? [{
            roleType: "sports-development-office" as const,
            stageName: "Sports Development Office (Sports Facility Co-Approval)",
            approver: {
              id: "admin-sports-development-office",
              name: "Sports Development Office",
              role: "Sports Development Office",
              email: "sportsdev@unc.edu.ph",
            },
            priority: 3,
          }]
        : []),
      {
        roleType: "final-admin",
        stageName: "Grounds and Buildings Superintendent",
        approver: {
          id: "admin-gbmo",
          name: "Engr. Christian R. Encila",
          role: "Grounds and Buildings Superintendent",
          email: "admin.gbmo@unc.edu.ph",
        },
        priority: isSportsFacility ? 4 : 3,
      },
      {
        roleType: "accountant",
        stageName: "Chief Financial Officer (Fundraising Fee Clearance - Simultaneous)",
        approver: {
          id: "accountant",
          name: "Sheryl M. Bascuña",
          role: "Chief Financial Officer",
          email: "accountant@unc.edu.ph",
        },
        priority: isSportsFacility ? 5 : 4,
      },
      {
        roleType: "vp-admin",
        stageName: "VP for Administration & Auxiliary Services",
        approver: {
          id: "vp-admin",
          name: "Engr. Leon B. Palmiano IV",
          role: "VP for Administration & Auxiliary Services",
          email: "admin.vp@unc.edu.ph",
        },
        priority: isSportsFacility ? 6 : 5,
      },
    ];
  }

  /**
   * External-guest chain - two simultaneous tracks that converge at the VPAA.
   *
   *  Track A (Operations): Safety/Security Officer + Venue Coordinator (simultaneous)
   *                        -> GBMO Superintendent (locked until both approve)
   *  Track B (Accounting): Accountant issues Invoice (early) -> Client submits OR
   *                        -> Accountant cross-references OR
   *  Converge:             VPAA unlocks after Track A + Track B are approved.
   */
  private generateGuestApprovalChain(facilityName: string = ""): ApprovalStageDefinition[] {
    const isSportsFacility = /sports palace|covered court/i.test(facilityName);
    return [
      {
        roleType: "safety-officer",
        stageName: "Safety / Security Officer (Safety Compliance)",
        approver: {
          id: "safety-officer",
          name: "Safety Officer",
          role: "Safety Officer",
          email: "safety.officer@unc.edu.ph",
        },
        priority: 0,
      },
      {
        roleType: "venue-coordinator",
        stageName: "Venue Coordinator (GBMO Staff)",
        approver: {
          id: "venue-coordinator",
          name: "Venue Coordinator",
          role: "Venue Coordinator",
          email: "coord.sportspalace@unc.edu.ph",
        },
        priority: 0,
      },
      ...(isSportsFacility
        ? [
            {
              roleType: "sports-development-office" as const,
              stageName: "Sports Development Office (Sports Facility Co-Approval)",
              approver: {
                id: "admin-sports-development-office",
                name: "Sports Development Office",
                role: "Sports Development Office",
                email: "sportsdev@unc.edu.ph",
              },
              priority: 0,
            },
          ]
        : []),
      {
        roleType: "accountant",
        stageName: "Chief Financial Officer - Issue Invoice (Equipment x Rate x Duration)",
        approver: {
          id: "accountant",
          name: "Sheryl M. Bascuña",
          role: "Chief Financial Officer",
          email: "accountant@unc.edu.ph",
        },
        priority: 0,
      },
      {
        roleType: "final-admin",
        stageName: "Grounds and Buildings Superintendent (Operational Clearance)",
        approver: {
          id: "admin-gbmo",
          name: "Engr. Christian R. Encila",
          role: "Grounds and Buildings Superintendent",
          email: "admin.gbmo@unc.edu.ph",
        },
        priority: 1,
      },
      {
        roleType: "client-receipt-submission",
        stageName: "Client Receipt (OR) Submission",
        approver: {
          id: "client",
          name: "Client User",
          role: "Client",
          email: "client@unc.edu.ph",
        },
        priority: 1,
      },
      {
        roleType: "accountant-revalidation",
        stageName: "Chief Financial Officer - Cross-Reference Official Receipt",
        approver: {
          id: "accountant",
          name: "Sheryl M. Bascuña",
          role: "Chief Financial Officer",
          email: "accountant@unc.edu.ph",
        },
        priority: 2,
      },
      {
        roleType: "vp-admin",
        stageName:
          "VP for Administration & Auxiliary Services (Final Confirmation)",
        approver: {
          id: "vp-admin",
          name: "Engr. Leon B. Palmiano IV",
          role: "VP for Administration & Auxiliary Services",
          email: "admin.vp@unc.edu.ph",
        },
        priority: 6,
      },
    ];
  }

  getTotalStages(requestData: RequestData): number {
    return this.generateApprovalChain(requestData).length;
  }
}

// Export singleton instance
export const workflowEngine = new WorkflowEngine();

export function generateApprovalWorkflow(requestData: RequestData) {
  return workflowEngine.generateApprovalChain(requestData);
}
