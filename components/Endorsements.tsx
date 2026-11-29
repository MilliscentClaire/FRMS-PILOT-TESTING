import React, { useState, useEffect } from 'react';
import { PageHeader } from './PageHeader';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from './ui/card';
import { Badge } from './ui/badge';
import {
  Key,
  ClipboardList,
  Mail,
  UserCheck,
  Shield,
  Clock,
  Copy,
  Trash2,
  ExternalLink,
  CheckCircle2,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { fetchWithAuth } from '../lib/apiClient';
import type { User } from '../App';

export function Endorsements({ currentUser }: { currentUser: User }) {
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [customName, setCustomName] = useState('');
  const [gmailAddress, setGmailAddress] = useState('');
  const [durationHours, setDurationHours] = useState('24');
  const [showAllUsers, setShowAllUsers] = useState(false);

  const [loading, setLoading] = useState(false);
  const [endorsements, setEndorsements] = useState<any[]>([]);
  const [eligibleUsers, setEligibleUsers] = useState<any[]>([]);
  const [allStaffAndFaculty, setAllStaffAndFaculty] = useState<any[]>([]);
  const [latestIssued, setLatestIssued] = useState<any | null>(null);

  useEffect(() => {
    fetchEndorsementsData();
  }, []);

  const fetchEndorsementsData = async () => {
    try {
      const res = await fetchWithAuth('/api/endorsements');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setEndorsements(data);
        } else {
          setEndorsements(data.endorsements || []);
          setEligibleUsers(data.eligibleUsers || []);
          setAllStaffAndFaculty(data.allStaffAndFaculty || []);
          if ((data.eligibleUsers || []).length > 0 && !selectedUserId) {
            const firstUser = data.eligibleUsers[0];
            setSelectedUserId(firstUser.id);
            setGmailAddress(firstUser.email || '');
          }
        }
      }
    } catch (e) {
      console.error('Failed to fetch endorsements:', e);
    }
  };

  const displayedPool = showAllUsers ? allStaffAndFaculty : eligibleUsers;

  const handleSelectUser = (userId: string) => {
    setSelectedUserId(userId);
    if (userId === 'custom') {
      setCustomName('');
      setGmailAddress('');
    } else {
      const found = allStaffAndFaculty.find((u) => u.id === userId) || eligibleUsers.find((u) => u.id === userId);
      if (found) {
        setGmailAddress(found.email || '');
      }
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserId) {
      toast.error('Please select a Faculty/Staff member to endorse.');
      return;
    }
    if (selectedUserId === 'custom' && (!customName.trim() || !gmailAddress.trim())) {
      toast.error('Please enter both the Representative Name and their Gmail address.');
      return;
    }

    setLoading(true);
    try {
      const payload =
        selectedUserId === 'custom'
          ? {
              targetName: customName.trim(),
              gmailAddress: gmailAddress.trim(),
              durationHours: Number(durationHours) || 24,
            }
          : {
              targetUserId: selectedUserId,
              gmailAddress: gmailAddress.trim(),
              durationHours: Number(durationHours) || 24,
            };

      const res = await fetchWithAuth('/api/endorsements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (res.ok) {
        setLatestIssued(data);
        toast.success(`Endorsement code ${data.temporaryCode} assigned to ${data.assignedUser?.name}!`);
        fetchEndorsementsData();
      } else {
        toast.error(data.error || 'Failed to generate endorsement code.');
      }
    } catch (err) {
      toast.error('Network error while generating endorsement code.');
    } finally {
      setLoading(false);
    }
  };

  const handleRevoke = async (userId: string, name: string) => {
    try {
      const res = await fetchWithAuth('/api/endorsements', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
      if (res.ok) {
        toast.success(`Revoked temporary approval access for ${name}.`);
        if (latestIssued?.assignedUser?.id === userId) {
          setLatestIssued(null);
        }
        fetchEndorsementsData();
      } else {
        toast.error('Failed to revoke endorsement.');
      }
    } catch (e) {
      toast.error('Network error.');
    }
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast.success(`${label} copied to clipboard!`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={
          <span className="inline-flex items-center gap-2">
            <UserCheck className="w-5 h-5 sm:w-6 sm:h-6 text-[#C41E3A] shrink-0" />
            Approver Endorsement & Delegation Portal
          </span>
        }
        subtitle={
          <>
            Assign a specific Faculty or Staff member from your unit to temporarily review and approve requests on your behalf (
            <strong>{currentUser.name}</strong> — {currentUser.department || currentUser.subtype || currentUser.role}).
          </>
        }
      />

      {/* Security & Exclusivity Notice */}
      <div className="flex items-start gap-3 bg-blue-50 border border-blue-200 p-4 rounded-xl">
        <Shield className="w-5 h-5 text-blue-600 mt-0.5 shrink-0" />
        <div className="text-sm text-blue-900 space-y-1">
          <strong className="block mb-0.5">Strict 2nd-Level Admin / Faculty Endorsement (No Student Assistants):</strong>
          <p>
            Due to equipment and facility accountability, Student Assistants (SAs) and student accounts cannot hold approval authority or endorsement codes. Delegation binds strictly to an authorized 2nd-level Faculty or Administrative Staff member (e.g., Noel Bañola for ICT Technical, Alan Catindig for Comp Labs, or your Department Head).
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Assign & Generate Endorsement */}
        <Card className="border-zinc-200 shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Key className="w-5 h-5 text-[#C41E3A]" />
              Assign Temporary Approver
            </CardTitle>
            <CardDescription>
              Select an eligible Faculty/Staff member and send their 6-character endorsement code to their Gmail.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleGenerate} className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="assigneeSelect">Select Assigned Faculty / Staff</Label>
                  {allStaffAndFaculty.length > eligibleUsers.length && (
                    <button
                      type="button"
                      onClick={() => setShowAllUsers(!showAllUsers)}
                      className="text-xs text-[#C41E3A] hover:underline font-medium"
                    >
                      {showAllUsers ? 'Show Unit/Department Only' : 'Show All University Faculty/Staff'}
                    </button>
                  )}
                </div>
                <select
                  id="assigneeSelect"
                  value={selectedUserId}
                  onChange={(e) => handleSelectUser(e.target.value)}
                  className="w-full h-10 px-3 rounded-md border border-gray-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#C41E3A]"
                  required
                >
                  <option value="" disabled>
                    -- Select Faculty / Staff Member --
                  </option>
                  {displayedPool.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} — {u.department || u.subtype || u.role} ({u.email})
                    </option>
                  ))}
                  <option value="custom">+ Enter Custom Faculty/Staff Name & Gmail...</option>
                </select>
              </div>

              {selectedUserId === 'custom' && (
                <div className="space-y-2">
                  <Label htmlFor="customName">Assigned Faculty/Staff Full Name</Label>
                  <Input
                    id="customName"
                    placeholder="e.g. Lenny Technico (ICT Staff)"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    required
                  />
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="gmailAddress" className="flex items-center gap-1.5">
                  <Mail className="w-4 h-4 text-gray-500" />
                  Recipient Gmail / Email Address (Required for Verification)
                </Label>
                <Input
                  id="gmailAddress"
                  type="email"
                  placeholder="e.g. staff.ict@unc.edu.ph or faculty.name@gmail.com"
                  value={gmailAddress}
                  onChange={(e) => setGmailAddress(e.target.value)}
                  required
                />
                <p className="text-xs text-gray-500">
                  The endorsement code will be bound to this email address. Only this user can sign in with the code.
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="durationHours" className="flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-gray-500" />
                  Temporary Dashboard Validity Duration
                </Label>
                <select
                  id="durationHours"
                  value={durationHours}
                  onChange={(e) => setDurationHours(e.target.value)}
                  className="w-full h-10 px-3 rounded-md border border-gray-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#C41E3A]"
                >
                  <option value="8">8 Hours (1 Workday Shift)</option>
                  <option value="24">24 Hours (1 Full Day)</option>
                  <option value="72">72 Hours (3 Days)</option>
                  <option value="168">7 Days (1 Week)</option>
                </select>
              </div>

              <Button
                type="submit"
                disabled={loading}
                className="w-full bg-[#C41E3A] hover:bg-[#a01830] text-white"
              >
                {loading ? 'Generating & Assigning Code...' : 'Generate Endorsement Code & Prepare Gmail'}
              </Button>
            </form>

            {latestIssued && (
              <div className="mt-6 p-4 bg-rose-50 border border-rose-200 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-rose-700 flex items-center gap-1">
                    <CheckCircle2 className="w-4 h-4" />
                    Endorsement Code Assigned
                  </span>
                  <Badge variant="outline" className="bg-white text-rose-700 border-rose-300">
                    Expires: {new Date(latestIssued.codeExpiresAt).toLocaleString()}
                  </Badge>
                </div>

                <div className="text-sm text-gray-800 space-y-1">
                  <p>
                    <strong>Assigned To:</strong> {latestIssued.assignedUser?.name}
                  </p>
                  <p>
                    <strong>Authorized Email/Gmail:</strong> {latestIssued.assignedUser?.endorsedTargetEmail}
                  </p>
                </div>

                <div className="p-3 bg-white border border-rose-200 rounded-lg flex items-center justify-between">
                  <div>
                    <p className="text-[11px] text-gray-500 uppercase font-semibold">Temporary Endorsement Code</p>
                    <p className="text-2xl font-mono font-bold text-[#C41E3A] tracking-widest">
                      {latestIssued.temporaryCode}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => copyToClipboard(latestIssued.temporaryCode, 'Endorsement Code')}
                  >
                    <Copy className="w-4 h-4 mr-1.5" />
                    Copy Code
                  </Button>
                </div>

                {latestIssued.emailPreview?.gmailComposeUrl && (
                  <div className="pt-1 flex flex-col sm:flex-row gap-2">
                    <a
                      href={latestIssued.emailPreview.gmailComposeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition"
                    >
                      <Mail className="w-4 h-4" />
                      Send via Gmail to {latestIssued.assignedUser?.name}
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() =>
                        copyToClipboard(latestIssued.emailPreview.body, 'Full Email Message')
                      }
                    >
                      <Copy className="w-4 h-4 mr-1.5" />
                      Copy Email Text
                    </Button>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right: Active Endorsements List */}
        <Card className="border-zinc-200 shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <ClipboardList className="w-5 h-5 text-[#C41E3A]" />
              Active Delegated Approvers ({endorsements.length})
            </CardTitle>
            <CardDescription>
              Users currently authorized to access your Temporary Approval Dashboard.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {endorsements.length === 0 ? (
              <div className="text-center py-10 text-gray-500">
                <Users className="w-10 h-10 mx-auto mb-2 text-gray-300" />
                <p className="text-sm font-medium">No active delegated approvers</p>
                <p className="text-xs text-gray-400 mt-1">
                  Assign a Faculty or Staff member on the left to grant temporary approval access.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {endorsements.map((end: any) => {
                  const isExpired = end.codeExpiresAt && new Date(end.codeExpiresAt) < new Date();
                  const recipientEmail = end.endorsedTargetEmail || end.email;
                  const gmailSubject = `[UNC F.R.M.S.] Temporary Approval Endorsement Code from ${currentUser.name}`;
                  const gmailBody = `Hello ${end.name},\n\nYou have been assigned by ${currentUser.name} (${currentUser.department || currentUser.role}) to approve requests on their behalf in UNC F.R.M.S.\n\nAssigned Email: ${recipientEmail}\nEndorsement Code: ${end.temporaryCode}\nExpires: ${new Date(end.codeExpiresAt).toLocaleString()}\n\nSign in at http://localhost:5173 using the "Endorsement Code" tab.`;
                  const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(recipientEmail)}&su=${encodeURIComponent(gmailSubject)}&body=${encodeURIComponent(gmailBody)}`;

                  return (
                    <div
                      key={end.id}
                      className="p-4 bg-gray-50 rounded-xl border border-gray-200 flex flex-col gap-3"
                    >
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-semibold text-sm text-gray-900">{end.name}</p>
                            <Badge variant={isExpired ? 'destructive' : 'secondary'} className="text-[10px]">
                              {isExpired ? 'Expired' : 'Active'}
                            </Badge>
                          </div>
                          <p className="text-xs text-gray-600 mt-0.5">
                            Assigned Email/Gmail: <span className="font-mono">{recipientEmail}</span>
                          </p>
                          <p className="text-xs text-gray-500 mt-0.5">
                            Approving for: <strong>{end.endorsedByName || currentUser.name}</strong> ({end.endorsedByDepartment || currentUser.department})
                          </p>
                          <p className="text-[11px] text-gray-400 mt-0.5">
                            Expires: {end.codeExpiresAt ? new Date(end.codeExpiresAt).toLocaleString() : 'N/A'}
                          </p>
                        </div>

                        <div className="flex flex-col items-end gap-1.5">
                          <div className="font-mono text-base font-bold bg-white px-3 py-1 rounded-md border border-rose-200 text-[#C41E3A] tracking-wider">
                            {end.temporaryCode}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-200/80">
                        <a
                          href={gmailUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:text-blue-800 px-2.5 py-1.5 rounded bg-blue-50 hover:bg-blue-100 transition"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          Send to Gmail
                        </a>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => copyToClipboard(end.temporaryCode, 'Endorsement Code')}
                        >
                          <Copy className="w-3 h-3 mr-1" />
                          Copy Code
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 text-xs text-red-600 hover:text-red-700 hover:bg-red-50"
                          onClick={() => handleRevoke(end.id, end.name)}
                        >
                          <Trash2 className="w-3.5 h-3.5 mr-1" />
                          Revoke
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
