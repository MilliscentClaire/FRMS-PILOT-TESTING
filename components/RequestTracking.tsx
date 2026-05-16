import { fetchWithAuth } from '../lib/apiClient';
import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Badge } from './ui/badge';
import { Input } from './ui/input';
import { Textarea } from './ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from './ui/dialog';
import { Label } from './ui/label';
import { Checkbox } from './ui/checkbox';
import { Calendar, Clock, MapPin, Search, CheckCircle2, XCircle, Clock3, FileText, User as UserIcon, Building2, Users, Edit2, Trash2, AlertTriangle, Loader2 } from 'lucide-react';
import { ProgressTracker } from './ProgressTracker';
import { Button } from './ui/button';
import { toast } from 'sonner';
import type { User, FacilityRequest } from '../App';
import { personnelServices } from './request-form/constants';

interface RequestTrackingProps {
  currentUser: User;
}

export function RequestTracking({ currentUser }: RequestTrackingProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRequest, setSelectedRequest] = useState<any | null>(null);
  const [showDetailsDialog, setShowDetailsDialog] = useState(false);
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [requestToCancel, setRequestToCancel] = useState<any | null>(null);
  // Edit form state
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [requestToEdit, setRequestToEdit] = useState<any | null>(null);
  const [editPurpose, setEditPurpose] = useState('');
  const [editTimeStart, setEditTimeStart] = useState('');
  const [editTimeEnd, setEditTimeEnd] = useState('');
  const [editAttendees, setEditAttendees] = useState('');
  const [editPersonnel, setEditPersonnel] = useState<{ [key: string]: boolean }>({});
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);
  const [requests, setRequests] = useState<any[]>([]);

  const loadRequests = () => {
    fetchWithAuth('/api/bookings')
      .then(res => res.json())
      .then(data => {
        if (!Array.isArray(data)) { setRequests([]); return; }
        const formatted = data.map((b: any) => ({
          ...b,
          userEmail: b.user?.email || '',
          userName: b.user?.name || '',
          userRole: b.user?.role || '',
          facility: b.facility?.name || '',
          requestingDepartment: b.user?.department || '',
          date: b.timeStart,
          approvalStages: b.workflowStages || [],
          workflowStages: b.workflowStages || [],
          currentStage: b.workflowStages?.find((s:any) => s.status === 'pending')?.stageOrder || 1,
          createdAt: b.createdAt,
          submittedAt: b.createdAt,
          updatedAt: b.updatedAt
        }));
        setRequests(formatted);
      })
      .catch(err => console.error(err));
  };

  useEffect(() => { loadRequests(); }, []);

  // Filter user's own requests
  const userRequests = requests.filter(r => r.userEmail === currentUser.email);

  const filteredRequests = userRequests.filter(request => {
    const matchesSearch = 
      request.facility.toLowerCase().includes(searchQuery.toLowerCase()) ||
      request.purpose.toLowerCase().includes(searchQuery.toLowerCase()) ||
      request.requestingDepartment.toLowerCase().includes(searchQuery.toLowerCase());
    
    return matchesSearch;
  });

  const pendingRequests = userRequests.filter(r => r.status === 'pending');
  const approvedRequests = userRequests.filter(r => r.status === 'approved');
  const rejectedRequests = userRequests.filter(r => r.status === 'rejected');

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'approved':
        return <Badge className="bg-green-600"><CheckCircle2 className="w-3 h-3 mr-1" />Approved</Badge>;
      case 'rejected':
        return <Badge variant="destructive"><XCircle className="w-3 h-3 mr-1" />Rejected</Badge>;
      case 'pending':
        return <Badge className="bg-yellow-600"><Clock3 className="w-3 h-3 mr-1" />In Progress</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const handleViewDetails = (request: FacilityRequest) => {
    setSelectedRequest(request);
    setShowDetailsDialog(true);
  };

  const handleCancelRequest = (request: FacilityRequest) => {
    setRequestToCancel(request);
    setShowCancelDialog(true);
  };

  const handleEditRequest = (request: any) => {
    setRequestToEdit(request);
    // Pre-fill edit form fields
    setEditPurpose(request.purpose || '');
    const ts = request.timeStart ? new Date(request.timeStart) : null;
    const te = request.timeEnd ? new Date(request.timeEnd) : null;
    const pad = (n: number) => String(n).padStart(2, '0');
    setEditTimeStart(ts ? `${pad(ts.getHours())}:${pad(ts.getMinutes())}` : '');
    setEditTimeEnd(te ? `${pad(te.getHours())}:${pad(te.getMinutes())}` : '');
    setEditAttendees(String(request.expectedAttendees || ''));
    // Pre-fill personnel
    const existingPersonnel: { [key: string]: boolean } = {};
    (request.personnel || []).forEach((p: any) => { existingPersonnel[p.role] = true; });
    setEditPersonnel(existingPersonnel);
    setShowEditDialog(true);
  };

  const confirmCancelRequest = async () => {
    if (!requestToCancel) return;
    setIsCancelling(true);
    try {
      const res = await fetchWithAuth('/api/bookings', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: requestToCancel.id })
      });
      if (res.ok) {
        setRequests(prev => prev.filter(r => r.id !== requestToCancel.id));
        toast.success('Request cancelled successfully.');
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(`Cancel failed: ${err.error || res.statusText}`);
      }
    } catch (e) {
      toast.error('Network error. Could not cancel request.');
    } finally {
      setIsCancelling(false);
      setShowCancelDialog(false);
      setRequestToCancel(null);
    }
  };

  const confirmEditRequest = async () => {
    if (!requestToEdit) return;
    setIsSubmittingEdit(true);
    try {
      const baseDate = new Date(requestToEdit.timeStart);
      const buildDateTime = (timeStr: string) => {
        if (!timeStr) return undefined;
        const [h, m] = timeStr.split(':').map(Number);
        const d = new Date(baseDate);
        d.setHours(h, m, 0, 0);
        return d.toISOString();
      };

      const personnelNeeded = Object.entries(editPersonnel)
        .filter(([, checked]) => checked)
        .map(([value]) => value);

      const res = await fetchWithAuth('/api/bookings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: requestToEdit.id,
          purpose: editPurpose || undefined,
          timeStart: buildDateTime(editTimeStart),
          timeEnd: buildDateTime(editTimeEnd),
          expectedAttendees: editAttendees ? parseInt(editAttendees) : undefined,
          personnelNeeded,
        })
      });

      if (res.ok) {
        toast.success('Request updated! Approval workflow has been reset.');
        setShowEditDialog(false);
        setRequestToEdit(null);
        loadRequests(); // Refresh from server
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(`Update failed: ${err.error || res.statusText}`);
      }
    } catch (e) {
      toast.error('Network error. Could not update request.');
    } finally {
      setIsSubmittingEdit(false);
    }
  };

  const RequestCard = ({ request }: { request: FacilityRequest }) => (
    <Card className="mb-4 hover:shadow-md transition-shadow">
      <CardHeader>
        <div className="flex flex-col sm:flex-row items-start sm:justify-between gap-4 sm:gap-2">
          <div 
            className="flex-1 w-full" 
            onClick={() => handleViewDetails(request)} 
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleViewDetails(request);
              }
            }}
            role="button"
            tabIndex={0}
            style={{ cursor: 'pointer' }}
            aria-label={`View details for ${request.facility} request on ${new Date(request.date).toLocaleDateString()}`}
          >
            <CardTitle className="flex items-center gap-2">
              <span>{request.facility}</span>
              {getStatusBadge(request.status)}
            </CardTitle>
            <CardDescription className="mt-1">
              {request.requestingDepartment}
            </CardDescription>
          </div>
          {/* Action Buttons - Only for pending requests */}
          {request.status === 'pending' && (
            <div className="flex items-center gap-2 w-full sm:w-auto sm:ml-4 justify-end sm:justify-start">
              <Button
                variant="outline"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  handleEditRequest(request);
                }}
                className="flex items-center gap-1 text-[#C41E3A] border-[#C41E3A] hover:bg-[#C41E3A] hover:text-white"
                aria-label={`Edit request for ${request.facility} on ${new Date(request.date).toLocaleDateString()}`}
              >
                <Edit2 className="w-3.5 h-3.5" />
                Edit
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  handleCancelRequest(request);
                }}
                className="flex items-center gap-1 text-red-600 border-red-600 hover:bg-red-600 hover:text-white"
                aria-label={`Cancel request for ${request.facility} on ${new Date(request.date).toLocaleDateString()}`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                Cancel
              </Button>
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent 
        className="space-y-4" 
        onClick={() => handleViewDetails(request)} 
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleViewDetails(request);
          }
        }}
        role="button"
        tabIndex={0}
        style={{ cursor: 'pointer' }}
        aria-label="View full request details"
      >
        {/* Progress Tracker */}
        <div className="bg-gray-50 p-3 rounded-lg">
          <h4 className="text-xs font-medium mb-2 text-gray-700">Approval Status</h4>
          <ProgressTracker stages={request.workflowStages} variant="compact" />
        </div>

        {/* Request Summary */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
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
        </div>

        <div>
          <span className="text-sm text-gray-600">Purpose:</span>
          <p className="text-sm mt-1 line-clamp-2">{request.purpose}</p>
        </div>

        {/* Current Stage or Final Status */}
        {request.status === 'pending' && (
          <div className="bg-blue-50 border border-blue-200 p-2 rounded-lg text-sm">
            <p className="text-blue-900 font-medium">
              Stage {request.workflowStages?.find((s:any) => s.status === 'pending')?.stageOrder}: {request.workflowStages?.find((s:any) => s.status === 'pending')?.stageName}
            </p>
            <p className="text-blue-700 text-xs mt-0.5">
              Pending review by {request.workflowStages?.find((s:any) => s.status === 'pending')?.approverRole}
            </p>
          </div>
        )}

        {request.status === 'rejected' && (
          <div className="bg-red-50 border border-red-200 p-2 rounded-lg text-sm">
            <p className="text-red-900 font-medium">Request Rejected</p>
            {request.approvalStages.find(s => s.status === 'rejected')?.rejectionReason && (
              <p className="text-red-700 text-xs mt-1">
                {request.approvalStages.find(s => s.status === 'rejected')?.rejectionReason}
              </p>
            )}
          </div>
        )}

        <div className="text-xs text-gray-500 pt-2 border-t">
          Submitted: {new Date(request.createdAt).toLocaleString()}
          {request.updatedAt !== request.createdAt && (
            <> • Last Updated: {new Date(request.updatedAt).toLocaleString()}</>
          )}
        </div>
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-[#C41E3A]">My Requests</h2>
        <p className="text-gray-600 mt-1">Track the status of your facility reservation requests</p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">In Progress</p>
                <p className="text-2xl font-bold text-yellow-600">{pendingRequests.length}</p>
              </div>
              <Clock3 className="w-8 h-8 text-yellow-600" />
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
              <CheckCircle2 className="w-8 h-8 text-green-600" />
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

      {/* Search and Filter */}
      <Card>
        <CardContent className="pt-6">
          <div className="relative">
            <label htmlFor="search-requests" className="sr-only">Search requests</label>
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4 pointer-events-none" aria-hidden="true" />
            <Input
              id="search-requests"
              placeholder="Search by facility, purpose, or department..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
              aria-label="Search requests by facility, purpose, or department"
            />
          </div>
        </CardContent>
      </Card>

      {/* Requests List */}
      <Tabs defaultValue="all" className="space-y-4 w-full">
        <TabsList className="w-full justify-start overflow-x-auto flex-nowrap h-auto py-2">
          <TabsTrigger value="all" className="whitespace-nowrap">
            All Requests
            <Badge variant="secondary" className="ml-2">{userRequests.length}</Badge>
          </TabsTrigger>
          <TabsTrigger value="pending" className="whitespace-nowrap">
            In Progress
            {pendingRequests.length > 0 && (
              <Badge variant="secondary" className="ml-2">{pendingRequests.length}</Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="approved" className="whitespace-nowrap">Approved</TabsTrigger>
          <TabsTrigger value="rejected" className="whitespace-nowrap">Rejected</TabsTrigger>
        </TabsList>

        <TabsContent value="all" className="space-y-4">
          {filteredRequests.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-gray-500">
                <FileText className="w-12 h-12 mx-auto mb-4 text-gray-400" />
                <p>No requests found</p>
              </CardContent>
            </Card>
          ) : (
            filteredRequests.map(request => (
              <RequestCard key={request.id} request={request} />
            ))
          )}
        </TabsContent>

        <TabsContent value="pending" className="space-y-4">
          {pendingRequests.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-gray-500">
                <Clock3 className="w-12 h-12 mx-auto mb-4 text-gray-400" />
                <p>No pending requests</p>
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
              <CardContent className="py-12 text-center text-gray-500">
                <CheckCircle2 className="w-12 h-12 mx-auto mb-4 text-gray-400" />
                <p>No approved requests</p>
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
              <CardContent className="py-12 text-center text-gray-500">
                <XCircle className="w-12 h-12 mx-auto mb-4 text-gray-400" />
                <p>No rejected requests</p>
              </CardContent>
            </Card>
          ) : (
            rejectedRequests.map(request => (
              <RequestCard key={request.id} request={request} />
            ))
          )}
        </TabsContent>
      </Tabs>

      {/* Request Details Dialog */}
      <Dialog open={showDetailsDialog} onOpenChange={setShowDetailsDialog}>
        <DialogContent className="w-[95vw] max-w-3xl max-h-[90dvh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="p-6 pb-3 shrink-0 border-b border-gray-100">
            <DialogTitle>Request Details</DialogTitle>
            <DialogDescription>
              Full information about your facility reservation request
            </DialogDescription>
          </DialogHeader>
          
          <div className="flex-1 overflow-y-auto p-6 pt-4">
          {selectedRequest && (
            <div className="space-y-6 py-2">
              {/* Status Badge */}
              <div className="flex items-center justify-between">
                <h3 className="font-medium">Status</h3>
                {getStatusBadge(selectedRequest.status)}
              </div>

              {/* Approval Progress */}
              <div className="bg-gray-50 p-4 rounded-lg">
                <h4 className="font-medium mb-4">Approval Progress</h4>
                <ProgressTracker stages={selectedRequest.approvalStages} variant="detailed" />
              </div>

              {/* Request Information */}
              <div className="space-y-4">
                <h4 className="font-medium">Request Information</h4>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-gray-600">Facility:</span>
                    <p className="font-medium">{selectedRequest.facility}</p>
                  </div>
                  <div>
                    <span className="text-gray-600">Department:</span>
                    <p className="font-medium">{selectedRequest.requestingDepartment}</p>
                  </div>
                  <div>
                    <span className="text-gray-600">Date:</span>
                    <p className="font-medium">
                      {new Date(selectedRequest.date).toLocaleDateString('en-US', {
                        weekday: 'long',
                        month: 'long',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </p>
                  </div>
                  <div>
                    <span className="text-gray-600">Time:</span>
                    <p className="font-medium">
                      {selectedRequest.timeStart ? new Date(selectedRequest.timeStart).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''} - {selectedRequest.timeEnd ? new Date(selectedRequest.timeEnd).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                    </p>
                  </div>
                  <div>
                    <span className="text-gray-600">Expected Attendees:</span>
                    <p className="font-medium">{selectedRequest.expectedAttendees}</p>
                  </div>
                </div>

                <div className="mb-4">
                  <span className="text-gray-600 text-sm">Purpose:</span>
                  <p className="mt-1">{selectedRequest.purpose}</p>
                </div>

                {selectedRequest.equipmentNeeded && selectedRequest.equipmentNeeded.length > 0 && (
                  <div>
                    <span className="text-gray-600 text-sm">Equipment Needed:</span>
                    <div className="flex flex-wrap gap-2 mt-2">
                      {selectedRequest.equipmentNeeded.map((item, idx) => (
                        <Badge key={idx} variant="outline">{item}</Badge>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Timeline */}
              <div className="text-xs text-gray-500 pt-4 border-t space-y-1">
                {selectedRequest.submittedAt && (
                  <p>Submitted: {new Date(selectedRequest.submittedAt).toLocaleString()}</p>
                )}
                {selectedRequest.updatedAt && selectedRequest.updatedAt !== selectedRequest.submittedAt && (
                  <p>Resubmitted/Edited: {new Date(selectedRequest.updatedAt).toLocaleString()}</p>
                )}
                {selectedRequest.finalizedAt && (
                  <p>Finalized: {new Date(selectedRequest.finalizedAt).toLocaleString()}</p>
                )}
              </div>
            </div>
          )}
          </div>

          <DialogFooter className="p-6 pt-3 shrink-0 border-t border-gray-100 bg-white">
            {selectedRequest && selectedRequest.status === 'pending' && (
              <>
                <Button 
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowDetailsDialog(false);
                    handleCancelRequest(selectedRequest);
                  }} 
                  variant="destructive"
                  className="flex items-center gap-2"
                >
                  <Trash2 className="w-4 h-4" />
                  Cancel Request
                </Button>
                <Button 
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowDetailsDialog(false);
                    handleEditRequest(selectedRequest);
                  }}
                  className="bg-[#C41E3A] hover:bg-[#A01830] flex items-center gap-2"
                >
                  <Edit2 className="w-4 h-4" />
                  Edit Request
                </Button>
              </>
            )}
            <Button onClick={() => setShowDetailsDialog(false)} variant="outline">
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel Request Dialog */}
      <Dialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
        <DialogContent className="max-w-3xl flex flex-col max-h-[90vh]">
          <DialogHeader className="flex-shrink-0">
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <AlertTriangle className="w-5 h-5" />
              Cancel Request
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to cancel this request? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          
          {/* Scrollable body */}
          <div className="overflow-y-auto flex-1 min-h-0">
            {requestToCancel && (
              <div className="space-y-4 py-4">
                <div className="bg-gray-50 p-4 rounded-lg space-y-2">
                  <div>
                    <span className="text-sm text-gray-600">Facility:</span>
                    <p className="font-medium">{requestToCancel.facility}</p>
                  </div>
                  <div>
                    <span className="text-sm text-gray-600">Date:</span>
                    <p className="font-medium">
                      {new Date(requestToCancel.date).toLocaleDateString('en-US', {
                        month: 'long',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </p>
                  </div>
                  <div>
                    <span className="text-sm text-gray-600">Time:</span>
                    <p className="font-medium">
                      {requestToCancel.timeStart ? new Date(requestToCancel.timeStart).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''} - {requestToCancel.timeEnd ? new Date(requestToCancel.timeEnd).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                    </p>
                  </div>
                  <div>
                    <span className="text-sm text-gray-600">Purpose:</span>
                    <p className="font-medium">{requestToCancel.purpose}</p>
                  </div>
                </div>

                <div className="bg-red-50 border border-red-200 p-3 rounded-lg">
                  <p className="text-sm text-red-800">
                    <strong>Warning:</strong> Canceling this request will notify all approvers and remove it from the approval workflow. You will need to submit a new request if you change your mind.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Footer always visible */}
          <div className="flex-shrink-0 flex flex-row justify-end gap-2 pt-4 border-t">
            <Button onClick={() => setShowCancelDialog(false)} variant="outline" disabled={isCancelling}>
              Keep Request
            </Button>
            <Button
              onClick={confirmCancelRequest}
              variant="destructive"
              disabled={isCancelling}
              className="flex items-center gap-2"
            >
              {isCancelling ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
              {isCancelling ? 'Cancelling...' : 'Cancel Request'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Request Dialog — fully functional */}
      <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
        <DialogContent className="max-w-lg w-[95vw] sm:w-full max-h-[90dvh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="p-6 pb-3 shrink-0 border-b border-gray-100">
            <DialogTitle className="flex items-center gap-2">
              <Edit2 className="w-5 h-5 text-[#C41E3A]" />
              Edit Request
            </DialogTitle>
            <DialogDescription>
              Changes will reset the approval workflow to the beginning.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-6 pt-4 space-y-4">
            {requestToEdit && (
              <>
                <div className="bg-gray-50 p-3 rounded-lg text-sm text-gray-600">
                  <strong>Facility:</strong> {requestToEdit.facility}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="edit-purpose">Purpose / Event Name</Label>
                  <Textarea
                    id="edit-purpose"
                    value={editPurpose}
                    onChange={e => setEditPurpose(e.target.value)}
                    rows={3}
                    placeholder="Describe the event purpose..."
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="edit-time-start">Start Time</Label>
                    <Input
                      id="edit-time-start"
                      type="time"
                      value={editTimeStart}
                      onChange={e => setEditTimeStart(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="edit-time-end">End Time</Label>
                    <Input
                      id="edit-time-end"
                      type="time"
                      value={editTimeEnd}
                      onChange={e => setEditTimeEnd(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="edit-attendees">Expected Attendees</Label>
                  <Input
                    id="edit-attendees"
                    type="number"
                    min="1"
                    value={editAttendees}
                    onChange={e => setEditAttendees(e.target.value)}
                    placeholder="e.g. 100"
                  />
                </div>

                <div className="space-y-2">
                  <Label>Personnel Services Needed</Label>
                  <div className="grid grid-cols-2 gap-2">
                    {personnelServices.map(({ label, value }) => (
                      <div key={value} className="flex items-center space-x-2">
                        <Checkbox
                          id={`edit-personnel-${value}`}
                          checked={editPersonnel[value] || false}
                          onCheckedChange={() =>
                            setEditPersonnel(prev => ({ ...prev, [value]: !prev[value] }))
                          }
                        />
                        <Label htmlFor={`edit-personnel-${value}`} className="cursor-pointer font-normal text-sm">
                          {label}
                        </Label>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-amber-50 border border-amber-200 p-3 rounded-lg text-sm text-amber-800">
                  ⚠️ Saving will restart approval from Stage 1 and notify all relevant approvers.
                </div>
              </>
            )}
          </div>

          <DialogFooter className="p-6 pt-3 shrink-0 border-t border-gray-100 bg-white">
            <Button onClick={() => setShowEditDialog(false)} variant="outline" disabled={isSubmittingEdit}>
              Cancel
            </Button>
            <Button
              onClick={confirmEditRequest}
              disabled={isSubmittingEdit}
              className="bg-[#C41E3A] hover:bg-[#A01830] flex items-center gap-2"
            >
              {isSubmittingEdit ? <Loader2 className="w-4 h-4 animate-spin" /> : <Edit2 className="w-4 h-4" />}
              {isSubmittingEdit ? 'Saving...' : 'Save Changes'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}