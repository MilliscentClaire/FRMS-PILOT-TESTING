import { fetchWithAuth } from '../lib/apiClient';
import { PageHeader } from './PageHeader';
import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Badge } from './ui/badge';
import { Switch } from './ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from './ui/dialog';
import { 
  Package, Plus, Edit2, Save, X, AlertTriangle, Trash2, Search, Share2, Lock, Users
} from 'lucide-react';
import { toast } from 'sonner';
import type { User } from '../App';

interface DBEquipment {
  id: string;
  name: string;
  category: string;
  quantity: number;
  available: number;
  goodQuantity: number;
  fairQuantity: number;
  underRepairQuantity: number;
  damagedQuantity: number;
  unrepairableQuantity: number;
  condition: string;
  location: string | null;
  notes: string | null;
  managedBy?: string;
  isShareable?: boolean;
  minStockAlert?: number | null;
}

const STAFF_CAPACITY_ROLES = [
  { role: 'janitorial', label: 'Janitorial' },
  { role: 'security', label: 'Security' },
  { role: 'electrician', label: 'Electrician' },
  { role: 'technical', label: 'Technical Services' },
  { role: 'sound_operator', label: 'Sound Operator' },
  { role: 'generator_operator', label: 'Generator Operator' },
  { role: 'ict_technician', label: 'ICT Technician' },
  { role: 'operator', label: 'Operator' },
];

// Exported type used by RequestForm's equipment inventory
export interface EquipmentItem {
  id: string;
  name: string;
  category: string; // Display label
  totalQuantity: number;
  availableQuantity: number;
  icon?: string;
}

interface EquipmentManagementProps {
  currentUser: User;
  categoryFilter?: string; // If set, lock view to this category (technical staff)
}

const CATEGORIES = [
  { value: 'physical', label: 'Physical Resources' },
  { value: 'quantity', label: 'Physical (Quantity-based)' },
  { value: 'ict', label: 'ICT Resources' },
];

const isOverdueEquipmentRequest = (req: any) =>
  Boolean(
    req.reservation?.timeEnd &&
      !['rejected', 'expired', 'cancelled'].includes(req.reservation?.status || '') &&
      new Date(req.reservation.timeEnd) < new Date() &&
      req.status === 'issued'
  );

const CONDITIONS = [
  { value: 'good', label: 'Good', color: 'bg-green-500' },
  { value: 'fair', label: 'Fair', color: 'bg-yellow-500' },
  { value: 'needs_repair', label: 'Needs Repair', color: 'bg-orange-500' },
  { value: 'beyond_repair', label: 'Beyond Repair', color: 'bg-red-700' },
  { value: 'out_of_service', label: 'Out of Service', color: 'bg-red-500' },
  { value: 'missing', label: 'Missing', color: 'bg-gray-500' },
  { value: 'untraceable', label: 'Untraceable', color: 'bg-gray-700' },
];

export function EquipmentManagement({ currentUser, categoryFilter }: EquipmentManagementProps) {
  const [equipment, setEquipment] = useState<DBEquipment[]>([]);
  const [equipmentRequests, setEquipmentRequests] = useState<any[]>([]);
  const [facilities, setFacilities] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValues, setEditValues] = useState<Partial<DBEquipment>>({});
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newItem, setNewItem] = useState({ 
    name: '', category: (currentUser.role === 'staff' && currentUser.subtype === 'ict_head') ? 'ict' : (categoryFilter || 'physical'), quantity: 1, available: 1, condition: 'good', location: '', notes: '', isShareable: false,
    breakdown: { good: 1, fair: 0, needs_repair: 0, damaged: 0, missing: 0 } as Record<string, number>
  });
  const [filter, setFilter] = useState(categoryFilter || 'all');
  const [shareableOnly, setShareableOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [conditionFilter, setConditionFilter] = useState('all');
  const [locationFilter, setLocationFilter] = useState('all');
  const [capacityDrafts, setCapacityDrafts] = useState<Record<string, { available: number; note: string }>>(() =>
    Object.fromEntries(STAFF_CAPACITY_ROLES.map(r => [r.role, { available: 0, note: '' }]))
  );
  const [savingCapacityRole, setSavingCapacityRole] = useState<string | null>(null);

  // Traceability states
  const [traceItem, setTraceItem] = useState<any | null>(null);
  const [traceType, setTraceType] = useState<'damaged' | 'overdue' | null>(null);
  // Per-request quantity splits: { [reqId]: { returned_good: 10, repair_needed: 5, ... } }
  const [splitQtys, setSplitQtys] = useState<Record<string, Record<string, number>>>({});

  // Role-based access
  const isICTHead = currentUser.role === 'staff' && ['ict_head', 'ict_tech_head', 'ict_supervisor', 'lab_custodian'].includes(currentUser.subtype || '');
  const isGlobalAdmin = currentUser.role === 'admin' && currentUser.subtype === 'global_admin';
  const isGBMO = currentUser.role === 'admin' && (currentUser.subtype === 'gbmo' || isGlobalAdmin || !currentUser.subtype);
  const isPropertyOffice = currentUser.role === 'staff' && currentUser.subtype === 'property_office';
  const isTechnicalStaff = currentUser.role === 'staff' && currentUser.subtype === 'technical';
  const canAdd = currentUser.role === 'admin' || isICTHead || isPropertyOffice;
  const canEdit = currentUser.role === 'admin' || isICTHead || isPropertyOffice || isTechnicalStaff;
  const canDelete = currentUser.role === 'admin' || isICTHead || isPropertyOffice;

  // Ownership helpers
  const isICTManagedItem = (item: DBEquipment) =>
    item.managedBy === 'ict' || (!item.managedBy && item.category === 'ict') || item.category === 'ict';
  const isGBMOManagedItem = (item: DBEquipment) =>
    item.managedBy === 'gbmo' || (!item.managedBy && item.category !== 'ict');

  const canEditItem = (item: DBEquipment) => {
    if (isGlobalAdmin) return true;
    if (isICTHead) return isICTManagedItem(item);
    if (isPropertyOffice || isGBMO) return isGBMOManagedItem(item) && !isICTManagedItem(item);
    return canEdit;
  };
  const canDeleteItem = (item: DBEquipment) => {
    if (isGlobalAdmin) return true;
    if (isICTHead) return isICTManagedItem(item);
    if (isPropertyOffice || isGBMO) return isGBMOManagedItem(item) && !isICTManagedItem(item);
    return canDelete;
  };

  // Only lock category view when explicit categoryFilter prop is passed
  const forcedCategory = categoryFilter || undefined;

  const fetchEquipment = async () => {
    try {
      const res = await fetchWithAuth('/api/resources');
      if (res.ok) {
        const data = await res.json();
        setEquipment(Array.isArray(data) ? data : []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchRequests = async () => {
    try {
      const res = await fetchWithAuth('/api/equipment-requests');
      if (res.ok) {
        const data = await res.json();
        setEquipmentRequests(Array.isArray(data) ? data : []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchFacilities = async () => {
    try {
      const res = await fetchWithAuth('/api/facilities');
      if (res.ok) {
        const data = await res.json();
        setFacilities(Array.isArray(data) ? data : []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchStaffCapacity = async () => {
    if (!isGBMO) return;
    try {
      const res = await fetchWithAuth('/api/staff-capacity');
      if (res.ok) {
        const data = await res.json();
        const next: Record<string, { available: number; note: string }> = Object.fromEntries(
          STAFF_CAPACITY_ROLES.map(r => [r.role, { available: 0, note: '' }])
        );
        if (Array.isArray(data)) {
          for (const row of data) {
            if (row?.role) {
              next[row.role] = {
                available: Number(row.available) || 0,
                note: row.note || '',
              };
            }
          }
        } else if (data && typeof data === 'object') {
          for (const [role, val] of Object.entries(data as Record<string, any>)) {
            next[role] = {
              available: Number(val?.available) || 0,
              note: val?.note || '',
            };
          }
        }
        setCapacityDrafts(next);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleSaveStaffCapacity = async (role: string) => {
    const draft = capacityDrafts[role] || { available: 0, note: '' };
    setSavingCapacityRole(role);
    try {
      const res = await fetchWithAuth('/api/staff-capacity', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role,
          available: Number(draft.available) || 0,
          note: draft.note || '',
          userEmail: currentUser.email,
        }),
      });
      if (res.ok) {
        toast.success(`Updated ${role.replace(/_/g, ' ')} capacity`);
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || 'Failed to save staff capacity');
      }
    } catch {
      toast.error('Network error saving staff capacity');
    } finally {
      setSavingCapacityRole(null);
    }
  };

  useEffect(() => {
    setLoading(true);
    Promise.all([fetchEquipment(), fetchRequests(), fetchFacilities(), fetchStaffCapacity()]).finally(() => setLoading(false));
  }, []);

  const handleAdd = async () => {
    if (!newItem.name.trim()) { toast.error('Equipment name is required'); return; }
    
    // Calculate total quantity from the breakdown
    const totalQty = (newItem.breakdown.good || 0) + (newItem.breakdown.fair || 0) + 
                     (newItem.breakdown.needs_repair || 0) + (newItem.breakdown.damaged || 0) + 
                     (newItem.breakdown.missing || 0);

    const available = (newItem.breakdown.good || 0) + (newItem.breakdown.fair || 0);
    
    if (totalQty === 0) {
      toast.error('Total quantity from breakdown must be greater than 0'); return;
    }

    try {
      const res = await fetchWithAuth('/api/resources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newItem.name,
          category: newItem.category,
          quantity: totalQty,
          condition: newItem.condition,
          location: newItem.location,
          notes: newItem.notes,
          managedBy: isICTHead ? 'ict' : (newItem.category === 'ict' ? 'ict' : 'gbmo'),
          isShareable: newItem.isShareable,
          goodQuantity: newItem.breakdown.good || 0,
          fairQuantity: newItem.breakdown.fair || 0,
          underRepairQuantity: newItem.breakdown.needs_repair || 0,
          damagedQuantity: newItem.breakdown.damaged || 0,
          unrepairableQuantity: newItem.breakdown.missing || 0,
          available,
        }),
      });
      if (res.ok) {
        toast.success(`"${newItem.name}" added to inventory`);
        setNewItem({ 
          name: '', category: isICTHead ? 'ict' : (categoryFilter && categoryFilter !== 'all' ? categoryFilter : 'physical'), quantity: 1, available: 1, condition: 'good', location: '', notes: '', isShareable: false,
          breakdown: { good: 1, fair: 0, needs_repair: 0, damaged: 0, missing: 0 }
        });
        setIsAddOpen(false);
        fetchEquipment();
      } else {
        const err = await res.json();
        toast.error(err.error || 'Failed to add equipment');
      }
    } catch (e) { toast.error('Network error'); }
  };

  const handleSave = async (id: string) => {
    try {
      const breakdown = (editValues as Partial<DBEquipment> & {
        breakdown?: Record<string, number>;
      }).breakdown;
      const quantity = editValues.quantity ?? 0;
      if (!breakdown) {
        toast.error('Condition breakdown is missing');
        return;
      }
      const breakdownTotal = Object.values(breakdown).reduce((sum, value) => sum + value, 0);
      if (breakdownTotal !== quantity) {
        toast.error('Condition breakdown must add up to the total quantity');
        return;
      }
      const res = await fetchWithAuth('/api/resources', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          category: editValues.category,
          quantity,
          location: editValues.location,
          notes: editValues.notes,
          isShareable: Boolean(editValues.isShareable),
          goodQuantity: breakdown.good || 0,
          fairQuantity: breakdown.fair || 0,
          underRepairQuantity: breakdown.needs_repair || 0,
          damagedQuantity: breakdown.damaged || 0,
          unrepairableQuantity: breakdown.missing || 0,
        }),
      });
      if (res.ok) {
        toast.success('Equipment updated');
        setEditingId(null);
        fetchEquipment();
      } else {
        const error = await res.json();
        toast.error(error.error || 'Failed to update equipment');
      }
    } catch (e) { toast.error('Failed to update equipment'); }
  };

  // Resolve a traced request: update request status + optionally update item condition
  const resolveRequest = async (reqId: string, newReqStatus: string, newItemCondition?: string) => {
    try {
      const res = await fetchWithAuth('/api/equipment-requests', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: reqId, status: newReqStatus }),
      });
      if (res.ok) {
        if (newItemCondition && traceItem) {
          await fetchWithAuth('/api/resources', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: traceItem.id, condition: newItemCondition }),
          });
          fetchEquipment();
        }
        toast.success('Status updated and trace resolved.');
        fetchRequests();
      } else {
        toast.error('Failed to update status');
      }
    } catch (e) {
      toast.error('Network error');
    }
  };

  // Handle split-quantity resolution submit
  // options: array of { key: statusValue, condKey?: itemConditionValue, label: string }
  const handleSplitSubmit = async (reqId: string, total: number, options: { key: string; condKey?: string }[]) => {
    const split = splitQtys[reqId] || {};
    const entries = options.map(o => ({ ...o, qty: split[o.key] || 0 })).filter(e => e.qty > 0);
    const sum = entries.reduce((s, e) => s + e.qty, 0);

    if (sum !== total) {
      toast.error(`Quantities must add up to ${total} (currently ${sum})`);
      return;
    }

    try {
      // Determine dominant status (highest qty wins for the request status)
      const dominant = entries.sort((a, b) => b.qty - a.qty)[0];
      await fetchWithAuth('/api/equipment-requests', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: reqId, status: dominant.key }),
      });

      // Update resource item condition to worst outcome that had qty > 0
      if (traceItem) {
        const worstCond = entries.find(e => e.condKey === 'beyond_repair') ||
                          entries.find(e => e.condKey === 'untraceable') ||
                          entries.find(e => e.condKey === 'missing') ||
                          entries.find(e => e.condKey === 'needs_repair');
        if (worstCond?.condKey) {
          await fetchWithAuth('/api/resources', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: traceItem.id, condition: worstCond.condKey }),
          });
          fetchEquipment();
        }
      }

      const summary = entries.map(e => `${e.qty} → ${e.key.replace(/_/g, ' ')}`).join(', ');
      toast.success(`Resolved: ${summary}`);
      fetchRequests();
      // Clear the split for this request
      setSplitQtys(prev => { const n = { ...prev }; delete n[reqId]; return n; });
    } catch (e) {
      toast.error('Network error');
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Delete "${name}" from inventory?`)) return;
    try {
      const res = await fetchWithAuth('/api/resources', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      if (res.ok) {
        toast.success(`"${name}" removed`);
        fetchEquipment();
      }
    } catch (e) { toast.error('Failed to delete'); }
  };

  const getStockStatus = (item: DBEquipment) => {
    if (item.available === 0) return { label: 'Out of Stock', color: 'bg-red-500' };
    const pct = (item.available / item.quantity) * 100;
    if (pct < 25) return { label: 'Critical', color: 'bg-red-500' };
    if (pct < 50) return { label: 'Low Stock', color: 'bg-yellow-500' };
    return { label: 'In Stock', color: 'bg-green-500' };
  };

  const getCategoryLabel = (cat: string) => CATEGORIES.find(c => c.value === cat)?.label || cat;
  const getConditionInfo = (cond: string) => CONDITIONS.find(c => c.value === cond) || CONDITIONS[0];

  // ICT head → only ICT resources; categoryFilter prop → only that category; else filter by tab
  let filtered = forcedCategory
    ? equipment.filter(e => e.category === forcedCategory)
    : filter === 'all' ? equipment : equipment.filter(e => e.category === filter);
    
  // Stats always scoped to the user's visible set (before search/condition/location filters)
  const scopedEquipment = forcedCategory
    ? equipment.filter(e => e.category === forcedCategory)
    : equipment;

  if (conditionFilter !== 'all') {
    filtered = filtered.filter(e => e.condition === conditionFilter);
  }

  if (shareableOnly) {
    filtered = filtered.filter(e => Boolean(e.isShareable));
  }

  if (locationFilter !== 'all') {
    filtered = filtered.filter(e => e.location === locationFilter);
  }

  if (searchQuery.trim()) {
    const q = searchQuery.toLowerCase();
    filtered = filtered.filter(e => e.name.toLowerCase().includes(q) || (e.location && e.location.toLowerCase().includes(q)));
  }

  if (loading) return <div className="text-center py-12 text-gray-500">Loading resource inventory...</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <PageHeader
          title={
            isICTHead
              ? 'ICT Resource Inventory'
              : isTechnicalStaff
              ? 'Technical Resource Inventory'
              : 'Resource Inventory Management'
          }
          subtitle={
            isICTHead
              ? 'Manage ICT equipment availability. Physical resources are managed by GBMO.'
              : isTechnicalStaff
              ? 'Manage and update availability of resources in real-time.'
              : 'Track and manage resource availability for facility reservations'
          }
        />
        {canAdd && (
          <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
            <DialogTrigger asChild>
              <Button className="bg-[#C41E3A] hover:bg-[#A01830]">
                <Plus className="w-4 h-4 mr-2" /> Add Resource
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add New Resource</DialogTitle>
                <DialogDescription>Add a new item to the resource inventory.</DialogDescription>
              </DialogHeader>
              <div className="space-y-4 pt-2">
                <div><Label>Name *</Label><Input value={newItem.name} onChange={e => setNewItem(p => ({...p, name: e.target.value}))} placeholder="e.g. Wireless Microphone" /></div>
                <div><Label>Category *</Label>
                  <Select
                    value={newItem.category}
                    onValueChange={v => setNewItem(p => ({...p, category: v}))}
                    disabled={isICTHead} // ICT Head can only add ICT items
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {(isICTHead
                        ? CATEGORIES.filter(c => c.value === 'ict')
                        : isGBMO
                        ? CATEGORIES.filter(c => c.value !== 'ict')
                        : CATEGORIES
                      ).map(c => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  {isICTHead && <p className="text-xs text-blue-600 mt-1">ICT Head can only add ICT category items.</p>}
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="col-span-2">
                    <Label>Condition Breakdown</Label>
                    <div className="bg-white rounded-lg border border-zinc-200 p-3 mt-1">
                      <div className="grid grid-cols-5 gap-2">
                        {(['good', 'fair', 'needs_repair', 'damaged', 'missing'] as const).map(key => (
                          <div key={key}>
                            <Label className="text-[10px] capitalize text-gray-500">{key.replace('_', ' ')}</Label>
                            <Input
                              type="number" min="0"
                              value={newItem.breakdown[key] || 0}
                              onChange={e => setNewItem(p => ({
                                ...p, 
                                breakdown: { ...p.breakdown, [key]: parseInt(e.target.value) || 0 }
                              }))}
                              className="h-8 mt-1 text-center"
                            />
                          </div>
                        ))}
                      </div>
                      <div className="flex justify-between items-center mt-2">
                        <p className="text-[10px] text-gray-500 font-medium">
                          Total Qty: {(newItem.breakdown.good||0)+(newItem.breakdown.fair||0)+(newItem.breakdown.needs_repair||0)+(newItem.breakdown.damaged||0)+(newItem.breakdown.missing||0)}
                        </p>
                        <p className="text-[10px] text-green-700 font-medium">
                          ✓ Available: {(newItem.breakdown.good||0)+(newItem.breakdown.fair||0)}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
                <div>
                  <Label>Location</Label>
                  <Select value={newItem.location} onValueChange={v => setNewItem(p => ({...p, location: v}))}>
                    <SelectTrigger className="mt-1"><SelectValue placeholder="Select facility..." /></SelectTrigger>
                    <SelectContent>
                      {facilities.map(f => (
                        <SelectItem key={f.id} value={f.name}>{f.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div><Label>Notes</Label><Input value={newItem.notes} onChange={e => setNewItem(p => ({...p, notes: e.target.value}))} placeholder="Optional notes" /></div>
                <div className="flex items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2.5">
                  <div>
                    <Label className="text-xs font-semibold text-gray-800">Shareable — Approver-Gated</Label>
                    <p className="text-[11px] text-gray-500">Allow other offices to request this item (requires owner approval)</p>
                  </div>
                  <Switch
                    checked={newItem.isShareable}
                    onCheckedChange={checked => setNewItem(p => ({ ...p, isShareable: checked }))}
                  />
                </div>
                <Button className="w-full bg-[#C41E3A] hover:bg-[#A01830]" onClick={handleAdd}>Add to Inventory</Button>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {/* Summary — scoped to user's visible items */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card><CardHeader className="pb-3"><CardTitle className="text-sm text-gray-600">Total Items</CardTitle></CardHeader><CardContent><div className="text-2xl font-semibold">{scopedEquipment.length}</div><p className="text-xs text-gray-500 mt-1">Equipment types</p></CardContent></Card>
        <Card><CardHeader className="pb-3"><CardTitle className="text-sm text-gray-600">Total Units</CardTitle></CardHeader><CardContent><div className="text-2xl font-semibold">{scopedEquipment.reduce((s, e) => s + e.quantity, 0)}</div><p className="text-xs text-gray-500 mt-1">Across all items</p></CardContent></Card>
        <Card><CardHeader className="pb-3"><CardTitle className="text-sm text-gray-600">Low Stock</CardTitle></CardHeader><CardContent><div className="text-2xl font-semibold text-yellow-600">{scopedEquipment.filter(e => e.available > 0 && (e.available / e.quantity) < 0.5).length}</div><p className="text-xs text-gray-500 mt-1">Needs attention</p></CardContent></Card>
        <Card><CardHeader className="pb-3"><CardTitle className="text-sm text-gray-600">Out of Stock</CardTitle></CardHeader><CardContent><div className="text-2xl font-semibold text-red-600">{scopedEquipment.filter(e => e.available === 0).length}</div><p className="text-xs text-gray-500 mt-1">Unavailable</p></CardContent></Card>
      </div>

      {/* Technical Staff Info Banner */}
      {isTechnicalStaff && (
        <div className="flex items-start gap-3 p-4 bg-orange-50 border border-orange-200 rounded-xl">
          <span className="text-orange-500 text-xl">🔧</span>
          <div>
            <p className="text-sm font-medium text-orange-900">Technical Staff View — Technical Equipment Only</p>
            <p className="text-sm text-orange-700 mt-0.5">You can update availability and condition of technical equipment. Your changes are reflected in real-time in the admin inventory. You cannot add or delete items.</p>
          </div>
        </div>
      )}

      {/* GBMO Staff Capacity Notes */}
      {isGBMO && (
        <Card className="border-zinc-200 shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold flex items-center gap-2 text-gray-800">
              <Users className="w-4 h-4 text-[#C41E3A]" />
              Staff Capacity Notes
            </CardTitle>
            <CardDescription className="text-xs">
              Track available support personnel counts and shift notes across units.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {STAFF_CAPACITY_ROLES.map(({ role, label }) => {
                const draft = capacityDrafts[role] || { available: 0, note: '' };
                const isSaving = savingCapacityRole === role;
                return (
                  <div
                    key={role}
                    className="flex flex-wrap sm:flex-nowrap items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50/60 p-2.5"
                  >
                    <span className="text-xs font-semibold text-gray-700 w-32 flex-shrink-0 truncate">
                      {label}
                    </span>
                    <Input
                      type="number"
                      min="0"
                      value={draft.available}
                      onChange={e =>
                        setCapacityDrafts(prev => ({
                          ...prev,
                          [role]: { ...(prev[role] || { available: 0, note: '' }), available: parseInt(e.target.value) || 0 },
                        }))
                      }
                      className="h-8 w-16 text-center text-xs bg-white flex-shrink-0"
                      title="Available count"
                    />
                    <Input
                      value={draft.note}
                      onChange={e =>
                        setCapacityDrafts(prev => ({
                          ...prev,
                          [role]: { ...(prev[role] || { available: 0, note: '' }), note: e.target.value },
                        }))
                      }
                      placeholder="Shift / availability note..."
                      className="h-8 text-xs bg-white flex-1 min-w-[120px]"
                    />
                    <Button
                      size="sm"
                      disabled={isSaving}
                      onClick={() => handleSaveStaffCapacity(role)}
                      className="h-8 px-2.5 text-xs bg-[#C41E3A] hover:bg-[#A01830] text-white flex-shrink-0"
                    >
                      {isSaving ? '...' : 'Save'}
                    </Button>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Filters Container */}
      <div className="bg-white p-4 rounded-xl border border-zinc-200 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row gap-4 justify-between items-start md:items-center">
          {/* Left: Category Tabs */}
          {!categoryFilter ? (
            <div className="flex gap-1.5 flex-wrap bg-zinc-100 p-1 rounded-lg border border-zinc-200">
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={() => setFilter('all')} 
                className={`h-8 text-xs ${filter === 'all' ? 'bg-white shadow-sm font-semibold text-[#C41E3A]' : 'text-zinc-600 hover:text-zinc-950'}`}
              >
                All ({equipment.length})
              </Button>
              {CATEGORIES.map(c => {
                const count = equipment.filter(e => e.category === c.value).length;
                if (count === 0) return null;
                return (
                  <Button 
                    key={c.value} 
                    variant="ghost" 
                    size="sm" 
                    onClick={() => setFilter(c.value)} 
                    className={`h-8 text-xs ${filter === c.value ? 'bg-white shadow-sm font-semibold text-[#C41E3A]' : 'text-zinc-600 hover:text-zinc-950'}`}
                  >
                    {c.label} ({count})
                  </Button>
                );
              })}
            </div>
          ) : <div />}

          {/* Right: Search bar */}
          <div className="relative w-full md:w-72 flex-shrink-0">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
            <Input 
              placeholder="Search resource name, location..." 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 h-9 bg-zinc-50 border-zinc-200 focus:bg-white text-sm"
            />
          </div>
        </div>

        {/* Row 2: Secondary Dropdown Filters */}
        <div className="flex flex-wrap gap-2 items-center pt-3 border-t border-zinc-100">
          <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider mr-2">Filter By:</span>
          
          {/* Condition Filter */}
          <Select value={conditionFilter} onValueChange={setConditionFilter}>
            <SelectTrigger className="h-8 w-40 bg-zinc-50 border-zinc-200 text-xs"><SelectValue placeholder="All Conditions" /></SelectTrigger>
            <SelectContent className="bg-white border-zinc-200 text-xs">
              <SelectItem value="all">All Conditions</SelectItem>
              {CONDITIONS.map(c => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
            </SelectContent>
          </Select>

          {/* Location Filter */}
          <Select value={locationFilter} onValueChange={setLocationFilter}>
            <SelectTrigger className="h-8 w-48 bg-zinc-50 border-zinc-200 text-xs"><SelectValue placeholder="All Locations" /></SelectTrigger>
            <SelectContent className="bg-white border-zinc-200 text-xs">
              <SelectItem value="all">All Locations</SelectItem>
              {Array.from(new Set(equipment.map(e => e.location).filter(Boolean))).map(loc => (
                <SelectItem key={loc} value={loc!}>{loc}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Shareable Only Filter Chip */}
          <Button
            type="button"
            variant={shareableOnly ? 'default' : 'outline'}
            size="sm"
            onClick={() => setShareableOnly(prev => !prev)}
            className={`h-8 text-xs ${
              shareableOnly
                ? 'bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-600'
                : 'bg-zinc-50 border-zinc-200 text-zinc-700 hover:bg-zinc-100'
            }`}
          >
            <Share2 className="w-3.5 h-3.5 mr-1.5" />
            Shareable Only ({equipment.filter(e => e.isShareable).length})
          </Button>

          {(conditionFilter !== 'all' || locationFilter !== 'all' || searchQuery || filter !== 'all' || shareableOnly) && (
            <Button 
              variant="ghost" 
              size="sm" 
              className="h-8 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50"
              onClick={() => {
                setConditionFilter('all');
                setLocationFilter('all');
                setSearchQuery('');
                setFilter('all');
                setShareableOnly(false);
              }}
            >
              Reset Filters
            </Button>
          )}
        </div>
      </div>

      {/* Equipment Table */}
      <div className="border rounded-xl overflow-hidden shadow-sm">
        <table className="w-full">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200">
              <th className="text-left text-xs font-semibold text-gray-600 py-3 pl-4 pr-2">Resource Name</th>
              <th className="text-left text-xs font-semibold text-gray-600 py-3 px-2">Category</th>
              <th className="text-center text-xs font-semibold text-gray-600 py-3 px-2">Total</th>
              <th className="text-left text-xs font-semibold text-gray-600 py-3 px-2">Condition</th>
              <th className="text-left text-xs font-semibold text-gray-600 py-3 px-2 hidden md:table-cell">Location</th>
              {canEdit && <th className="text-right text-xs font-semibold text-gray-600 py-3 pl-2 pr-4">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={canEdit ? 6 : 5} className="text-center py-12 text-gray-400">
                  <Package className="w-10 h-10 mx-auto mb-2 opacity-30" />
                  <p>No equipment found{filter !== 'all' ? ` in "${getCategoryLabel(filter)}"` : ''}</p>
                </td>
              </tr>
            ) : filtered.map(item => {
              const status = getStockStatus(item);
              const condInfo = getConditionInfo(item.condition);
              const isEditing = editingId === item.id;

              if (isEditing) {
                // Build initial breakdown from tracker data for reference
                const editBreakdown = (editValues as Partial<DBEquipment> & {
                  breakdown?: Record<string, number>;
                }).breakdown;
                const bd = editBreakdown || {
                  good: item.goodQuantity ?? item.available ?? item.quantity,
                  fair: item.fairQuantity ?? 0,
                  needs_repair: item.underRepairQuantity ?? 0,
                  damaged: item.damagedQuantity ?? 0,
                  missing: item.unrepairableQuantity ?? 0,
                };
                const totalQty = editValues.quantity ?? item.quantity;
                const autoAvailable = (bd.good || 0) + (bd.fair || 0);

                const updateBd = (key: string, val: number) => {
                  setEditValues(p => ({
                    ...p,
                    breakdown: {
                      ...((p as Partial<DBEquipment> & { breakdown?: Record<string, number> }).breakdown || bd),
                      [key]: Math.max(0, val),
                    },
                  }));
                };

                return (
                  <tr key={item.id} className="bg-rose-50">
                    <td colSpan={canEdit ? 6 : 5} className="p-4">
                      <div className="space-y-3">
                        <p className="text-sm font-semibold text-[#C41E3A]">Editing: {item.name}</p>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                          <div><Label className="text-xs">Category</Label>
                            <Select value={editValues.category || 'physical'} onValueChange={v => setEditValues(p => ({...p, category: v}))}>
                              <SelectTrigger className="h-8 mt-1"><SelectValue /></SelectTrigger>
                              <SelectContent>{CATEGORIES.map(c => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}</SelectContent>
                            </Select>
                          </div>
                          <div><Label className="text-xs">Total Qty</Label><Input type="number" min="0" value={editValues.quantity ?? 0} onChange={e => setEditValues(p => ({...p, quantity: parseInt(e.target.value)||0}))} className="h-8 mt-1" /></div>
                          <div className="col-span-2">
                            <Label className="text-xs">Location</Label>
                            <Select value={editValues.location || ''} onValueChange={v => setEditValues(p => ({...p, location: v}))}>
                              <SelectTrigger className="h-8 mt-1"><SelectValue placeholder="Select facility..." /></SelectTrigger>
                              <SelectContent>
                                {facilities.map(f => (
                                  <SelectItem key={f.id} value={f.name}>{f.name}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>

                        {/* Condition Breakdown */}
                        <div className="bg-white rounded-lg border border-rose-100 p-3">
                          <p className="text-xs font-semibold text-gray-700 mb-2">Condition Breakdown <span className="font-normal text-gray-400">(must sum to {totalQty})</span></p>
                          <div className="grid grid-cols-5 gap-2">
                            {(['good', 'fair', 'needs_repair', 'damaged', 'missing'] as const).map(key => (
                              <div key={key}>
                                <Label className="text-[10px] capitalize text-gray-500">{key.replace('_', ' ')}</Label>
                                <Input
                                  type="number" min="0" max={totalQty}
                                  value={bd[key] || 0}
                                  onChange={e => updateBd(key, parseInt(e.target.value) || 0)}
                                  className="h-8 mt-1 text-center"
                                />
                              </div>
                            ))}
                          </div>
                          <p className="text-[10px] text-green-700 mt-2 font-medium">
                            ✓ Available for requests: {autoAvailable} units (Good + Fair only)
                          </p>
                          {(bd.good||0)+(bd.fair||0)+(bd.needs_repair||0)+(bd.damaged||0)+(bd.missing||0) !== totalQty && (
                            <p className="text-[10px] text-red-500 mt-1">⚠ Breakdown total doesn't match Total Qty</p>
                          )}
                        </div>

                        <div className="flex items-center justify-between rounded-lg border border-rose-100 bg-white px-3 py-2">
                          <div>
                            <Label className="text-xs font-semibold text-gray-800">Shareable — Approver-Gated</Label>
                            <p className="text-[10px] text-gray-500">Allow other offices to request this item (requires owner approval)</p>
                          </div>
                          <Switch
                            checked={Boolean(editValues.isShareable)}
                            onCheckedChange={checked => setEditValues(p => ({ ...p, isShareable: checked }))}
                          />
                        </div>

                        <div className="flex gap-2 pt-1">
                          <Button size="sm" onClick={() => handleSave(item.id)} className="bg-[#C41E3A] hover:bg-[#A01830]"><Save className="w-3.5 h-3.5 mr-1" />Save</Button>
                          <Button size="sm" variant="outline" onClick={() => setEditingId(null)}><X className="w-3.5 h-3.5 mr-1" />Cancel</Button>
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              }

              return (
                <tr key={item.id} className={`hover:bg-gray-50 transition-colors ${item.available === 0 ? 'bg-red-50/40' : ''}`}>
                  <td className="py-3 pl-4 pr-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium text-gray-800">{item.name}</span>
                      <span className={`w-2 h-2 rounded-full flex-shrink-0 ${status.color}`} title={status.label} />
                      {item.isShareable && (
                        <Badge className="bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] px-1.5 py-0">
                          <Share2 className="w-2.5 h-2.5 mr-1" />Shareable
                        </Badge>
                      )}
                    </div>
                    {item.notes && <p className="text-xs text-gray-400 mt-0.5 truncate max-w-[180px]">{item.notes}</p>}
                  </td>
                  <td className="py-3 px-2">
                    <Badge variant="outline" className="text-xs">{getCategoryLabel(item.category)}</Badge>
                  </td>
                  <td className="py-3 px-2 text-sm text-center">
                    <div className="font-semibold text-gray-800">{item.quantity}</div>
                    {(() => {
                      const itemRequests = equipmentRequests.filter(req => req.resourceId === item.id);
                      const damagedCount = itemRequests.filter(req => req.status === 'returned_damaged').length;
                      const overdueRequests = itemRequests.filter(isOverdueEquipmentRequest);
                      const overdueCount = overdueRequests.reduce((sum, req) => sum + req.quantityRequested, 0);
                      
                      if (damagedCount === 0 && overdueCount === 0) return null;

                      return (
                        <div className="text-[10px] text-gray-500 mt-1 flex flex-col items-center gap-0.5 whitespace-nowrap">
                          {damagedCount > 0 && (
                            <span 
                              className="text-red-600 font-medium cursor-pointer hover:underline"
                              onClick={(e) => { e.stopPropagation(); setTraceItem(item); setTraceType('damaged'); }}
                            >
                              ⚠️ {damagedCount} Damaged
                            </span>
                          )}
                          {overdueCount > 0 && (
                            <span 
                              className="text-orange-600 font-medium cursor-pointer hover:underline"
                              onClick={(e) => { e.stopPropagation(); setTraceItem(item); setTraceType('overdue'); }}
                            >
                              ⏳ {overdueCount} Overdue
                            </span>
                          )}
                        </div>
                      );
                    })()}
                  </td>
                  <td className="py-3 px-2">
                    {(() => {
                      const itemReqs = equipmentRequests.filter(req => req.resourceId === item.id);
                      const damagedCount = itemReqs.filter(req => req.status === 'returned_damaged').reduce((s, r) => s + r.quantityRequested, 0);
                      const overdueCount = itemReqs.filter(isOverdueEquipmentRequest).reduce((s, r) => s + r.quantityRequested, 0);
                      const problemCount = damagedCount + overdueCount;
                      const goodCount = Math.max(0, item.quantity - problemCount);

                      if (problemCount === 0) {
                        return <Badge className={`${condInfo.color} text-white text-xs`}>{condInfo.label}</Badge>;
                      }

                      return (
                        <div className="flex flex-col gap-0.5">
                          {goodCount > 0 && <Badge className="bg-green-600 text-white text-[10px] px-1.5 py-0.5 w-fit">{goodCount} Good</Badge>}
                          {damagedCount > 0 && (
                            <Badge
                              className="bg-red-600 text-white text-[10px] px-1.5 py-0.5 w-fit cursor-pointer hover:bg-red-700"
                              onClick={(e) => { e.stopPropagation(); setTraceItem(item); setTraceType('damaged'); }}
                            >
                              {damagedCount} Damaged
                            </Badge>
                          )}
                          {overdueCount > 0 && (
                            <Badge
                              className="bg-orange-500 text-white text-[10px] px-1.5 py-0.5 w-fit cursor-pointer hover:bg-orange-600"
                              onClick={(e) => { e.stopPropagation(); setTraceItem(item); setTraceType('overdue'); }}
                            >
                              {overdueCount} Overdue
                            </Badge>
                          )}
                        </div>
                      );
                    })()}
                  </td>
                  <td className="py-3 px-2 text-xs text-gray-500 hidden md:table-cell">{item.location || '—'}</td>
                  {canEdit && (
                    <td className="py-3 pl-2 pr-4 text-right">
                      {!canEditItem(item) ? (
                        <div className="flex justify-end">
                          {isICTHead ? (
                            <Badge variant="outline" className="text-[10px] text-gray-600 bg-gray-100 border-gray-300 whitespace-nowrap">
                              <Lock className="w-3 h-3 mr-1" />Managed by GBMO
                            </Badge>
                          ) : isGBMO ? (
                            <Badge variant="outline" className="text-[10px] text-blue-700 bg-blue-50 border-blue-200 whitespace-nowrap">
                              <Lock className="w-3 h-3 mr-1" />Managed by ICT Office (View Only)
                            </Badge>
                          ) : (
                            <span className="text-xs text-gray-400">View Only</span>
                          )}
                        </div>
                      ) : (
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="sm" onClick={() => {
                          setEditingId(item.id);
                          setEditValues({
                            category: item.category,
                            quantity: item.quantity,
                            available: item.available,
                            condition: item.condition,
                            location: item.location || '',
                            notes: item.notes || '',
                            isShareable: Boolean(item.isShareable),
                            breakdown: {
                              good: item.goodQuantity ?? item.available ?? item.quantity,
                              fair: item.fairQuantity ?? 0,
                              needs_repair: item.underRepairQuantity ?? 0,
                              damaged: item.damagedQuantity ?? 0,
                              missing: item.unrepairableQuantity ?? 0,
                            },
                          } as Partial<DBEquipment> & { breakdown: Record<string, number> });
                        }} className="h-7 px-2 text-[#C41E3A] hover:bg-rose-50"><Edit2 className="w-3.5 h-3.5" /></Button>
                        {canDeleteItem(item) && (
                          <Button variant="ghost" size="sm" onClick={() => handleDelete(item.id, item.name)} className="h-7 px-2 text-red-400 hover:bg-red-50"><Trash2 className="w-3.5 h-3.5" /></Button>
                        )}
                      </div>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Traceability Dialog */}
      {traceItem && (
        <Dialog open={!!traceItem} onOpenChange={open => !open && setTraceItem(null)}>
          <DialogContent className="sm:max-w-[480px] bg-white">
            <DialogHeader>
              <DialogTitle className="text-[#C41E3A] flex items-center gap-2">
                <span>Accountability Trace: {traceItem.name}</span>
              </DialogTitle>
              <DialogDescription>
                Showing users associated with {traceType === 'damaged' ? 'damaged' : 'missing (overdue)'} units of this resource.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 my-2 max-h-[350px] overflow-y-auto pr-1">
              {(() => {
                const itemRequests = equipmentRequests.filter(req => req.resourceId === traceItem.id);
                const matched = itemRequests.filter(req => {
                  if (traceType === 'damaged') {
                    return req.status === 'returned_damaged';
                  } else {
                    return isOverdueEquipmentRequest(req);
                  }
                });

                if (matched.length === 0) {
                  return <div className="text-center py-6 text-gray-400">No active trace logs found.</div>;
                }

                return matched.map(req => (
                  <div key={req.id} className="p-3 border rounded-lg bg-zinc-50 space-y-1 text-xs text-zinc-600">
                    <div className="flex justify-between font-semibold text-zinc-950">
                      <span>User: {req.reservation?.user?.name || 'Unknown'}</span>
                      <span className="text-rose-600">Qty: {req.quantityRequested}</span>
                    </div>
                    <div className="text-zinc-500">Email: {req.reservation?.user?.email || '—'}</div>
                    <div className="text-zinc-500">Event: {req.reservation?.purpose || '—'}</div>
                    <div className="text-zinc-500">Facility: {req.reservation?.facility?.name || '—'}</div>
                    <div className="text-zinc-500">
                      Timeframe: {new Date(req.reservation?.timeStart).toLocaleDateString()} - {new Date(req.reservation?.timeEnd).toLocaleDateString()}
                    </div>
                    <div className="pt-2 mt-2 border-t space-y-2.5">
                      <span className="text-[9px] text-zinc-400">ID: {req.id}</span>

                      {(() => {
                        const total = req.quantityRequested;
                        const split = splitQtys[req.id] || {};
                        const setSplit = (key: string, val: number) =>
                          setSplitQtys(prev => ({ ...prev, [req.id]: { ...(prev[req.id] || {}), [key]: Math.max(0, val) } }));

                        const damagedOptions = [
                          { key: 'returned_good',  label: '✓ Returned & OK',   cls: 'text-green-700 font-semibold', condKey: undefined },
                          { key: 'repair_needed',  label: '🔧 Needs Repair',   cls: 'text-orange-600', condKey: 'needs_repair' },
                          { key: 'beyond_repair',  label: '✖ Beyond Repair',   cls: 'text-red-700',    condKey: 'beyond_repair' },
                        ];
                        const overdueOptions = [
                          { key: 'returned_good',      label: '✓ Returned (Resolved)',  cls: 'text-green-700 font-semibold', condKey: undefined },
                          { key: 'confirmed_missing',  label: '⚠ Confirmed Missing',    cls: 'text-orange-600', condKey: 'missing' },
                          { key: 'untraceable',        label: '🚫 Untraceable',          cls: 'text-gray-600',   condKey: 'untraceable' },
                        ];
                        const opts = traceType === 'damaged' ? damagedOptions : overdueOptions;
                        const currentSum = opts.reduce((s, o) => s + (split[o.key] || 0), 0);
                        const isValid = currentSum === total;
                        const heading = traceType === 'damaged' ? 'Resolve damage as:' : 'Resolve overdue as:';

                        return (
                          <div>
                            <p className="text-[10px] font-semibold text-zinc-500 mb-2 uppercase tracking-wide">{heading}</p>
                            <div className="space-y-1.5">
                              {opts.map(opt => (
                                <div key={opt.key} className="flex items-center gap-2">
                                  <span className={`text-[11px] w-36 flex-shrink-0 ${opt.cls}`}>{opt.label}</span>
                                  <Input
                                    type="number" min="0" max={total}
                                    value={split[opt.key] ?? 0}
                                    onChange={e => setSplit(opt.key, parseInt(e.target.value) || 0)}
                                    className="h-6 w-16 text-center text-xs px-1"
                                  />
                                  <span className="text-[10px] text-zinc-400">/ {total}</span>
                                </div>
                              ))}
                            </div>
                            <div className="flex items-center justify-between mt-2">
                              <span className={`text-[10px] font-medium ${isValid ? 'text-green-600' : 'text-red-500'}`}>
                                {isValid ? `✓ Sum: ${currentSum}/${total}` : `Sum: ${currentSum}/${total} — must equal ${total}`}
                              </span>
                              <Button
                                size="sm"
                                disabled={!isValid}
                                className="h-6 text-[10px] bg-[#C41E3A] hover:bg-[#A01830] text-white px-3 disabled:opacity-40"
                                onClick={() => handleSplitSubmit(req.id, total, opts)}
                              >
                                Apply
                              </Button>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                ));
              })()}
            </div>
            <DialogFooter>
              <Button onClick={() => setTraceItem(null)} className="bg-zinc-950 hover:bg-zinc-800 text-white">Close Trace</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
