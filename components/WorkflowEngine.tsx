// Dynamic Workflow Engine for F.R.E.A.S.-UNC
// Generates approval chains based on request conditions

export interface ApproverInfo {
  id: string;
  name: string;
  role: string;
  email: string;
}

export interface ApprovalStageDefinition {
  roleType: 'initial-faculty' | 'venue-coordinator' | 'final-admin' | 'vp-admin' | 'accountant' | 'final-admin-final';
  stageName: string;
  approver: ApproverInfo;
  priority: number; // Lower number = earlier in sequence
}

export interface ApproverInfo {
  id: string;
  name: string;
  role: string;
  email: string;
  roleType?: 'initial-faculty' | 'venue-coordinator' | 'final-admin' | 'vp-admin' | 'accountant' | 'final-admin-final';
}

// Central Routing Table - Admin Configurable
export const ROUTING_TABLE = {
  // Department-based routing
  departmentHeads: {
    'College Student Council': {
      id: 'dean-student-affairs',
      name: 'Dean of Student Affairs',
      role: 'Department Head',
      email: 'dean.studentaffairs@unc.edu.ph',
    },
    'Information Technology Department': {
      id: 'dean-cs',
      name: 'Dean of Computer Studies',
      role: 'Department Head',
      email: 'dean.cs@unc.edu.ph',
    },
    'College of Engineering': {
      id: 'dean-engineering',
      name: 'Dean of Engineering',
      role: 'Department Head',
      email: 'dean.engineering@unc.edu.ph',
    },
    'Career Development Office': {
      id: 'director-cdo',
      name: 'Director of Career Development',
      role: 'Department Head',
      email: 'director.cdo@unc.edu.ph',
    },
    'College of Business Administration': {
      id: 'dean-cba',
      name: 'Dean of Business Administration',
      role: 'Department Head',
      email: 'dean.cba@unc.edu.ph',
    },
    'College of Arts and Sciences': {
      id: 'dean-cas',
      name: 'Dean of Arts and Sciences',
      role: 'Department Head',
      email: 'dean.cas@unc.edu.ph',
    },
    'College of Education': {
      id: 'dean-education',
      name: 'Dean of Education',
      role: 'Department Head',
      email: 'dean.education@unc.edu.ph',
    },
  },

  // Activity type-based routing
  activityTypeApprovers: {
    'student': {
      id: 'dean-student-affairs-activity',
      name: 'Dean of Student Affairs',
      role: 'Student Activities Coordinator',
      email: 'dean.studentaffairs@unc.edu.ph',
    },
    'university': {
      id: 'vp-academic-affairs',
      name: 'VP for Academic Affairs',
      role: 'University Events Coordinator',
      email: 'vp.academic@unc.edu.ph',
    },
  },

  // Venue-based routing
  venueCoordinators: {
    'Sports Palace': {
      id: 'coord-sports-palace',
      name: 'Sports Palace Coordinator',
      role: 'Venue Coordinator',
      email: 'coord.sportspalace@unc.edu.ph',
    },
    'Chapel': {
      id: 'coord-chapel',
      name: 'Chapel Coordinator',
      role: 'Venue Coordinator',
      email: 'coord.chapel@unc.edu.ph',
    },
    'Social Hall': {
      id: 'coord-social-hall',
      name: 'Social Hall Coordinator',
      role: 'Venue Coordinator',
      email: 'coord.socialhall@unc.edu.ph',
    },
    'Covered Court A': {
      id: 'coord-covered-court',
      name: 'Covered Court Coordinator',
      role: 'Venue Coordinator',
      email: 'coord.courts@unc.edu.ph',
    },
    'Covered Court B': {
      id: 'coord-covered-court',
      name: 'Covered Court Coordinator',
      role: 'Venue Coordinator',
      email: 'coord.courts@unc.edu.ph',
    },
    'Student Pavilion': {
      id: 'coord-pavilion',
      name: 'Student Pavilion Coordinator',
      role: 'Venue Coordinator',
      email: 'coord.pavilion@unc.edu.ph',
    },
    'AVR / E-Library': {
      id: 'coord-avr',
      name: 'AVR Coordinator',
      role: 'Venue Coordinator',
      email: 'coord.avr@unc.edu.ph',
    },
    'AVR-EA': {
      id: 'coord-avr-ea',
      name: 'AVR-EA Coordinator',
      role: 'Venue Coordinator',
      email: 'coord.avrea@unc.edu.ph',
    },
    'Dance Studio': {
      id: 'coord-dance-studio',
      name: 'Dance Studio Coordinator',
      role: 'Venue Coordinator',
      email: 'coord.dancestudio@unc.edu.ph',
    },
  },

  // Fixed final administrator
  finalAdministrator: {
    id: 'admin-gbmo',
    name: 'GBMO Administrator',
    role: 'Central Administrator',
    email: 'admin.gbmo@unc.edu.ph',
  },

  // Accountant for guest payment verification
  accountant: {
    id: 'accountant-main',
    name: 'University Accountant',
    role: 'Accountant',
    email: 'accountant@unc.edu.ph',
  },

  // Special conditions routing (can be extended)
  specialConditions: {
    // If expected attendees > 300, add VP approval
    largeEvent: {
      threshold: 300,
      approver: {
        id: 'vp-admin',
        name: 'VP for Administration',
        role: 'VP for Administration',
        email: 'vp.admin@unc.edu.ph',
        roleType: 'vp-admin',
      },
    },
    // If suspend classes = true, add Academic VP
    classSuspension: {
      approver: {
        id: 'vp-academic',
        name: 'VP for Academic Affairs',
        role: 'VP for Academic Affairs',
        email: 'vp.academic@unc.edu.ph',
      },
    },
  },
};

export interface RequestData {
  requestingDepartment: string;
  activityType: 'student' | 'university' | 'guest';
  facility: string;
  expectedAttendees?: number;
  suspendClasses?: boolean;
  isGuest?: boolean;
}

/**
 * Dynamic Workflow Engine
 * Evaluates request data and generates a custom approval chain
 */
export class WorkflowEngine {
  private routingTable = ROUTING_TABLE;

  /**
   * Generate complete approval chain for a request
   */
  generateApprovalChain(requestData: RequestData): ApprovalStageDefinition[] {
    // GUEST ROUTE: 5-stage workflow with payment
    if (requestData.isGuest || requestData.activityType === 'guest') {
      return this.generateGuestApprovalChain(requestData);
    }

    const stages: ApprovalStageDefinition[] = [];
    let priority = 0;

    // PHASE 1: Initial Faculty Approvers (Dynamic)
    const initialApprovers = this.getInitialApprovers(requestData);
    initialApprovers.forEach((approver) => {
      stages.push({
        roleType: (approver.roleType as any) || 'initial-faculty',
        stageName: approver.role,
        approver: approver,
        priority: priority++,
      });
    });

    // PHASE 2: Venue Coordinator (Fixed position, but dynamic selection)
    const venueCoordinator = this.getVenueCoordinator(requestData.facility);
    stages.push({
      roleType: 'venue-coordinator',
      stageName: 'Venue Coordinator',
      approver: venueCoordinator,
      priority: priority++,
    });

    // PHASE 3: Final Administrator (Always last)
    stages.push({
      roleType: 'final-admin',
      stageName: 'Final Administrator',
      approver: this.routingTable.finalAdministrator,
      priority: priority++,
    });

    return stages;
  }

  /**
   * Guest-specific 5-stage workflow:
   * 1. Student Activities Coordinator
   * 2. Venue Coordinator
   * 3. Final Administrator (initial event check)
   * 4. Accountant (payment recording & approval)
   * 5. Final Administrator (final confirmation after payment)
   */
  private generateGuestApprovalChain(requestData: RequestData): ApprovalStageDefinition[] {
    const venueCoordinator = this.getVenueCoordinator(requestData.facility);
    return [
      {
        roleType: 'initial-faculty',
        stageName: 'Student Activities Coordinator',
        approver: this.routingTable.activityTypeApprovers['student'],
        priority: 0,
      },
      {
        roleType: 'venue-coordinator',
        stageName: 'Venue Coordinator',
        approver: venueCoordinator,
        priority: 1,
      },
      {
        roleType: 'final-admin',
        stageName: 'Final Administrator (Initial Approval)',
        approver: this.routingTable.finalAdministrator,
        priority: 2,
      },
      {
        roleType: 'accountant',
        stageName: 'Accountant (Payment Verification)',
        approver: this.routingTable.accountant,
        priority: 3,
      },
      {
        roleType: 'final-admin-final',
        stageName: 'Final Administrator (Final Confirmation)',
        approver: this.routingTable.finalAdministrator,
        priority: 4,
      },
    ];
  }

  /**
   * Get all initial faculty approvers based on request conditions
   */
  private getInitialApprovers(requestData: RequestData): ApproverInfo[] {
    const approvers: ApproverInfo[] = [];
    const approverIds = new Set<string>(); // Prevent duplicates

    // Rule 1: Department Head (Required)
    const deptHead = this.routingTable.departmentHeads[requestData.requestingDepartment];
    if (deptHead && !approverIds.has(deptHead.id)) {
      approvers.push(deptHead);
      approverIds.add(deptHead.id);
    }

    // Rule 2: Activity Type Coordinator
    const activityApprover = this.routingTable.activityTypeApprovers[requestData.activityType];
    if (activityApprover && !approverIds.has(activityApprover.id)) {
      approvers.push(activityApprover);
      approverIds.add(activityApprover.id);
    }

    // Rule 3: Large Event (>300 attendees) - Add VP for Administration
    if (
      requestData.expectedAttendees &&
      requestData.expectedAttendees > this.routingTable.specialConditions.largeEvent.threshold
    ) {
      const largeEventApprover = this.routingTable.specialConditions.largeEvent.approver;
      if (!approverIds.has(largeEventApprover.id)) {
        approvers.push(largeEventApprover);
        approverIds.add(largeEventApprover.id);
      }
    }

    // Rule 4: Class Suspension - Add VP for Academic Affairs
    if (requestData.suspendClasses) {
      const classSuspensionApprover = this.routingTable.specialConditions.classSuspension.approver;
      if (!approverIds.has(classSuspensionApprover.id)) {
        approvers.push(classSuspensionApprover);
        approverIds.add(classSuspensionApprover.id);
      }
    }

    return approvers;
  }

  /**
   * Get venue coordinator based on facility
   */
  private getVenueCoordinator(facility: string): ApproverInfo {
    return (
      this.routingTable.venueCoordinators[facility] || {
        id: 'coord-general',
        name: 'Facilities Coordinator',
        role: 'Venue Coordinator',
        email: 'coord.facilities@unc.edu.ph',
      }
    );
  }

  /**
   * Get total number of stages for a request
   */
  getTotalStages(requestData: RequestData): number {
    return this.generateApprovalChain(requestData).length;
  }

  /**
   * Get number of initial approvers for a request
   */
  getInitialApproversCount(requestData: RequestData): number {
    return this.getInitialApprovers(requestData).length;
  }
}

// Export singleton instance
export const workflowEngine = new WorkflowEngine();

// Helper function for backward compatibility
export function generateApprovalWorkflow(requestData: RequestData) {
  return workflowEngine.generateApprovalChain(requestData);
}
