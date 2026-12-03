import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { fetchWithAuth } from "../lib/apiClient";
import { estimateExternalCost, EXTERNAL_RATE_DISCLAIMER } from "../lib/paymentBillingUtils";
import { formatAmenitiesSummary, parseFacilityAmenities } from "../lib/amenityUtils";
import { PageHeader } from "./PageHeader";
import { FacilityImageGallery } from "./FacilityImageGallery";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import {
  Building2,
  Package,
  Users,
  Calculator,
  Search,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Sparkles,
} from "lucide-react";
import type { User } from "../App";

interface FacilityItem {
  id: string;
  name: string;
  type: string;
  capacity: number;
  rentalFee?: number;
  isAvailable: boolean;
  facilityStatus?: string;
  description?: string | null;
  amenities?: string | null;
  imageUrl?: string | null;
  socialMediaUrl?: string | null;
}

interface ResourceItem {
  id: string;
  name: string;
  category: string;
  quantity: number;
  goodQuantity?: number;
  fairQuantity?: number;
  condition: string;
  rentalFee?: number;
  isShareable?: boolean;
  managedBy?: string;
}

interface StaffCapacityItem {
  role: string;
  available: number;
  note?: string | null;
}

export function ExternalServicesCatalog({ currentUser }: { currentUser: User }) {
  const navigate = useNavigate();
  const [facilities, setFacilities] = useState<FacilityItem[]>([]);
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [staffCapacity, setStaffCapacity] = useState<StaffCapacityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedFacilityId, setSelectedFacilityId] = useState("");
  const [days, setDays] = useState(1);
  const [selectedResQty, setSelectedResQty] = useState<Record<string, number>>({});
  const [securityDeposit, setSecurityDeposit] = useState<number>(0);

  const canEditTariffs =
    (currentUser.role === "admin" && currentUser.subtype === "global_admin") ||
    (currentUser.role === "staff" && ["accountant", "accounting_staff"].includes(currentUser.subtype || ""));

  const handleEditFacilityTariff = async (facility: FacilityItem) => {
    const raw = window.prompt(
      `Enter updated daily rental tariff (₱) for ${facility.name}:`,
      String(Number(facility.rentalFee) || 0),
    );
    if (raw === null) return;
    const fee = Math.max(0, Number(raw) || 0);
    const res = await fetchWithAuth("/api/facilities", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: facility.id, rentalFee: fee }),
    });
    if (res.ok) {
      setFacilities((prev) => prev.map((f) => (f.id === facility.id ? { ...f, rentalFee: fee } : f)));
      toast.success(`Updated tariff for ${facility.name} to ₱${fee.toLocaleString()}/day`);
    } else {
      const err = await res.json().catch(() => ({}));
      toast.error(err.error || "Failed to update facility tariff");
    }
  };

  const handleEditResourceTariff = async (resource: ResourceItem) => {
    const raw = window.prompt(
      `Enter updated daily unit fee (₱) for ${resource.name}:`,
      String(Number(resource.rentalFee) || 0),
    );
    if (raw === null) return;
    const fee = Math.max(0, Number(raw) || 0);
    const res = await fetchWithAuth("/api/resources", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: resource.id, rentalFee: fee }),
    });
    if (res.ok) {
      setResources((prev) => prev.map((r) => (r.id === resource.id ? { ...r, rentalFee: fee } : r)));
      toast.success(`Updated tariff for ${resource.name} to ₱${fee.toLocaleString()}/day`);
    } else {
      const err = await res.json().catch(() => ({}));
      toast.error(err.error || "Failed to update resource tariff");
    }
  };

  useEffect(() => {
    Promise.all([
      fetchWithAuth("/api/facilities").then((r) => (r.ok ? r.json() : [])).catch(() => []),
      fetchWithAuth("/api/resources").then((r) => (r.ok ? r.json() : [])).catch(() => []),
      fetchWithAuth("/api/staff-capacity").then((r) => (r.ok ? r.json() : [])).catch(() => []),
    ])
      .then(([facs, res, cap]) => {
        const facList = Array.isArray(facs) ? facs : [];
        setFacilities(facList);
        if (facList.length > 0 && !selectedFacilityId) {
          const firstAvail = facList.find((f) => f.isAvailable !== false) || facList[0];
          setSelectedFacilityId(firstAvail.id);
        }
        setResources(Array.isArray(res) ? res : []);
        setStaffCapacity(Array.isArray(cap) ? cap : []);
      })
      .finally(() => setLoading(false));
  }, []);

  const filteredFacilities = useMemo(() => {
    const q = search.trim().toLowerCase();
    return facilities.filter(
      (f) =>
        !q ||
        f.name.toLowerCase().includes(q) ||
        (f.type || "").toLowerCase().includes(q) ||
        formatAmenitiesSummary(f.amenities).toLowerCase().includes(q)
    );
  }, [facilities, search]);

  const filteredResources = useMemo(() => {
    const q = search.trim().toLowerCase();
    return resources.filter(
      (r) =>
        !q ||
        r.name.toLowerCase().includes(q) ||
        (r.category || "").toLowerCase().includes(q)
    );
  }, [resources, search]);

  const selectedFacility = facilities.find((f) => f.id === selectedFacilityId);
  const safeDays = Math.max(1, Number(days) || 1);

  const estimatedTotal = useMemo(() => {
    const equipmentItems = Object.entries(selectedResQty)
      .filter(([, qty]) => qty > 0)
      .map(([resId, qty]) => {
        const item = resources.find((r) => r.id === resId);
        return { qty, fee: Number(item?.rentalFee) || 50 };
      });
    const res = estimateExternalCost({
      venueFeePerDay: Number(selectedFacility?.rentalFee) || 3500,
      equipmentItems,
      days: safeDays,
      refundableDeposit: securityDeposit,
    });
    return {
      venueFee: res.venueTotal,
      equipFee: res.equipmentTotal,
      rentalSubtotal: res.rentalSubtotal,
      refundableDeposit: res.refundableDeposit,
      total: res.grandTotal,
    };
  }, [selectedFacility, selectedResQty, resources, safeDays, securityDeposit]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <PageHeader
          title={
            <span className="inline-flex items-center gap-2">
              <Sparkles className="w-5 h-5 sm:w-6 sm:h-6 text-[#C41E3A]" />
              Available Services &amp; Applicable Fees
            </span>
          }
          subtitle="Explore UNC campus venues, shareable equipment, support services, and applicable external rental tariffs before submitting a booking."
        />
        <Button
          onClick={() => navigate("/request")}
          className="bg-[#C41E3A] hover:bg-[#A01830] text-white shadow-sm"
        >
          Proceed to Reservation Form <ArrowRight className="w-4 h-4 ml-1.5" />
        </Button>
      </div>

      {/* Search bar & Confidentiality/Price-Variance Notice */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="relative max-w-md w-full">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search venues, amenities, or equipment..."
            className="pl-9 bg-white"
          />
        </div>
        <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2 max-w-2xl">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>{EXTERNAL_RATE_DISCLAIMER}</span>
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-gray-500">Loading available services and tariffs...</div>
      ) : (
        <Tabs defaultValue="venues" className="space-y-4">
          <TabsList className="bg-white border shadow-sm flex-wrap h-auto">
            <TabsTrigger value="venues" className="data-[state=active]:bg-rose-50 data-[state=active]:text-[#C41E3A]">
              <Building2 className="w-4 h-4 mr-1.5" />
              Venues &amp; Rental Fees ({filteredFacilities.length})
            </TabsTrigger>
            <TabsTrigger value="equipment" className="data-[state=active]:bg-rose-50 data-[state=active]:text-[#C41E3A]">
              <Package className="w-4 h-4 mr-1.5" />
              Equipment &amp; Services ({filteredResources.length})
            </TabsTrigger>
            <TabsTrigger value="manpower" className="data-[state=active]:bg-rose-50 data-[state=active]:text-[#C41E3A]">
              <Users className="w-4 h-4 mr-1.5" />
              Personnel &amp; Support Units
            </TabsTrigger>
            <TabsTrigger value="estimator" className="data-[state=active]:bg-rose-50 data-[state=active]:text-[#C41E3A]">
              <Calculator className="w-4 h-4 mr-1.5" />
              Fee Estimator
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: VENUES & RENTAL FEES */}
          <TabsContent value="venues" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-0">
            {filteredFacilities.map((f) => {
              const st = f.facilityStatus || (f.isAvailable ? "available" : "unavailable");
              const isAvail = st === "available" && f.isAvailable;
              const rate = Number(f.rentalFee) || 3500;
              return (
                <Card key={f.id} className="overflow-hidden border-gray-200 flex flex-col justify-between">
                  <div>
                    {f.imageUrl && (
                      <FacilityImageGallery
                        imageUrl={f.imageUrl}
                        alt={f.name}
                        className="h-36 bg-gray-100 overflow-hidden"
                        imgClassName="w-full h-full object-cover"
                      />
                    )}
                    <CardHeader className="pb-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <CardTitle className="text-base text-gray-900">{f.name}</CardTitle>
                          <CardDescription className="text-xs uppercase mt-0.5">{f.type} · Max {f.capacity} pax</CardDescription>
                        </div>
                        <Badge
                          className={
                            isAvail
                              ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                              : st === "non_functional"
                                ? "bg-red-100 text-red-700 border-red-200"
                                : "bg-amber-100 text-amber-800 border-amber-200"
                          }
                        >
                          {isAvail ? (
                            <span className="inline-flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> Available</span>
                          ) : (
                            <span className="inline-flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> {st === "non_functional" ? "Non-Functional" : "Unavailable"}</span>
                          )}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-2 text-xs text-gray-600">
                      {f.description && <p className="line-clamp-2">{f.description}</p>}
                      {(() => {
                        const parsedAmenities = parseFacilityAmenities(f.amenities);
                        if (parsedAmenities.length === 0) return null;
                        return (
                          <div className="space-y-1">
                            <span className="text-[11px] font-semibold text-gray-500 block">
                              Inclusions:
                            </span>
                            <div className="flex flex-wrap gap-1">
                              {parsedAmenities.map((a, idx) => (
                                <Badge
                                  key={`${a.name}-${idx}`}
                                  variant="secondary"
                                  className={`text-[10px] font-normal ${
                                    a.available
                                      ? "bg-gray-100 text-gray-700"
                                      : "bg-amber-50 text-amber-800 border border-amber-300 line-through"
                                  }`}
                                >
                                  {a.available ? a.name : `${a.name} (Unavailable)`}
                                </Badge>
                              ))}
                            </div>
                          </div>
                        );
                      })()}
                      {f.socialMediaUrl && (
                        <a
                          href={f.socialMediaUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#C41E3A] hover:underline"
                        >
                          Official Venue Page ↗
                        </a>
                      )}
                    </CardContent>
                  </div>
                  <div className="px-6 py-3 bg-gray-50 border-t flex items-center justify-between gap-2">
                    <div>
                      <span className="text-[11px] text-gray-500 block">Indicative Rate / Day</span>
                      <span className="text-base font-bold text-[#C41E3A]">₱{rate.toLocaleString()}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {canEditTariffs && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleEditFacilityTariff(f)}
                          className="h-8 text-xs border-indigo-300 text-indigo-700 hover:bg-indigo-50"
                        >
                          Edit Rate
                        </Button>
                      )}
                      {currentUser.role !== "staff" || !["accountant", "accounting_staff"].includes(currentUser.subtype || "") ? (
                        <Button
                          size="sm"
                          disabled={!isAvail}
                          onClick={() => navigate("/request")}
                          className="bg-[#C41E3A] hover:bg-[#A01830] text-white h-8 text-xs"
                        >
                          Reserve
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </Card>
              );
            })}
          </TabsContent>

          {/* TAB 2: EQUIPMENT & SERVICES TARIFF */}
          <TabsContent value="equipment" className="mt-0">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Equipment &amp; Resource Rental Tariff</CardTitle>
                <CardDescription>
                  Unit rates multiplied by quantity and event days on your official Invoice issued by the Chief Financial Officer.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-gray-50 text-left text-xs uppercase text-gray-500">
                      <th className="py-2.5 px-4">Resource / Service</th>
                      <th className="py-2.5 px-4">Category &amp; Office</th>
                      <th className="py-2.5 px-4 text-center">Available Stock</th>
                      <th className="py-2.5 px-4 text-center">Condition</th>
                      <th className="py-2.5 px-4 text-right">Unit Fee / Day</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {filteredResources.map((r) => {
                      const unitRate = Number(r.rentalFee) || 50;
                      const usableStock = (r.goodQuantity || 0) + (r.fairQuantity || 0) || r.quantity;
                      return (
                        <tr key={r.id} className="hover:bg-gray-50/70">
                          <td className="py-2.5 px-4 font-medium text-gray-900">
                            {r.name}
                            {r.isShareable && (
                              <Badge variant="outline" className="ml-2 text-[10px] bg-blue-50 text-blue-700 border-blue-200">
                                Shareable
                              </Badge>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-xs text-gray-600 uppercase">
                            {r.category} · {(r.managedBy || "gbmo").toUpperCase()}
                          </td>
                          <td className="py-2.5 px-4 text-center font-semibold text-gray-800">{usableStock}</td>
                          <td className="py-2.5 px-4 text-center">
                            <Badge variant="outline" className="text-[11px] capitalize">
                              {r.condition.replace(/_/g, " ")}
                            </Badge>
                          </td>
                          <td className="py-2.5 px-4 text-right font-semibold text-[#C41E3A]">
                            <div className="inline-flex items-center gap-2">
                              <span>₱{unitRate.toLocaleString()}</span>
                              {canEditTariffs && (
                                <button
                                  type="button"
                                  onClick={() => handleEditResourceTariff(r)}
                                  className="text-[11px] text-indigo-700 underline hover:text-indigo-900 font-normal"
                                >
                                  Edit
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </TabsContent>

          {/* TAB 3: PERSONNEL & SUPPORT UNITS */}
          <TabsContent value="manpower" className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-0">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Deployed Campus Support Units</CardTitle>
                <CardDescription>
                  Required personnel counts and active crew names are assigned per reservation for event safety and accountability.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                {[
                  { key: "janitorial", label: "Janitorial Services", desc: "Pre-event sanitation, restroom upkeep, and post-event venue clearing." },
                  { key: "security", label: "Security Services", desc: "Perimeter control, external visitor gate pass logging, and curfew compliance." },
                  { key: "electrician", label: "Electrical & Air-Conditioning Maintenance", desc: "Power load management, PA power feed, AC unit monitoring." },
                  { key: "ict_technician", label: "ICT Technicians & AV Support", desc: "Projector setup, microphone/sound operation, livestream & Wi-Fi support." },
                  { key: "generator_operator", label: "Standby Generator Set Operator", desc: "Standby backup power operation during grid interruptions." },
                ].map((unit) => {
                  const cap = staffCapacity.find((c) => c.role === unit.key);
                  return (
                    <div key={unit.key} className="p-3 border rounded-lg bg-gray-50/70 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-gray-900">{unit.label}</span>
                        {cap && (
                          <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-[11px]">
                            Available Pool: {cap.available}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-gray-600">{unit.desc}</p>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">External Billing &amp; Payment Protocol</CardTitle>
                <CardDescription>How applicable fees are billed and verified</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs text-gray-700 leading-relaxed">
                <p><strong>1. Accomplished Facility Sheet Prerequisite (~Half-Day Review):</strong> Billing is computed strictly from a fully accomplished facility sheet (plus attached letter of intent). Accounting reviews and issues quotations within approximately half a day.</p>
                <p><strong>2. Full Upfront Payment &amp; Refundable Security Deposit:</strong> External bookings require full payment of rental fees plus an additional refundable security deposit (e.g., ₱20,000 damage bond), which is reimbursed after the event if no damages occur.</p>
                <p><strong>3. Accepted Channels &amp; OR Cross-Reference:</strong> Pay via <strong>University Teller</strong> (over-the-counter) or deposit into the official <strong>UNC Bank Account</strong> (present deposit slip). Accounting cross-references your <strong>OR Number</strong> and <strong>Date of Payment</strong> prior to VPAA sign-off.</p>
                <p><strong>4. Affordability Adjustments &amp; Fortuitous Refunds:</strong> Clients may reduce optional equipment without automatic cancellation. Paid events canceled due to typhoons or fortuitous events are eligible for rescheduling or full reimbursement.</p>
                <p><strong>5. Recommended Advance Lead Time:</strong> Minimum 5 days required (unless VIP directive applies); Accounting strongly recommends filing <strong>2 weeks ahead</strong> for external billing.</p>
              </CardContent>
            </Card>
          </TabsContent>

          {/* TAB 4: INTERACTIVE FEE ESTIMATOR */}
          <TabsContent value="estimator" className="mt-0">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Interactive Cost Estimator (External Clients)</CardTitle>
                <CardDescription>
                  Estimate venue + add-on equipment fees using current tariffs. Final official invoice is generated by the Chief Financial Officer.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label>Select Venue</Label>
                    <select
                      value={selectedFacilityId}
                      onChange={(e) => setSelectedFacilityId(e.target.value)}
                      className="w-full h-10 px-3 rounded-md border border-input bg-background text-sm"
                    >
                      {facilities.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name} — ₱{(Number(f.rentalFee) || 3500).toLocaleString()}/day
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Event Duration (Days)</Label>
                    <Input
                      type="number"
                      min={1}
                      max={30}
                      value={days}
                      onChange={(e) => setDays(Math.max(1, parseInt(e.target.value || "1", 10)))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Est. Refundable Security Deposit (₱)</Label>
                    <Input
                      type="number"
                      min={0}
                      step={500}
                      placeholder="e.g. 20000"
                      value={securityDeposit || ""}
                      onChange={(e) => setSecurityDeposit(Math.max(0, Number(e.target.value) || 0))}
                    />
                    <p className="text-[11px] text-gray-500">
                      Reimbursable damage bond (set by Accounting per event).
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Select Optional Equipment / Services</Label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-60 overflow-y-auto p-2 border rounded-lg bg-gray-50">
                    {resources.map((r) => (
                      <div key={r.id} className="flex items-center justify-between gap-2 p-2 bg-white border rounded text-xs">
                        <div className="min-w-0">
                          <p className="font-medium text-gray-900 truncate">{r.name}</p>
                          <p className="text-[11px] text-gray-500">₱{(Number(r.rentalFee) || 50).toLocaleString()}/day</p>
                        </div>
                        <Input
                          type="number"
                          min={0}
                          max={r.quantity}
                          value={selectedResQty[r.id] || 0}
                          onChange={(e) =>
                            setSelectedResQty((prev) => ({
                              ...prev,
                              [r.id]: Math.max(0, parseInt(e.target.value || "0", 10) || 0),
                            }))
                          }
                          className="w-16 h-7 text-xs"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="space-y-1 text-sm">
                    <p className="text-gray-700">
                      Venue ({selectedFacility?.name || "Venue"} × {safeDays}d): <strong>₱{estimatedTotal.venueFee.toLocaleString()}</strong>
                    </p>
                    <p className="text-gray-700">
                      Add-on Equipment / Services: <strong>₱{estimatedTotal.equipFee.toLocaleString()}</strong>
                    </p>
                    <p className="text-gray-700">
                      Rental Subtotal: <strong>₱{estimatedTotal.rentalSubtotal.toLocaleString()}</strong>
                      {estimatedTotal.refundableDeposit > 0 && (
                        <> + Refundable Security Deposit: <strong>₱{estimatedTotal.refundableDeposit.toLocaleString()}</strong></>
                      )}
                    </p>
                    <p className="text-lg font-bold text-[#C41E3A]">
                      Estimated Total Payable: ₱{estimatedTotal.total.toLocaleString()}
                    </p>
                    <p className="text-[11px] text-amber-800">
                      * Subject to price variance upon semi-annual/annual CFO tariff review and official Accounting confirmation (~half day).
                    </p>
                  </div>
                  <Button
                    onClick={() => navigate("/request")}
                    className="bg-[#C41E3A] hover:bg-[#A01830] text-white"
                  >
                    Book This Setup <ArrowRight className="w-4 h-4 ml-1.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
