import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { fetchWithAuth } from "../lib/apiClient";
import { PageHeader } from "./PageHeader";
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
        (f.amenities || "").toLowerCase().includes(q)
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
    const venueFee = (Number(selectedFacility?.rentalFee) || 3500) * safeDays;
    const equipFee = Object.entries(selectedResQty).reduce((sum, [resId, qty]) => {
      if (!qty || qty <= 0) return sum;
      const item = resources.find((r) => r.id === resId);
      return sum + (Number(item?.rentalFee) || 50) * qty * safeDays;
    }, 0);
    return { venueFee, equipFee, total: venueFee + equipFee };
  }, [selectedFacility, selectedResQty, resources, safeDays]);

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

      {/* Search bar */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search venues, amenities, or equipment..."
          className="pl-9 bg-white"
        />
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
                      <div className="h-36 bg-gray-100 overflow-hidden">
                        <img src={f.imageUrl} alt={f.name} className="w-full h-full object-cover" />
                      </div>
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
                      {f.amenities && (
                        <p className="text-[11px] text-gray-500">
                          <strong>Inclusions:</strong> {f.amenities}
                        </p>
                      )}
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
                  <div className="px-6 py-3 bg-gray-50 border-t flex items-center justify-between">
                    <div>
                      <span className="text-[11px] text-gray-500 block">Applicable Rate / Day</span>
                      <span className="text-base font-bold text-[#C41E3A]">₱{rate.toLocaleString()}</span>
                    </div>
                    {currentUser.role !== "staff" || currentUser.subtype !== "accountant" ? (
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
                            ₱{unitRate.toLocaleString()}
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
              <CardContent className="space-y-3 text-xs text-gray-700 leading-relaxed">
                <p><strong>1. Simultaneous Early Invoicing:</strong> Once you submit a booking, the Chief Financial Officer / Accounting Office receives Track B immediately so you can review exact fees early while Track A (Safety &amp; Venue) is ongoing.</p>
                <p><strong>2. Affordability &amp; Adjustment Option:</strong> If your computed invoice exceeds your budget, you may submit a one-click Cost-Reduction Heads-Up to drop optional equipment before paying.</p>
                <p><strong>3. UNC Cashier Payment &amp; OR Cross-Reference:</strong> Pay at the UNC Cashier, upload your Official Receipt (OR) photo + OR number on the Payments page, and the CFO cross-references it prior to final VPAA confirmation.</p>
                <p><strong>4. Advance Lead Time Policy:</strong> Requests must be filed at least 5 days ahead (per Rule #2), unless cleared under an authorized VIP / Immediate Event directive.</p>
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
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                    <p className="text-lg font-bold text-[#C41E3A]">
                      Estimated Total Fee: ₱{estimatedTotal.total.toLocaleString()}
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
