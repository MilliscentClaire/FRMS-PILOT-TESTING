import { fetchWithAuth, apiFetch } from '../lib/apiClient';
import {
  parseFacilityAmenities,
  serializeFacilityAmenities,
  type FacilityAmenity,
} from '../lib/amenityUtils';
import {
  MAX_FACILITY_IMAGES,
  parseFacilityImages,
  serializeFacilityImages,
} from '../lib/facilityImageUtils';
import { PageHeader } from './PageHeader';
import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Badge } from './ui/badge';
import { Switch } from './ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs';
import {
  Building2, Plus, Edit2, Trash2, Search, TrendingUp, Users, Clock, CheckCircle,
  XCircle, BarChart3, AlertTriangle, ToggleLeft, ToggleRight, RefreshCw
} from 'lucide-react';
import { toast } from 'sonner';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip,
  ResponsiveContainer, PieChart, Pie, Cell, Legend
} from 'recharts';
import type { User } from '../App';

// ── Types ────────────────────────────────────────────────────────────────
interface Facility {
  id: string;
  name: string;
  type: string;
  capacity: number;
  isAvailable: boolean;
  facilityStatus?: string;
  rentalFee?: number;
  description?: string;
  amenities?: string;
  imageUrl?: string;
  socialMediaUrl?: string;
  createdAt: string;
}

interface FacilityStat {
  facilityId: string;
  facilityName: string;
  facilityType: string;
  isAvailable: boolean;
  capacity: number;
  totalBookings: number;
  approvedBookings: number;
  rejectedBookings: number;
  pendingBookings: number;
  totalBookedHours: number;
  approvalRate: number;
}

interface MonthlyData {
  month: string;
  bookings: number;
  approved: number;
}

interface AnalyticsData {
  facilityStats: FacilityStat[];
  monthlyData: MonthlyData[];
  summary: {
    totalFacilities: number;
    activeFacilities: number;
    totalBookings: number;
    totalBookedHours: number;
  };
}

interface FacilityManagementProps {
  currentUser: User;
}

// ── Constants ────────────────────────────────────────────────────────────
const FACILITY_TYPES = [
  { value: 'sports', label: 'Sports Facilities' },
  { value: 'court', label: 'Covered Courts' },
  { value: 'events', label: 'Event Spaces' },
  { value: 'academic', label: 'Academic Spaces' },
  { value: 'classroom', label: 'Classroom' },
  { value: 'lobby', label: 'Lobby' },
  { value: 'grounds', label: 'Grounds/Outdoor' },
];

const TYPE_COLORS: Record<string, string> = {
  sports: 'bg-blue-500/10 text-blue-700 border-blue-200',
  court: 'bg-indigo-500/10 text-indigo-700 border-indigo-200',
  events: 'bg-purple-500/10 text-purple-700 border-purple-200',
  academic: 'bg-emerald-500/10 text-emerald-700 border-emerald-200',
  classroom: 'bg-cyan-500/10 text-cyan-700 border-cyan-200',
  lobby: 'bg-amber-500/10 text-amber-700 border-amber-200',
  grounds: 'bg-teal-500/10 text-teal-700 border-teal-200',
};

const CHART_COLORS = ['#e11d48', '#8b5cf6', '#0ea5e9', '#10b981', '#f59e0b', '#6366f1'];

// ── Component ────────────────────────────────────────────────────────────
export function FacilityManagement({ currentUser }: FacilityManagementProps) {
  // Data state
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);

  // UI state
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [activeTab, setActiveTab] = useState('facilities');

  // Dialog state
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [selectedFacility, setSelectedFacility] = useState<Facility | null>(null);

  // Form state
  const [formData, setFormData] = useState({ name: '', type: 'sports', capacity: 0, rentalFee: 0, facilityStatus: 'available', description: '', amenities: '', imageUrl: '', socialMediaUrl: '' });
  const [amenityItems, setAmenityItems] = useState<FacilityAmenity[]>([]);
  const [newAmenityInput, setNewAmenityInput] = useState('');
  const [existingImages, setExistingImages] = useState<string[]>([]);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [pendingPreviews, setPendingPreviews] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (pendingFiles.length === 0) {
      setPendingPreviews([]);
      return;
    }
    const urls = pendingFiles.map((file) => URL.createObjectURL(file));
    setPendingPreviews(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [pendingFiles]);

  const handleSelectImageFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const incoming = Array.from(files);
    const remainingSlots = MAX_FACILITY_IMAGES - existingImages.length - pendingFiles.length;
    if (remainingSlots <= 0) {
      toast.info(`Maximum of ${MAX_FACILITY_IMAGES} images per facility reached.`);
      return;
    }
    const valid: File[] = [];
    for (const file of incoming.slice(0, remainingSlots)) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        toast.error(`"${file.name}" skipped: choose JPG, PNG, or WebP`);
        continue;
      }
      if (file.size > 5 * 1024 * 1024) {
        toast.error(`"${file.name}" skipped: must be 5 MB or smaller`);
        continue;
      }
      valid.push(file);
    }
    if (incoming.length > remainingSlots) {
      toast.info(`Only ${remainingSlots} more image(s) can be added (max ${MAX_FACILITY_IMAGES}).`);
    }
    if (valid.length > 0) {
      setPendingFiles((prev) => [...prev, ...valid]);
    }
  };

  const uploadFacilityImage = async () => {
    const uploadedUrls: string[] = [];
    for (const file of pendingFiles) {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not read image'));
        reader.onerror = () => reject(new Error('Could not read image'));
        reader.readAsDataURL(file);
      });
      const response = await apiFetch('/api/facility-images', {
        method: 'POST',
        body: { dataUrl },
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Image upload failed');
      uploadedUrls.push(result.imageUrl as string);
    }
    return serializeFacilityImages([...existingImages, ...uploadedUrls]);
  };

  const renderImagesEditor = (inputId: string, isEditMode: boolean) => {
    const totalCount = existingImages.length + pendingFiles.length;
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={inputId}>Facility Images</Label>
          <span className="text-[11px] text-gray-500">
            {totalCount} / {MAX_FACILITY_IMAGES} photos
          </span>
        </div>
        <Input
          id={inputId}
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp"
          disabled={totalCount >= MAX_FACILITY_IMAGES}
          onChange={(e) => {
            handleSelectImageFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <p className="text-xs text-gray-500">
          JPG, PNG, or WebP; max 5 MB each (up to {MAX_FACILITY_IMAGES} photos).
          {isEditMode ? ' Leave empty to keep current images.' : ''}
        </p>
        {totalCount > 0 && (
          <div className="grid grid-cols-3 gap-2 pt-1">
            {existingImages.map((url, idx) => (
              <div key={`existing-${idx}-${url}`} className="relative group rounded-md overflow-hidden border bg-gray-50 h-20">
                <img src={url} alt={`Facility photo ${idx + 1}`} className="w-full h-full object-cover" />
                {idx === 0 ? (
                  <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-white text-[10px] font-medium">
                    Cover
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      setExistingImages((prev) => [
                        prev[idx],
                        ...prev.filter((_, i) => i !== idx),
                      ])
                    }
                    className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/70 hover:bg-black/90 text-white text-[10px] font-medium cursor-pointer"
                  >
                    Set Cover
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setExistingImages((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label="Remove image"
                  className="absolute top-1 right-1 w-5 h-5 rounded-full bg-red-600/90 hover:bg-red-700 text-white text-xs flex items-center justify-center cursor-pointer"
                >
                  ×
                </button>
              </div>
            ))}
            {pendingPreviews.map((url, idx) => (
              <div key={`pending-${idx}`} className="relative group rounded-md overflow-hidden border border-blue-300 bg-blue-50 h-20">
                <img src={url} alt={`New photo ${idx + 1}`} className="w-full h-full object-cover" />
                <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-blue-600 text-white text-[10px] font-medium">
                  {existingImages.length === 0 && idx === 0 ? 'Cover • New' : 'New'}
                </span>
                <button
                  type="button"
                  onClick={() => setPendingFiles((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label="Remove pending image"
                  className="absolute top-1 right-1 w-5 h-5 rounded-full bg-red-600/90 hover:bg-red-700 text-white text-xs flex items-center justify-center cursor-pointer"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  // ── Data Loading ─────────────────────────────────────────────────────
  const fetchFacilities = async () => {
    try {
      const res = await fetchWithAuth('/api/facilities');
      const data = await res.json();
      if (Array.isArray(data)) setFacilities(data);
    } catch (err) {
      console.error('Failed to load facilities', err);
      toast.error('Failed to load facilities');
    } finally {
      setLoading(false);
    }
  };

  const fetchAnalytics = async () => {
    try {
      const res = await fetchWithAuth('/api/facilities/analytics');
      if (res.ok) {
        const data = await res.json();
        setAnalytics(data);
      }
    } catch (err) {
      console.error('Failed to load analytics', err);
    } finally {
      setAnalyticsLoading(false);
    }
  };

  useEffect(() => {
    fetchFacilities();
    fetchAnalytics();
  }, []);

  // ── Filtering ────────────────────────────────────────────────────────
  const filteredFacilities = facilities.filter(f => {
    const matchesSearch = f.name.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = typeFilter === 'all' || f.type === typeFilter;
    const matchesStatus = statusFilter === 'all'
      || (statusFilter === 'active' && f.isAvailable)
      || (statusFilter === 'inactive' && !f.isAvailable);
    return matchesSearch && matchesType && matchesStatus;
  });

  // ── CRUD Handlers ────────────────────────────────────────────────────
  const handleAdd = async () => {
    if (!formData.name.trim()) {
      toast.error('Facility name is required');
      return;
    }
    setSaving(true);
    try {
      const imageUrl = await uploadFacilityImage();
      const res = await apiFetch('/api/facilities', {
        method: 'POST',
        body: {
          name: formData.name.trim(),
          type: formData.type,
          capacity: Number(formData.capacity) || 0,
          rentalFee: Number(formData.rentalFee) || 0,
          facilityStatus: formData.facilityStatus || 'available',
          description: formData.description,
          amenities: serializeFacilityAmenities(amenityItems),
          imageUrl,
          socialMediaUrl: formData.socialMediaUrl,
        },
      });
      if (res.ok) {
        toast.success('Facility created successfully');
        setIsAddOpen(false);
        setFormData({ name: '', type: 'sports', capacity: 0, rentalFee: 0, facilityStatus: 'available', description: '', amenities: '', imageUrl: '', socialMediaUrl: '' });
        setAmenityItems([]);
        setNewAmenityInput('');
        setExistingImages([]);
        setPendingFiles([]);
        await fetchFacilities();
        await fetchAnalytics();
      } else {
        const err = await res.json();
        toast.error(err.error || 'Failed to create facility');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create facility');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = async () => {
    if (!selectedFacility) return;
    if (!formData.name.trim()) {
      toast.error('Facility name is required');
      return;
    }
    setSaving(true);
    try {
      const imageUrl = await uploadFacilityImage();
      const res = await apiFetch('/api/facilities', {
        method: 'PATCH',
        body: {
          id: selectedFacility.id,
          name: formData.name.trim(),
          type: formData.type,
          capacity: Number(formData.capacity) || 0,
          rentalFee: Number(formData.rentalFee) || 0,
          facilityStatus: formData.facilityStatus || 'available',
          description: formData.description,
          amenities: serializeFacilityAmenities(amenityItems),
          imageUrl,
          socialMediaUrl: formData.socialMediaUrl,
        },
      });
      if (res.ok) {
        toast.success('Facility updated successfully');
        setIsEditOpen(false);
        setSelectedFacility(null);
        setAmenityItems([]);
        setNewAmenityInput('');
        setExistingImages([]);
        setPendingFiles([]);
        await fetchFacilities();
        await fetchAnalytics();
      } else {
        const err = await res.json();
        toast.error(err.error || 'Failed to update facility');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update facility');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAvailability = async (facility: Facility, nextStatus?: string) => {
    const resolved = nextStatus || (facility.isAvailable ? 'unavailable' : 'available');
    try {
      const res = await apiFetch('/api/facilities', {
        method: 'PATCH',
        body: { id: facility.id, facilityStatus: resolved, isAvailable: resolved === 'available' },
      });
      if (res.ok) {
        toast.success(`${facility.name} marked as ${resolved.replace('_', '-')}`);
        await fetchFacilities();
        await fetchAnalytics();
      } else {
        const err = await res.json();
        toast.error(err.error || 'Failed to update facility');
      }
    } catch (err) {
      toast.error('Failed to update facility status');
    }
  };

  const handleDelete = async () => {
    if (!selectedFacility) return;
    setSaving(true);
    try {
      const res = await apiFetch('/api/facilities', {
        method: 'DELETE',
        body: { id: selectedFacility.id, hard: true },
      });
      if (res.ok) {
        toast.success('Facility permanently deleted');
        setIsDeleteOpen(false);
        setSelectedFacility(null);
        await fetchFacilities();
        await fetchAnalytics();
      } else {
        const err = await res.json();
        // If conflict (has reservations), offer soft-delete instead
        if (res.status === 409) {
          toast.error(`Cannot permanently delete — ${err.reservationCount} reservation(s) linked. Deactivating instead.`);
          await handleToggleAvailability(selectedFacility);
          setIsDeleteOpen(false);
          setSelectedFacility(null);
        } else {
          toast.error(err.error || 'Failed to delete facility');
        }
      }
    } catch (err) {
      toast.error('Failed to delete facility');
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (facility: Facility) => {
    setSelectedFacility(facility);
    setFormData({
      name: facility.name,
      type: facility.type,
      capacity: facility.capacity,
      rentalFee: Number(facility.rentalFee) || 0,
      facilityStatus: facility.facilityStatus || (facility.isAvailable ? 'available' : 'unavailable'),
      description: facility.description || '',
      amenities: facility.amenities || '',
      imageUrl: facility.imageUrl || '',
      socialMediaUrl: facility.socialMediaUrl || '',
    });
    setAmenityItems(parseFacilityAmenities(facility.amenities));
    setNewAmenityInput('');
    setExistingImages(parseFacilityImages(facility.imageUrl));
    setPendingFiles([]);
    setIsEditOpen(true);
  };

  const addAmenityItem = (rawName: string) => {
    const trimmed = rawName.trim();
    if (!trimmed) return;
    setAmenityItems((prev) => {
      if (prev.some((a) => a.name.toLowerCase() === trimmed.toLowerCase())) {
        toast.info(`"${trimmed}" is already in the amenities list`);
        return prev;
      }
      return [...prev, { name: trimmed, available: true }];
    });
    setNewAmenityInput('');
  };

  const toggleAmenityAvailability = (idx: number) => {
    setAmenityItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, available: !item.available } : item)),
    );
  };

  const removeAmenityItem = (idx: number) => {
    setAmenityItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const renderAmenitiesEditor = (inputId: string) => {
    return (
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={inputId}>Amenities</Label>
          <span className="text-[11px] text-gray-500">
            Click status badge to toggle Available / Unavailable
          </span>
        </div>

        <div className="flex gap-2">
          <Input
            id={inputId}
            placeholder="Add an amenity (e.g. Projector, Air Conditioning)"
            value={newAmenityInput}
            onChange={(e) => setNewAmenityInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addAmenityItem(newAmenityInput);
              }
            }}
          />
          <Button
            type="button"
            variant="outline"
            onClick={() => addAmenityItem(newAmenityInput)}
            disabled={!newAmenityInput.trim()}
            className="shrink-0"
          >
            <Plus className="w-4 h-4 mr-1" />
            Add
          </Button>
        </div>

        {amenityItems.length > 0 ? (
          <div className="space-y-1.5 max-h-40 overflow-y-auto rounded-lg border bg-gray-50 p-2">
            {amenityItems.map((item, idx) => (
              <div
                key={`${item.name}-${idx}`}
                className="flex items-center justify-between gap-2 rounded-md bg-white border px-2.5 py-1.5 text-xs"
              >
                <span
                  className={`font-medium truncate ${
                    item.available ? 'text-gray-800' : 'text-gray-400 line-through'
                  }`}
                >
                  {item.name}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => toggleAmenityAvailability(idx)}
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border transition-colors ${
                      item.available
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                        : 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                    }`}
                  >
                    {item.available ? 'Available' : 'Unavailable'}
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${item.name}`}
                    onClick={() => removeAmenityItem(idx)}
                    className="p-0.5 text-gray-400 hover:text-red-600 rounded"
                  >
                    <XCircle className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-gray-400">No amenities added yet.</p>
        )}
      </div>
    );
  };

  const openDelete = (facility: Facility) => {
    setSelectedFacility(facility);
    setIsDeleteOpen(true);
  };

  // ── Analytics chart data ─────────────────────────────────────────────
  const typeDistribution = FACILITY_TYPES.map(t => ({
    name: t.label,
    value: facilities.filter(f => f.type === t.value).length,
  })).filter(d => d.value > 0);

  // ── Render ───────────────────────────────────────────────────────────
  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <PageHeader
          title={
            <span className="inline-flex items-center gap-2">
              <Building2 className="w-5 h-5 sm:w-6 sm:h-6 text-[#C41E3A] shrink-0" />
              Facility Management
            </span>
          }
          subtitle="Manage all campus facilities, availability, and view utilization analytics."
        />
        <Button
          onClick={() => {
            setFormData({ name: '', type: 'sports', capacity: 0, rentalFee: 0, facilityStatus: 'available', description: '', amenities: '', imageUrl: '', socialMediaUrl: '' });
            setAmenityItems([]);
            setNewAmenityInput('');
            setExistingImages([]);
            setPendingFiles([]);
            setIsAddOpen(true);
          }}
          className="bg-rose-600 hover:bg-rose-700 text-white shadow-md"
        >
          <Plus className="w-4 h-4 mr-2" />
          Add Facility
        </Button>
      </div>

      {/* Tabs: Facilities | Analytics */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="bg-white border shadow-sm">
          <TabsTrigger value="facilities" className="data-[state=active]:bg-rose-50 data-[state=active]:text-rose-700">
            <Building2 className="w-4 h-4 mr-2" />
            Facilities
          </TabsTrigger>
          <TabsTrigger value="analytics" className="data-[state=active]:bg-rose-50 data-[state=active]:text-rose-700">
            <BarChart3 className="w-4 h-4 mr-2" />
            Analytics
          </TabsTrigger>
        </TabsList>

        {/* ═══════════ FACILITIES TAB ═══════════ */}
        <TabsContent value="facilities" className="mt-4 space-y-4">
          {/* Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="border-l-4 border-l-rose-500">
              <CardContent className="pt-4 pb-3 px-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Total Facilities</p>
                    <p className="text-2xl font-bold text-gray-900 mt-1">{facilities.length}</p>
                  </div>
                  <Building2 className="w-8 h-8 text-rose-400" />
                </div>
              </CardContent>
            </Card>
            <Card className="border-l-4 border-l-green-500">
              <CardContent className="pt-4 pb-3 px-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Active</p>
                    <p className="text-2xl font-bold text-green-700 mt-1">{facilities.filter(f => f.isAvailable).length}</p>
                  </div>
                  <CheckCircle className="w-8 h-8 text-green-400" />
                </div>
              </CardContent>
            </Card>
            <Card className="border-l-4 border-l-amber-500">
              <CardContent className="pt-4 pb-3 px-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Inactive</p>
                    <p className="text-2xl font-bold text-amber-700 mt-1">{facilities.filter(f => !f.isAvailable).length}</p>
                  </div>
                  <XCircle className="w-8 h-8 text-amber-400" />
                </div>
              </CardContent>
            </Card>
            <Card className="border-l-4 border-l-blue-500">
              <CardContent className="pt-4 pb-3 px-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Total Capacity</p>
                    <p className="text-2xl font-bold text-blue-700 mt-1">{facilities.reduce((sum, f) => sum + f.capacity, 0).toLocaleString()}</p>
                  </div>
                  <Users className="w-8 h-8 text-blue-400" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Filters */}
          <Card>
            <CardContent className="py-3 px-4">
              <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <Input
                    placeholder="Search facilities..."
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    className="pl-9"
                  />
                </div>
                <Select value={typeFilter} onValueChange={setTypeFilter}>
                  <SelectTrigger className="w-[180px]">
                    <SelectValue placeholder="All Types" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Types</SelectItem>
                    {FACILITY_TYPES.map(t => (
                      <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-[160px]">
                    <SelectValue placeholder="All Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                  </SelectContent>
                </Select>
                <Button variant="outline" size="sm" onClick={() => { fetchFacilities(); fetchAnalytics(); }}>
                  <RefreshCw className="w-4 h-4" />
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Facilities Table */}
          <Card>
            <CardContent className="p-0">
              {loading ? (
                <div className="flex items-center justify-center py-16 text-gray-400">
                  <RefreshCw className="w-5 h-5 animate-spin mr-2" />
                  Loading facilities...
                </div>
              ) : filteredFacilities.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-gray-400">
                  <Building2 className="w-10 h-10 mb-2" />
                  <p className="font-medium">No facilities found</p>
                  <p className="text-sm">Try adjusting your search or filters.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b bg-gray-50/80">
                        <th className="text-left py-3 px-4 font-semibold text-xs uppercase tracking-wider text-gray-500">Name</th>
                        <th className="text-left py-3 px-4 font-semibold text-xs uppercase tracking-wider text-gray-500">Type</th>
                        <th className="text-center py-3 px-4 font-semibold text-xs uppercase tracking-wider text-gray-500">Capacity</th>
                        <th className="text-center py-3 px-4 font-semibold text-xs uppercase tracking-wider text-gray-500">External Fee</th>
                        <th className="text-center py-3 px-4 font-semibold text-xs uppercase tracking-wider text-gray-500">Operational Status</th>
                        <th className="text-right py-3 px-4 font-semibold text-xs uppercase tracking-wider text-gray-500">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {filteredFacilities.map(facility => {
                        const effStatus = facility.facilityStatus || (facility.isAvailable ? 'available' : 'unavailable');
                        return (
                        <tr key={facility.id} className="hover:bg-gray-50/60 transition-colors">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${effStatus === 'available' ? 'bg-rose-50 text-rose-600' : 'bg-gray-100 text-gray-400'}`}>
                                <Building2 className="w-4 h-4" />
                              </div>
                              <div>
                                <p className="font-semibold text-gray-900 text-sm">{facility.name}</p>
                                <p className="text-xs text-gray-400">ID: {facility.id.substring(0, 8)}...</p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <Badge variant="outline" className={`text-xs ${TYPE_COLORS[facility.type] || 'bg-gray-100 text-gray-600'}`}>
                              {FACILITY_TYPES.find(t => t.value === facility.type)?.label || facility.type}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className="font-semibold text-gray-700">{facility.capacity.toLocaleString()}</span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className="text-sm font-medium text-gray-700">
                              ₱{(Number(facility.rentalFee) || 0).toLocaleString()}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <div className="flex items-center justify-center gap-2">
                              <Badge className={
                                effStatus === 'available'
                                  ? 'bg-green-100 text-green-700 border-green-200 hover:bg-green-100'
                                  : effStatus === 'non_functional'
                                    ? 'bg-red-100 text-red-700 border-red-200 hover:bg-red-100'
                                    : 'bg-amber-100 text-amber-800 border-amber-200 hover:bg-amber-100'
                              }>
                                {effStatus === 'available' ? 'Available' : effStatus === 'non_functional' ? 'Non-Functional' : 'Unavailable'}
                              </Badge>
                              <Select value={effStatus} onValueChange={(v) => handleToggleAvailability(facility, v)}>
                                <SelectTrigger className="h-7 w-[125px] text-[11px]">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="available">Available</SelectItem>
                                  <SelectItem value="unavailable">Unavailable</SelectItem>
                                  <SelectItem value="non_functional">Non-Functional</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Button variant="ghost" size="sm" onClick={() => openEdit(facility)} className="text-blue-600 hover:text-blue-800 hover:bg-blue-50">
                                <Edit2 className="w-4 h-4" />
                              </Button>
                              <Button variant="ghost" size="sm" onClick={() => openDelete(facility)} className="text-red-500 hover:text-red-700 hover:bg-red-50">
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
          <p className="text-xs text-gray-400 text-right">
            Showing {filteredFacilities.length} of {facilities.length} facilities
          </p>
        </TabsContent>

        {/* ═══════════ ANALYTICS TAB ═══════════ */}
        <TabsContent value="analytics" className="mt-4 space-y-6">
          {analyticsLoading ? (
            <div className="flex items-center justify-center py-16 text-gray-400">
              <RefreshCw className="w-5 h-5 animate-spin mr-2" />
              Loading analytics...
            </div>
          ) : analytics ? (
            <>
              {/* Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className="bg-gradient-to-br from-rose-50 to-white border-rose-100">
                  <CardContent className="pt-4 pb-3 px-4">
                    <p className="text-xs font-semibold text-rose-500 uppercase tracking-wider">Total Facilities</p>
                    <p className="text-3xl font-bold text-gray-900 mt-1">{analytics.summary.totalFacilities}</p>
                  </CardContent>
                </Card>
                <Card className="bg-gradient-to-br from-green-50 to-white border-green-100">
                  <CardContent className="pt-4 pb-3 px-4">
                    <p className="text-xs font-semibold text-green-600 uppercase tracking-wider">Active Facilities</p>
                    <p className="text-3xl font-bold text-gray-900 mt-1">{analytics.summary.activeFacilities}</p>
                  </CardContent>
                </Card>
                <Card className="bg-gradient-to-br from-blue-50 to-white border-blue-100">
                  <CardContent className="pt-4 pb-3 px-4">
                    <p className="text-xs font-semibold text-blue-600 uppercase tracking-wider">Total Bookings</p>
                    <p className="text-3xl font-bold text-gray-900 mt-1">{analytics.summary.totalBookings}</p>
                  </CardContent>
                </Card>
                <Card className="bg-gradient-to-br from-purple-50 to-white border-purple-100">
                  <CardContent className="pt-4 pb-3 px-4">
                    <p className="text-xs font-semibold text-purple-600 uppercase tracking-wider">Total Booked Hours</p>
                    <p className="text-3xl font-bold text-gray-900 mt-1">{analytics.summary.totalBookedHours.toLocaleString()}</p>
                  </CardContent>
                </Card>
              </div>

              {/* Charts Row */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Bookings Per Facility */}
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-rose-500" />
                      Bookings Per Facility
                    </CardTitle>
                    <CardDescription>Total bookings count by facility</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {analytics.facilityStats.length > 0 ? (
                      <ResponsiveContainer width="100%" height={280}>
                        <BarChart data={analytics.facilityStats} layout="vertical" margin={{ left: 20, right: 20 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                          <XAxis type="number" tick={{ fontSize: 12 }} />
                          <YAxis
                            type="category"
                            dataKey="facilityName"
                            width={120}
                            tick={{ fontSize: 11 }}
                          />
                          <RechartsTooltip
                            contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}
                          />
                          <Bar dataKey="totalBookings" name="Total" fill="#e11d48" radius={[0, 4, 4, 0]} />
                          <Bar dataKey="approvedBookings" name="Approved" fill="#10b981" radius={[0, 4, 4, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <p className="text-gray-400 text-center py-12">No booking data available</p>
                    )}
                  </CardContent>
                </Card>

                {/* Facility Type Distribution */}
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base flex items-center gap-2">
                      <BarChart3 className="w-4 h-4 text-purple-500" />
                      Facility Type Distribution
                    </CardTitle>
                    <CardDescription>Breakdown by facility type</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {typeDistribution.length > 0 ? (
                      <ResponsiveContainer width="100%" height={280}>
                        <PieChart>
                          <Pie
                            data={typeDistribution}
                            cx="50%"
                            cy="50%"
                            innerRadius={55}
                            outerRadius={95}
                            paddingAngle={4}
                            dataKey="value"
                            label={({ name, value }) => `${name}: ${value}`}
                            labelLine={{ strokeWidth: 1 }}
                          >
                            {typeDistribution.map((_, index) => (
                              <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                            ))}
                          </Pie>
                          <RechartsTooltip />
                          <Legend verticalAlign="bottom" height={36} />
                        </PieChart>
                      </ResponsiveContainer>
                    ) : (
                      <p className="text-gray-400 text-center py-12">No facilities available</p>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Monthly Booking Frequency */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Clock className="w-4 h-4 text-blue-500" />
                    Monthly Booking Frequency
                  </CardTitle>
                  <CardDescription>Booking trends over the last 6 months</CardDescription>
                </CardHeader>
                <CardContent>
                  {analytics.monthlyData.length > 0 ? (
                    <ResponsiveContainer width="100%" height={260}>
                      <BarChart data={analytics.monthlyData} margin={{ left: 0, right: 20 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                        <YAxis tick={{ fontSize: 12 }} />
                        <RechartsTooltip
                          contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}
                        />
                        <Bar dataKey="bookings" name="Total Bookings" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="approved" name="Approved" fill="#10b981" radius={[4, 4, 0, 0]} />
                        <Legend />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <p className="text-gray-400 text-center py-12">No monthly data available</p>
                  )}
                </CardContent>
              </Card>

              {/* Per-Facility Utilization Table */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-emerald-500" />
                    Facility Utilization Details
                  </CardTitle>
                  <CardDescription>Detailed booking statistics per facility</CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b bg-gray-50/80">
                          <th className="text-left py-3 px-4 font-semibold text-xs uppercase tracking-wider text-gray-500">Facility</th>
                          <th className="text-center py-3 px-4 font-semibold text-xs uppercase tracking-wider text-gray-500">Total</th>
                          <th className="text-center py-3 px-4 font-semibold text-xs uppercase tracking-wider text-gray-500">Approved</th>
                          <th className="text-center py-3 px-4 font-semibold text-xs uppercase tracking-wider text-gray-500">Pending</th>
                          <th className="text-center py-3 px-4 font-semibold text-xs uppercase tracking-wider text-gray-500">Rejected</th>
                          <th className="text-center py-3 px-4 font-semibold text-xs uppercase tracking-wider text-gray-500">Hours Booked</th>
                          <th className="text-center py-3 px-4 font-semibold text-xs uppercase tracking-wider text-gray-500">Approval Rate</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {analytics.facilityStats.map(stat => (
                          <tr key={stat.facilityId} className="hover:bg-gray-50/60 transition-colors">
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2">
                                <span className={`w-2 h-2 rounded-full ${stat.isAvailable ? 'bg-green-500' : 'bg-red-400'}`} />
                                <span className="font-medium text-sm text-gray-900">{stat.facilityName}</span>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-center font-semibold text-gray-700">{stat.totalBookings}</td>
                            <td className="py-3 px-4 text-center text-green-600 font-medium">{stat.approvedBookings}</td>
                            <td className="py-3 px-4 text-center text-amber-600 font-medium">{stat.pendingBookings}</td>
                            <td className="py-3 px-4 text-center text-red-500 font-medium">{stat.rejectedBookings}</td>
                            <td className="py-3 px-4 text-center text-gray-700">{stat.totalBookedHours}h</td>
                            <td className="py-3 px-4 text-center">
                              <div className="flex items-center justify-center gap-2">
                                <div className="w-16 bg-gray-200 rounded-full h-2">
                                  <div
                                    className="bg-rose-500 h-2 rounded-full transition-all"
                                    style={{ width: `${Math.min(stat.approvalRate, 100)}%` }}
                                  />
                                </div>
                                <span className="text-xs font-semibold text-gray-600">{stat.approvalRate}%</span>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </>
          ) : (
            <div className="text-center py-16 text-gray-400">
              <BarChart3 className="w-10 h-10 mx-auto mb-2" />
              <p>Unable to load analytics data</p>
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* ═══════════ ADD DIALOG ═══════════ */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Plus className="w-5 h-5 text-rose-600" />
              Add New Facility
            </DialogTitle>
            <DialogDescription>Create a new campus facility.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="add-name">Facility Name</Label>
              <Input
                id="add-name"
                placeholder="e.g., Sports Palace"
                value={formData.name}
                onChange={e => setFormData(prev => ({ ...prev, name: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="add-type">Type</Label>
              <Select value={formData.type} onValueChange={v => setFormData(prev => ({ ...prev, type: v }))}>
                <SelectTrigger id="add-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FACILITY_TYPES.map(t => (
                    <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="add-capacity">Capacity</Label>
                <Input
                  id="add-capacity"
                  type="number"
                  min={0}
                  placeholder="0"
                  value={formData.capacity}
                  onChange={e => setFormData(prev => ({ ...prev, capacity: Number(e.target.value) || 0 }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="add-fee">External Fee (₱)</Label>
                <Input
                  id="add-fee"
                  type="number"
                  min={0}
                  placeholder="0"
                  value={formData.rentalFee}
                  onChange={e => setFormData(prev => ({ ...prev, rentalFee: Number(e.target.value) || 0 }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="add-status">Status</Label>
                <Select value={formData.facilityStatus} onValueChange={v => setFormData(prev => ({ ...prev, facilityStatus: v }))}>
                  <SelectTrigger id="add-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="available">Available</SelectItem>
                    <SelectItem value="unavailable">Unavailable</SelectItem>
                    <SelectItem value="non_functional">Non-Functional</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="add-description">Description</Label>
              <Input
                id="add-description"
                placeholder="Brief description of the venue"
                value={formData.description || ''}
                onChange={e => setFormData(prev => ({ ...prev, description: e.target.value }))}
              />
            </div>
            {renderAmenitiesEditor('add-amenities')}
            <div className="space-y-1.5">
              <Label htmlFor="add-social">Official Social Media / Page Link</Label>
              <Input
                id="add-social"
                placeholder="https://www.facebook.com/..."
                value={formData.socialMediaUrl || ''}
                onChange={e => setFormData(prev => ({ ...prev, socialMediaUrl: e.target.value }))}
              />
            </div>
            {renderImagesEditor('add-image', false)}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAddOpen(false)} disabled={saving}>Cancel</Button>
            <Button onClick={handleAdd} disabled={saving} className="bg-rose-600 hover:bg-rose-700 text-white">
              {saving ? 'Creating...' : 'Create Facility'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ═══════════ EDIT DIALOG ═══════════ */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Edit2 className="w-5 h-5 text-blue-600" />
              Edit Facility
            </DialogTitle>
            <DialogDescription>Update facility details.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="edit-name">Facility Name</Label>
              <Input
                id="edit-name"
                value={formData.name}
                onChange={e => setFormData(prev => ({ ...prev, name: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-type">Type</Label>
              <Select value={formData.type} onValueChange={v => setFormData(prev => ({ ...prev, type: v }))}>
                <SelectTrigger id="edit-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FACILITY_TYPES.map(t => (
                    <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="edit-capacity">Capacity</Label>
                <Input
                  id="edit-capacity"
                  type="number"
                  min={0}
                  value={formData.capacity}
                  onChange={e => setFormData(prev => ({ ...prev, capacity: Number(e.target.value) || 0 }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-fee">External Fee (₱)</Label>
                <Input
                  id="edit-fee"
                  type="number"
                  min={0}
                  value={formData.rentalFee}
                  onChange={e => setFormData(prev => ({ ...prev, rentalFee: Number(e.target.value) || 0 }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-status">Status</Label>
                <Select value={formData.facilityStatus} onValueChange={v => setFormData(prev => ({ ...prev, facilityStatus: v }))}>
                  <SelectTrigger id="edit-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="available">Available</SelectItem>
                    <SelectItem value="unavailable">Unavailable</SelectItem>
                    <SelectItem value="non_functional">Non-Functional</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-description">Description</Label>
              <Input
                id="edit-description"
                placeholder="Brief description of the venue"
                value={formData.description || ''}
                onChange={e => setFormData(prev => ({ ...prev, description: e.target.value }))}
              />
            </div>
            {renderAmenitiesEditor('edit-amenities')}
            <div className="space-y-1.5">
              <Label htmlFor="edit-social">Official Social Media / Page Link</Label>
              <Input
                id="edit-social"
                placeholder="https://www.facebook.com/..."
                value={formData.socialMediaUrl || ''}
                onChange={e => setFormData(prev => ({ ...prev, socialMediaUrl: e.target.value }))}
              />
            </div>
            {renderImagesEditor('edit-image', true)}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsEditOpen(false)} disabled={saving}>Cancel</Button>
            <Button onClick={handleEdit} disabled={saving} className="bg-blue-600 hover:bg-blue-700 text-white">
              {saving ? 'Saving...' : 'Save Changes'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ═══════════ DELETE CONFIRMATION DIALOG ═══════════ */}
      <Dialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <AlertTriangle className="w-5 h-5" />
              Delete Facility
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to permanently delete <strong>{selectedFacility?.name}</strong>?
              If there are existing reservations, the facility will be deactivated instead.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDeleteOpen(false)} disabled={saving}>Cancel</Button>
            <Button onClick={handleDelete} disabled={saving} className="bg-red-600 hover:bg-red-700 text-white">
              {saving ? 'Deleting...' : 'Delete'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
