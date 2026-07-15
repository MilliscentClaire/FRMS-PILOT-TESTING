import { fetchWithAuth } from '../lib/apiClient';
import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog';
import { Textarea } from './ui/textarea';
import { Label } from './ui/label';
import { Input } from './ui/input';
import { Calendar, Clock, MapPin, User, CheckCircle, XCircle, AlertCircle, Building2, Users, Wrench, Layers } from 'lucide-react';
import { toast } from 'sonner';
import { ProgressTracker } from './ProgressTracker';
import type { User as UserType, FacilityRequest } from '../App';

interface AdminApprovalsProps {
  currentUser: UserType;
}

export function AdminApprovals({ currentUser }: AdminApprovalsProps) {
  const [requests, setRequests] = useState<any[]>([]);
  const [selectedRequest, setSelectedRequest] = useState<any | null>(null);
  const [showApproveDialog, setShowApproveDialog] = useState(false);
  const [showRejectDialog, setShowRejectDialog] = useState(false);
  const [approvalComments, setApprovalComments] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [alternativeFacility, setAlternativeFacility] = useState('');
  // GBMO Adviser Proceed decision
  const [showAdviserProceedDialog, setShowAdviserProceedDialog] = useState<any | null>(null);
  const [adviserProceedReason, setAdviserProceedReason] = useState('');
  const [adviserProceedSaving, setAdviserProceedSaving] = useState(false);
  // Accountant payment fields
  const [paymentOrNumber, setPaymentOrNumber] = useState('');
  const [paymentAmountPaid, setPaymentAmountPaid] = useState('');
  const [paymentDate, setPaymentDate] = useState('');
  // Invoice items for Final Admin Initial Check
  const [invoiceItems, setInvoiceItems] = useState<{desc: string, amount: number}[]>([{ desc: 'Facility Rental Fee', amount: 0 }]);

  const fetchBookings = async () => {
    try {
      const res = await fetchWithAuth('/api/bookings');
      if (res.ok) {
        const data = await res.json();
        setRequests(Array.isArray(data) ? data : []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchBookings();
  }, []);

  const isVPAdmin = currentUser.subtype === 'vp_administration';
  const isGBMO = currentUser.subtype === 'gbmo' || !currentUser.subtype; // fallback for unset admin
  const isAccountantStaff = currentUser.role === 'staff' && currentUser.subtype === 'accountant';

  const filteredRequests = requests.filter(r => {
    if (isAccountantStaff) {
      // Accountant only sees requests with an 'accountant' workflow stage (guests/external)
      return r.workflowStages?.some((s: any) => s.roleType === 'accountant');
    }
    return true;
  });

  const pendingRequests = filteredRequests.filter(r => r.status === 'pending');
  const approvedRequests = filteredRequests.filter(r => r.status === 'approved');
  const rejectedRequests = filteredRequests.filter(r => r.status === 'rejected');

  // Get the approval stage relevant to the current admin subtype
  const getMyStage = (request: any) => {
    const stages = request.workflowStages || [];
    if (isVPAdmin) {
      return stages.find((s: any) => s.roleType === 'vp-admin');
    }
    if (isAccountantStaff) {
      return stages.find((s: any) => s.roleType === 'accountant');
    }
    // GBMO approves final-admin and final-admin-final stages
    return stages.find((s: any) => (s.roleType === 'final-admin' || s.roleType === 'final-admin-final') && s.status === 'pending')
      || stages.find((s: any) => s.roleType === 'final-admin');
  };

  // Check if current admin subtype is the approver for the currently active pending stage
  const isCurrentApprover = (request: any): boolean => {
    if (request.status !== 'pending') return false;
    const currentStageData = request.workflowStages?.find((s: any) => s.status === 'pending');
    if (!currentStageData) return false;

    if (isVPAdmin) {
      return currentStageData.roleType === 'vp-admin';
    }
    if (isAccountantStaff) {
      return currentStageData.roleType === 'accountant';
    }
    if (isGBMO) {
      return currentStageData.roleType === 'final-admin' || currentStageData.roleType === 'final-admin-final';
    }
    return false;
  };


  const handleApprove = (request: any) => {
    setSelectedRequest(request);
    setApprovalComments('');
    setInvoiceItems([{ desc: 'Facility Rental Fee', amount: request.facility?.rentalFee || 0 }]);
    setShowApproveDialog(true);
  };

  const handleReject = (request: any) => {
    setSelectedRequest(request);
    setRejectionReason('');
    setShowRejectDialog(true);
  };

  const confirmApprove = async () => {
    if (!selectedRequest) return;
    const stage = getMyStage(selectedRequest);
    if (!stage) return;

    const pendingStage = selectedRequest.workflowStages?.find((s: any) => s.status === 'pending');
    const hasAccountantStage = selectedRequest.workflowStages?.some((s: any) => s.roleType === 'accountant');
    const isInitialAdminCheck = isGBMO && hasAccountantStage && pendingStage?.roleType === 'final-admin';
    const invoiceTotal = invoiceItems.reduce((sum, item) => sum + item.amount, 0);

    // Accountant must provide payment details before approving
    if (isAccountantStaff) {
      if (!paymentOrNumber.trim() || !paymentAmountPaid || !paymentDate) {
        toast.error('Please fill in OR Number, amount paid, and date of payment before approving.');
        return;
      }
    }

    try {
      // If Initial Admin Check (Stage 3), generate the invoice/payment record
      if (isInitialAdminCheck) {
        await fetchWithAuth('/api/payments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            reservationId: selectedRequest.id,
            amountDue: invoiceTotal,
            notes: JSON.stringify(invoiceItems),
          }),
        });
      }

      // If accountant (Stage 4), update the existing payment record
      if (isAccountantStaff) {
        const existingPayment = selectedRequest.payments?.[0];
        if (existingPayment) {
          await fetchWithAuth('/api/payments', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              id: existingPayment.id,
              orNumber: paymentOrNumber,
              amountPaid: parseFloat(paymentAmountPaid),
              paymentDate,
              paymentStatus: 'verified',
              verifiedBy: currentUser.name,
              notes: existingPayment.notes ? `${existingPayment.notes} \n[CFO Note]: ${approvalComments}` : `[CFO Note]: ${approvalComments}`
            }),
          });
        }
      }

      const response = await fetchWithAuth('/api/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stageId: stage.id,
          action: 'approve',
          comments: isAccountantStaff
            ? `Payment verified. OR#: ${paymentOrNumber}, Amount: ₱${paymentAmountPaid}, Date: ${paymentDate}. ${approvalComments}`.trim()
            : (isInitialAdminCheck ? `Invoice Generated: ₱${invoiceTotal.toFixed(2)}. ${approvalComments}`.trim() : approvalComments),
          userEmail: currentUser.email
        })
      });

      if (response.ok) {
        toast.success(isAccountantStaff ? 'Payment recorded and approved! ✅ Receipt sent to guest.' : 'Request approved!');
        setPaymentOrNumber(''); setPaymentAmountPaid(''); setPaymentDate('');
        fetchBookings();
      } else {
        toast.error('Failed to approve request');
      }
    } catch (e) {
      toast.error('Network error');
    }

    setShowApproveDialog(false);
    setSelectedRequest(null);
  };

  const confirmReject = async () => {
    if (!selectedRequest || !rejectionReason.trim()) {
      toast.error('Please provide a reason for rejection');
      return;
    }
    try {
      const myStage = getMyStage(selectedRequest);
      if (!myStage) return;

      const finalReason = alternativeFacility.trim() 
        ? `${rejectionReason.trim()}\n\nSuggested Alternative Facility: ${alternativeFacility.trim()}`
        : rejectionReason.trim();

      const res = await fetchWithAuth('/api/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reservationId: selectedRequest.id,
          stageId: myStage.id,
          action: 'reject',
          comments: finalReason,
          userEmail: currentUser.email
        }),
      });

      if (res.ok) {
        toast.success('Request rejected successfully');
        setShowRejectDialog(false);
        setRejectionReason('');
        setAlternativeFacility('');
        fetchBookings();
      } else {
        toast.error('Failed to reject request');
      }
    } catch (e) {
      toast.error('Network error');
    }

    setShowRejectDialog(false);
    setSelectedRequest(null);
    setRejectionReason('');
  };

  const getOverallStatusBadge = (status: string) => {
    switch (status) {
      case 'approved':
        return <Badge className="bg-green-600">Fully Approved</Badge>;
      case 'rejected':
        return <Badge variant="destructive">Rejected</Badge>;
      case 'pending':
        return <Badge className="bg-yellow-600">In Progress</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const getStageTypeLabel = (roleType: string) => {
    switch (roleType) {
      case 'initial-faculty':
        return '👨‍🏫 Faculty Approval';
      case 'venue-coordinator':
        return '🏢 Venue Approval';
      case 'vp-admin':
        return '🏛️ VP Administration Approval';
      case 'final-admin':
        return '✅ Final Approval (Initial)';
      case 'accountant':
        return '💰 Chief Financial Officer (Payment Verification)';
      case 'final-admin-final':
        return '✅ Final Approval (After Payment)';
      default:
        return roleType;
    }
  };

  const RequestCard = ({ request }: { request: any }) => {
    const canApprove = isCurrentApprover(request);
    
    const currentStageData = request.workflowStages.find((s: any) => s.status === 'pending');
    const currentStageIndex = currentStageData ? currentStageData.stageOrder : request.workflowStages.length;
    const initialApproversCount = request.workflowStages.filter((s:any) => s.roleType === 'initial-faculty').length;

    return (
      <Card className="mb-4">
        <CardHeader>
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <CardTitle className="flex items-center gap-2 flex-wrap">
                <span>{request.user?.name || 'Unknown'}</span>
                {getOverallStatusBadge(request.status)}
                <Badge variant="outline" className="gap-1">
                  <Layers className="w-3 h-3" />
                  {request.workflowStages.length} stages
                </Badge>
              </CardTitle>
              <div className="mt-1 text-sm text-gray-600">
                <div className="flex items-center gap-4 flex-wrap">
                  <span className="flex items-center gap-1">
                    <Building2 className="w-3 h-3" />
                    {request.user?.department || 'N/A'}
                  </span>
                  <span className="flex items-center gap-1">
                    <User className="w-3 h-3" />
                    {request.user?.role || request.activityType}
                  </span>
                  <span className="text-xs text-gray-500">
                    ({initialApproversCount} initial approvers)
                  </span>
                </div>
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Progress Tracker */}
          <div className="bg-gray-50 p-4 rounded-lg">
            <h4 className="text-sm font-medium mb-3 text-gray-700">Approval Progress</h4>
            <ProgressTracker stages={request.workflowStages} variant="compact" />
          </div>

          {/* Request Details */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-gray-500" />
              <div>
                <span className="text-gray-600">Facility:</span>
                <span className="ml-2 font-medium">{request.facility?.name}</span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-gray-500" />
              <div>
                <span className="text-gray-600">Date:</span>
                <span className="ml-2 font-medium">
                  {new Date(request.timeStart).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-gray-500" />
              <div>
                <span className="text-gray-600">Time:</span>
                <span className="ml-2 font-medium">
                   {new Date(request.timeStart).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} - {new Date(request.timeEnd).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-gray-500" />
              <div>
                <span className="text-gray-600">Attendees:</span>
                <span className="ml-2 font-medium">{request.expectedAttendees}</span>
              </div>
            </div>
          </div>

          <div className="mb-4">
            <span className="text-sm text-gray-600">Purpose:</span>
            <p className="text-sm mt-1">{request.purpose}</p>
          </div>

          {/* Adviser Status Section */}
          {request.adviserName && (
            <div className={`mb-4 rounded-lg border p-3 text-sm ${
              request.adviserStatus === 'confirmed' ? 'bg-green-50 border-green-200' :
              request.adviserStatus === 'declined' ? 'bg-red-50 border-red-200' :
              request.adviserStatus === 'endorsed' ? 'bg-blue-50 border-blue-200' :
              request.adviserStatus === 'deadline_missed' ? 'bg-red-100 border-red-400 ring-1 ring-red-300' :
              request.adviserStatus === 'gbmo_approved_no_adviser' ? 'bg-orange-50 border-orange-200' :
              'bg-amber-50 border-amber-200'
            }`}>
              <div className="flex items-start justify-between flex-wrap gap-2">
                <div className="flex-1 min-w-0">
                  <p className={`font-medium ${
                    request.adviserStatus === 'confirmed' ? 'text-green-800' :
                    request.adviserStatus === 'declined' ? 'text-red-800' :
                    request.adviserStatus === 'endorsed' ? 'text-blue-800' :
                    request.adviserStatus === 'deadline_missed' ? 'text-red-900 font-bold' :
                    request.adviserStatus === 'gbmo_approved_no_adviser' ? 'text-orange-800' :
                    'text-amber-800'
                  }`}>
                    👤 Adviser: {request.adviserName}
                    <span className="ml-2 text-xs font-normal">
                      {request.adviserStatus === 'confirmed' ? '✅ Confirmed Attendance' :
                       request.adviserStatus === 'declined' ? '❌ Declined' :
                       request.adviserStatus === 'endorsed' ? '🔄 Declined — Endorsed Replacement' :
                       request.adviserStatus === 'overridden' ? '👤 Reassigned by GBMO' :
                       request.adviserStatus === 'deadline_missed' ? '🚨 DEADLINE MISSED — GBMO Action Required' :
                       request.adviserStatus === 'gbmo_approved_no_adviser' ? '✔️ GBMO Cleared to Proceed Without Adviser' :
                       '⏳ Pending Confirmation'}
                    </span>
                  </p>
                  {request.adviserStatus === 'deadline_missed' && (
                    <p className="text-xs mt-1 text-red-700">No adviser confirmed before the event date.</p>
                  )}
                  {request.adviserStatus === 'gbmo_approved_no_adviser' && request.adviserDeclineReason && (
                    <p className="text-xs mt-1 text-orange-700">GBMO override reason: "{request.adviserDeclineReason}"</p>
                  )}
                  {request.adviserStatus !== 'deadline_missed' && request.adviserStatus !== 'gbmo_approved_no_adviser' && request.adviserDeclineReason && (
                    <p className="text-xs mt-1 text-gray-600">Reason: "{request.adviserDeclineReason}"</p>
                  )}
                  {request.endorsedAdviserName && (
                    <p className="text-xs mt-0.5 text-blue-700">Endorsed: <strong>{request.endorsedAdviserName}</strong></p>
                  )}

                  {/* GBMO decision panel — only for deadline_missed */}
                  {isGBMO && request.adviserStatus === 'deadline_missed' && (
                    <div className="mt-3 p-3 bg-white border border-red-200 rounded-md space-y-2">
                      <p className="text-xs text-gray-700 font-medium">📜 Why an adviser is required:</p>
                      <p className="text-xs text-gray-600 leading-relaxed">
                        Per UNC General Guidelines, a faculty adviser must be present throughout the entire duration of student-sponsored activities. The adviser is responsible for recommending the activity's approval, ensuring compliance with university policies, and serving as the responsible faculty representative during the event. Without a confirmed adviser, the activity may not have institutional accountability.
                      </p>
                      <div className="flex gap-2 pt-1 flex-wrap">
                        <button
                          className="text-xs bg-orange-600 hover:bg-orange-700 text-white px-3 py-1.5 rounded-md font-medium"
                          onClick={() => { setShowAdviserProceedDialog(request); setAdviserProceedReason(''); }}
                        >
                          Allow to Proceed Without Adviser
                        </button>
                        <button
                          className="text-xs text-purple-600 hover:text-purple-800 underline"
                          onClick={() => {
                            const name = window.prompt('Enter new adviser name:');
                            const email = window.prompt('Enter new adviser email (must be a registered faculty):');
                            if (name && email) {
                              fetchWithAuth('/api/bookings?type=adviser', {
                                method: 'PATCH',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ reservationId: request.id, action: 'gbmo_override', overrideAdviserName: name, overrideAdviserEmail: email })
                              }).then(r => r.json()).then(d => {
                                if (d.success) { toast.success(`Adviser reassigned to ${name}`); fetchBookings(); }
                                else toast.error(d.error || 'Failed to reassign');
                              }).catch(() => toast.error('Network error'));
                            }
                          }}
                        >
                          Reassign Adviser Instead
                        </button>
                      </div>
                    </div>
                  )}
                </div>
                {/* Non-deadline Reassign button */}
                {isGBMO && ['pending', 'declined', 'endorsed'].includes(request.adviserStatus) && (
                  <button
                    className="text-xs text-purple-600 hover:text-purple-800 underline shrink-0"
                    onClick={() => {
                      const name = window.prompt('Enter new adviser name:');
                      const email = window.prompt('Enter new adviser email (must be a registered faculty):');
                      if (name && email) {
                        fetchWithAuth('/api/bookings?type=adviser', {
                          method: 'PATCH',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ reservationId: request.id, action: 'gbmo_override', overrideAdviserName: name, overrideAdviserEmail: email })
                        }).then(r => r.json()).then(d => {
                          if (d.success) { toast.success(`Adviser reassigned to ${name}`); fetchBookings(); }
                          else toast.error(d.error || 'Failed to reassign');
                        }).catch(() => toast.error('Network error'));
                      }
                    }}
                  >
                    Reassign Adviser
                  </button>
                )}
              </div>
            </div>
          )}

          {request.equipmentNeeded && request.equipmentNeeded.length > 0 && (
            <div>
              <span className="text-sm text-gray-600 flex items-center gap-1">
                <Wrench className="w-3 h-3" />
                Equipment Needed:
              </span>
              <div className="flex flex-wrap gap-1 mt-1">
                {request.equipmentNeeded.map((item: string, idx: number) => (
                  <Badge key={idx} variant="outline" className="text-xs">
                    {item}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {/* Current Stage Info */}
          {request.status === 'pending' && currentStageData && (
            <div className="bg-blue-50 border border-blue-200 p-3 rounded-lg overflow-hidden">
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div className="text-sm space-y-1 min-w-0 flex-1">
                  <p className="font-medium text-blue-900 break-words">
                    Stage {currentStageIndex} of {request.workflowStages.length}: {currentStageData.stageName}
                  </p>
                  <p className="text-blue-700 text-xs">
                    {getStageTypeLabel(currentStageData.roleType)}
                  </p>
                </div>
                {canApprove && (
                  <Badge className="bg-green-100 text-green-800 border-green-300 shrink-0">
                    Your Turn
                  </Badge>
                )}
              </div>
            </div>
          )}

          {/* Action Buttons - Only show to current approver */}
          {canApprove && request.status === 'pending' && (
            <div className="flex gap-2 pt-2">
              <Button
                onClick={() => handleApprove(request)}
                className="flex-1 bg-green-600 hover:bg-green-700"
              >
                <CheckCircle className="w-4 h-4 mr-2" />
                Approve
              </Button>
              <Button
                onClick={() => handleReject(request)}
                variant="destructive"
                className="flex-1"
              >
                <XCircle className="w-4 h-4 mr-2" />
                Reject
              </Button>
            </div>
          )}

          {/* Submission Info */}
          <div className="text-xs text-gray-500 pt-2 border-t">
            Submitted: {new Date(request.createdAt).toLocaleString()}
            {request.updatedAt !== request.createdAt && (
              <> • Last Update: {new Date(request.updatedAt).toLocaleString()}</>
            )}
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-[#C41E3A]">Approval Management</h2>
        <p className="text-gray-600 mt-1">
          {isVPAdmin
            ? '🏛️ VP for Administration — you approve Stage 2 (VP Admin) requests'
            : isAccountantStaff
            ? '💰 Accountant — you verify payments and approve the payment verification stage'
            : '✅ GBMO — you approve the final stage of all facility requests'}
        </p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">My Pending Queue</p>
                <p className="text-2xl font-bold text-yellow-600">{pendingRequests.filter(r => isCurrentApprover(r)).length}</p>
              </div>
              <AlertCircle className="w-8 h-8 text-yellow-600" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Approved</p>
                <p className="text-2xl font-bold text-green-600">{approvedRequests.length}</p>
              </div>
              <CheckCircle className="w-8 h-8 text-green-600" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Rejected</p>
                <p className="text-2xl font-bold text-red-600">{rejectedRequests.length}</p>
              </div>
              <XCircle className="w-8 h-8 text-red-600" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Requests Tabs */}
      <Tabs defaultValue="pending" className="space-y-4">
        <TabsList>
          <TabsTrigger value="pending" className="gap-2">
            Pending
            {pendingRequests.length > 0 && (
              <Badge variant="secondary" className="ml-1">
                {pendingRequests.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="approved">Approved</TabsTrigger>
          <TabsTrigger value="rejected">Rejected</TabsTrigger>
          <TabsTrigger value="all">All Requests</TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="space-y-4">
          {pendingRequests.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-gray-500">
                No pending requests
              </CardContent>
            </Card>
          ) : (
            pendingRequests.map(request => (
              <RequestCard key={request.id} request={request} />
            ))
          )}
        </TabsContent>

        <TabsContent value="approved" className="space-y-4">
          {approvedRequests.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-gray-500">
                No approved requests
              </CardContent>
            </Card>
          ) : (
            approvedRequests.map(request => (
              <RequestCard key={request.id} request={request} />
            ))
          )}
        </TabsContent>

        <TabsContent value="rejected" className="space-y-4">
          {rejectedRequests.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-gray-500">
                No rejected requests
              </CardContent>
            </Card>
          ) : (
            rejectedRequests.map(request => (
              <RequestCard key={request.id} request={request} />
            ))
          )}
        </TabsContent>

        <TabsContent value="all" className="space-y-4">
          {filteredRequests.map(request => (
            <RequestCard key={request.id} request={request} />
          ))}
        </TabsContent>
      </Tabs>

      {/* Approve Dialog */}
      <Dialog open={showApproveDialog} onOpenChange={setShowApproveDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Approve Request</DialogTitle>
            <DialogDescription>
              {selectedRequest && (
                <>
                  You are approving the request for <strong>{selectedRequest.facility?.name || selectedRequest.purpose}</strong> on{' '}
                  <strong>{new Date(selectedRequest.timeStart).toLocaleDateString()}</strong>.
                  {(() => {
                    const pendingStage = selectedRequest.workflowStages?.find((s: any) => s.status === 'pending');
                    return pendingStage ? ` Stage ${pendingStage.stageOrder}: ${pendingStage.stageName}` : '';
                  })()}
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4 max-h-[70vh] overflow-y-auto px-1">
            {/* Admin Stage 3 Invoice Builder */}
            {selectedRequest && isGBMO && 
              (selectedRequest.user?.role === 'guest' || selectedRequest.activityType === 'guest') &&
              selectedRequest.workflowStages?.find((s: any) => s.status === 'pending')?.roleType === 'final-admin' && (
              <div className="space-y-3 p-3 bg-indigo-50 border border-indigo-200 rounded-lg">
                <p className="text-sm font-semibold text-indigo-800">📝 Generate Guest Invoice</p>
                <p className="text-xs text-indigo-600 mb-2">Create the official fee breakdown for the guest to pay manually.</p>
                {invoiceItems.map((item, idx) => (
                  <div key={idx} className="flex flex-col sm:flex-row gap-2">
                    <Input value={item.desc} onChange={e => { const newItems = [...invoiceItems]; newItems[idx].desc = e.target.value; setInvoiceItems(newItems); }} placeholder="Fee Description" className="flex-1" />
                    <div className="flex gap-2">
                      <Input type="number" min="0" step="0.01" value={item.amount === 0 ? '' : item.amount} onChange={e => { const newItems = [...invoiceItems]; newItems[idx].amount = parseFloat(e.target.value) || 0; setInvoiceItems(newItems); }} placeholder="Amount" className="w-full sm:w-32" />
                      <Button variant="destructive" size="icon" onClick={() => setInvoiceItems(invoiceItems.filter((_, i) => i !== idx))}><XCircle className="w-4 h-4"/></Button>
                    </div>
                  </div>
                ))}
                <Button variant="outline" size="sm" onClick={() => setInvoiceItems([...invoiceItems, {desc: '', amount: 0}])}>+ Add Item</Button>
                <div className="font-bold text-right mt-2 text-indigo-900 border-t border-indigo-200 pt-2">
                  Total Amount Due: ₱{invoiceItems.reduce((sum, item) => sum + item.amount, 0).toFixed(2)}
                </div>
              </div>
            )}

            {/* Accountant Payment Fields — guest bookings only */}
            {isAccountantStaff && (selectedRequest?.user?.role === 'guest' || selectedRequest?.activityType === 'guest') && (
              <div className="space-y-3 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                <p className="text-sm font-semibold text-blue-800">💰 Record Manual Payment Evidence</p>
                
                {selectedRequest?.payments && selectedRequest.payments.length > 0 && (
                  <div className="bg-white p-3 rounded border border-blue-100 text-sm mb-3 shadow-sm">
                    <p className="font-semibold text-blue-900 mb-1">Invoice Details (From Admin):</p>
                    <p className="text-blue-700 font-medium">Total Expected: ₱{selectedRequest.payments[0].amountDue.toFixed(2)}</p>
                    {selectedRequest.payments[0].notes && (
                      <div className="mt-2 text-xs text-gray-600">
                        {(() => {
                          try {
                            const items = JSON.parse(selectedRequest.payments[0].notes);
                            return items.map((item: any, idx: number) => (
                              <div key={idx} className="flex justify-between border-b border-gray-100 py-1 last:border-0">
                                <span className="mr-2">{item.desc}</span>
                                <span>₱{item.amount.toFixed(2)}</span>
                              </div>
                            ));
                          } catch {
                            return selectedRequest.payments[0].notes;
                          }
                        })()}
                      </div>
                    )}
                  </div>
                )}

                <p className="text-xs text-blue-600">
                  Entered: {new Date().toLocaleString()} — this will be attached as the payment timestamp.
                </p>
                <div className="space-y-2">
                  <Label>Official Receipt (OR) Number <span className="text-red-600">*</span></Label>
                  <Input
                    placeholder="e.g. OR-2026-00123"
                    value={paymentOrNumber}
                    onChange={e => setPaymentOrNumber(e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Amount Paid (₱) <span className="text-red-600">*</span></Label>
                    <Input
                      type="number" min="0" step="0.01" placeholder="0.00"
                      value={paymentAmountPaid}
                      onChange={e => setPaymentAmountPaid(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Date & Time of Payment <span className="text-red-600">*</span></Label>
                    <Input
                      type="datetime-local"
                      value={paymentDate}
                      onChange={e => setPaymentDate(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="comments">{isAccountantStaff ? 'Additional Notes (Optional)' : 'Comments (Optional)'}</Label>
              <Textarea
                id="comments"
                placeholder="Add any comments or notes..."
                value={approvalComments}
                onChange={(e) => setApprovalComments(e.target.value)}
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowApproveDialog(false)}>
              Cancel
            </Button>
            <Button onClick={confirmApprove} className="bg-green-600 hover:bg-green-700">
              <CheckCircle className="w-4 h-4 mr-2" />
              Approve
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject Dialog */}
      <Dialog open={showRejectDialog} onOpenChange={setShowRejectDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Request</DialogTitle>
            <DialogDescription>
              {selectedRequest && (
                <>
                  You are rejecting the request for <strong>{selectedRequest.facility?.name || selectedRequest.purpose}</strong> on{' '}
                  <strong>{new Date(selectedRequest.timeStart).toLocaleDateString()}</strong>.
                  This action will stop the approval workflow.
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="rejection-reason">
                Reason for Rejection <span className="text-red-600">*</span>
              </Label>
              <Textarea
                id="rejection-reason"
                placeholder="Please provide a clear reason for rejection..."
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                rows={4}
                className="resize-none"
              />
              <p className="text-xs text-gray-500">
                This reason will be visible to the requester and will help them understand why their request was rejected.
              </p>
            </div>
            <div className="space-y-2 mt-4">
              <Label htmlFor="alternative-facility">
                Alternative Facility Suggestion (Optional)
              </Label>
              <Input
                id="alternative-facility"
                placeholder="Suggest a different venue (e.g. 'Classroom 102')"
                value={alternativeFacility}
                onChange={(e) => setAlternativeFacility(e.target.value)}
              />
              <p className="text-xs text-gray-500">
                If the selected facility is booked, suggest an alternative to help them re-book faster.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowRejectDialog(false)}>
              Cancel
            </Button>
            <Button 
              onClick={confirmReject} 
              variant="destructive"
              disabled={!rejectionReason.trim()}
            >
              <XCircle className="w-4 h-4 mr-2" />
              Reject Request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── GBMO: Allow to Proceed Without Adviser Dialog ── */}
      <Dialog open={!!showAdviserProceedDialog} onOpenChange={() => { setShowAdviserProceedDialog(null); setAdviserProceedReason(''); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-orange-700 flex items-center gap-2">
              ⚠️ Allow Event to Proceed Without Adviser
            </DialogTitle>
            <DialogDescription>
              You are about to clear <strong>"{showAdviserProceedDialog?.facility?.name}"</strong> to proceed even though no adviser has confirmed. This decision will be logged.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-800 leading-relaxed">
              <strong>Note:</strong> Per UNC General Guidelines, a faculty adviser is required for student-sponsored activities to ensure institutional accountability and policy compliance. By allowing this event to proceed without one, you as GBMO are taking administrative responsibility for this exception.
            </div>
            <div>
              <Label className="text-sm font-medium">
                Reason for allowing to proceed <span className="text-red-500">*</span>
              </Label>
              <Textarea
                placeholder="e.g. Adviser is aware but unable to respond in the system. They confirmed verbally with the office. / Event is low-risk and administrative approval is sufficient..."
                value={adviserProceedReason}
                onChange={e => setAdviserProceedReason(e.target.value)}
                className="mt-1.5 resize-none h-28"
              />
              <p className="text-xs text-gray-400 mt-1">This reason will be visible to the requester and recorded in the system.</p>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => { setShowAdviserProceedDialog(null); setAdviserProceedReason(''); }}
            >
              Cancel
            </Button>
            <Button
              className="bg-orange-600 hover:bg-orange-700"
              disabled={!adviserProceedReason.trim() || adviserProceedSaving}
              onClick={async () => {
                if (!showAdviserProceedDialog || !adviserProceedReason.trim()) return;
                setAdviserProceedSaving(true);
                try {
                  const res = await fetchWithAuth('/api/bookings?type=adviser', {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      reservationId: showAdviserProceedDialog.id,
                      action: 'gbmo_proceed_without_adviser',
                      proceedReason: adviserProceedReason.trim()
                    })
                  });
                  const d = await res.json();
                  if (d.success) {
                    toast.success('Event cleared to proceed without adviser. Requester has been notified.');
                    setShowAdviserProceedDialog(null);
                    setAdviserProceedReason('');
                    fetchBookings();
                  } else {
                    toast.error(d.error || 'Failed to update');
                  }
                } catch {
                  toast.error('Network error');
                } finally {
                  setAdviserProceedSaving(false);
                }
              }}
            >
              {adviserProceedSaving ? 'Saving...' : 'Confirm — Allow to Proceed'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
