import { useEffect, useState } from "react";
import { fetchWithAuth } from "../../lib/apiClient";
import { Label } from "../ui/label";
import { Checkbox } from "../ui/checkbox";
import { Input } from "../ui/input";
import { personnelServices } from "./constants";

interface StaffCapacityEntry {
  id?: string;
  role: string;
  available: number;
  note?: string | null;
}

interface Step4Props {
  isGuestUser: boolean;
  selectedPersonnel: { [key: string]: boolean };
  handlePersonnelToggle: (value: string) => void;
  personnelCounts?: Record<string, { min: number; max: number }>;
  setPersonnelCounts?: (val: Record<string, { min: number; max: number }>) => void;
}

export function Step4PersonnelServices({
  isGuestUser,
  selectedPersonnel,
  handlePersonnelToggle,
  personnelCounts = {},
  setPersonnelCounts,
}: Step4Props) {
  const [staffCapacity, setStaffCapacity] = useState<StaffCapacityEntry[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetchWithAuth("/api/staff-capacity")
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (!cancelled && Array.isArray(data)) {
          setStaffCapacity(data);
        }
      })
      .catch((err) => {
        console.error("Failed to load staff capacity", err);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const getCapacityForService = (value: string, label: string) =>
    staffCapacity.find(
      (c) =>
        c.role.toLowerCase() === value.toLowerCase() ||
        c.role.toLowerCase() === label.toLowerCase()
    );

  const updateCount = (role: string, field: "min" | "max", rawVal: string) => {
    if (!setPersonnelCounts) return;
    const current = personnelCounts[role] || { min: 1, max: 1 };
    const parsed = parseInt(rawVal, 10);
    if (field === "min") {
      const nextMin = Math.max(1, Number.isNaN(parsed) ? 1 : parsed);
      const nextMax = Math.max(nextMin, current.max || nextMin);
      setPersonnelCounts({
        ...personnelCounts,
        [role]: { min: nextMin, max: nextMax },
      });
    } else {
      const currentMin = Math.max(1, current.min || 1);
      const nextMax = Math.max(currentMin, Number.isNaN(parsed) ? currentMin : parsed);
      setPersonnelCounts({
        ...personnelCounts,
        [role]: { min: currentMin, max: nextMax },
      });
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <div>
        <h3 className="text-[#C41E3A] mb-1.5 sm:mb-2">Personnel Services</h3>
        <p className="text-sm text-gray-600 mb-4 sm:mb-6">
          Select required staff and support services
        </p>
      </div>

      <div className="grid grid-cols-1 2xl:grid-cols-2 gap-3">
        {personnelServices.map((service) => {
          const isChecked = selectedPersonnel[service.value] || false;
          const cap = getCapacityForService(service.value, service.label);
          const counts = personnelCounts[service.value] || { min: 1, max: 1 };

          return (
            <div
              key={service.value}
              className="p-3 border rounded-lg hover:bg-gray-50 space-y-2.5"
            >
              <div className="flex items-start space-x-2.5">
                <Checkbox
                  id={`personnel-${service.value}`}
                  checked={isChecked}
                  onCheckedChange={() => handlePersonnelToggle(service.value)}
                  className="mt-0.5 shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <Label
                    htmlFor={`personnel-${service.value}`}
                    className="cursor-pointer block"
                  >
                    {service.label}
                  </Label>
                  {cap && (
                    <p className="text-xs text-gray-500 mt-0.5">
                      GBMO Available: <span className="font-medium text-gray-700">{cap.available}</span>
                      {cap.note ? ` — ${cap.note}` : ""}
                    </p>
                  )}
                  {service.value === "security" && (
                    <p className="text-[11px] text-amber-700 mt-0.5">
                      Check only if active traffic/crowd control is needed (ideal 1:500 ratio). Unchecked events still send Security an awareness copy.
                    </p>
                  )}
                  {service.value === "janitorial" && (
                    <p className="text-[11px] text-gray-500 mt-0.5">
                      Every venue has assigned area janitors (26 total); standby reassignments are managed internally via Notice of Activity.
                    </p>
                  )}
                  {service.value === "generator_operator" && (
                    <p className="text-[11px] text-blue-700 mt-0.5">
                      Auto-included when requesting Standby Generator (Engr. Badiola signatory; field crew SMS alert enabled).
                    </p>
                  )}
                </div>
              </div>

              {isChecked && (
                <div className="pl-6 flex items-center gap-3 pt-1">
                  <div className="flex items-center gap-1.5">
                    <Label
                      htmlFor={`personnel-min-${service.value}`}
                      className="text-xs text-gray-600"
                    >
                      Min
                    </Label>
                    <Input
                      id={`personnel-min-${service.value}`}
                      type="number"
                      min={1}
                      value={counts.min}
                      onChange={(e) => updateCount(service.value, "min", e.target.value)}
                      className="h-8 w-20 text-xs"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Label
                      htmlFor={`personnel-max-${service.value}`}
                      className="text-xs text-gray-600"
                    >
                      Max
                    </Label>
                    <Input
                      id={`personnel-max-${service.value}`}
                      type="number"
                      min={counts.min}
                      value={counts.max}
                      onChange={(e) => updateCount(service.value, "max", e.target.value)}
                      className="h-8 w-20 text-xs"
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="pt-6 border-t space-y-3">
        <h3 className="text-[#C41E3A] font-semibold text-base">Confirmed Out-of-Scope Services &amp; Separate Institutional Forms</h3>
        <div className="p-4 bg-amber-50/80 border border-amber-200/80 rounded-xl text-amber-950 text-sm leading-relaxed shadow-sm space-y-3">
          <div>
            <p className="font-semibold text-amber-900 mb-1 flex items-center gap-2">
              <span>ℹ️</span> Talent Scholar &amp; Performing Organizations Engagement (DSAA)
            </p>
            <p className="text-xs sm:text-sm text-amber-900/90 mb-2">
              Student talent and performing organizations (such as the <strong>University Band, Glee Club, Majorettes, and DXMC</strong>) operate under an independent student affairs protocol and do <strong>not</strong> pass through GBMO facility requisition. Please coordinate directly with the <strong>Office of Student Affairs (AMS Building)</strong> under <strong>Dean Kenji E. Jimenea, MPA</strong> using the official <strong>Talent Scholar&apos;s Engagement Form</strong>.
            </p>
          </div>
          <div className="bg-white/80 border border-amber-200 rounded-lg p-3 text-xs sm:text-sm text-amber-950 space-y-1">
            <p className="font-semibold text-[#C41E3A]">Other Separate University Requisitions (Not Handled by GBMO Facility Sheet):</p>
            <ul className="list-disc pl-5 space-y-0.5 text-xs">
              <li><strong>University Vehicles / Vans:</strong> Processed separately through the <strong>Human Resources (HR)</strong> vehicle requisition form.</li>
              <li><strong>AMSCO Equipment:</strong> Requested separately through the <strong>AMSCO Office</strong> requisition form.</li>
              <li><strong>Off-Campus Activities:</strong> Follow separate university off-campus clearance protocols with OSA / DSAA.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
