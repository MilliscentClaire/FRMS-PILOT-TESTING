import { Label } from "../ui/label";
import { Checkbox } from "../ui/checkbox";
import { personnelServices } from "./constants";

interface Step4Props {
  isGuestUser: boolean;
  selectedPersonnel: { [key: string]: boolean };
  handlePersonnelToggle: (value: string) => void;
}

export function Step4PersonnelServices({
  isGuestUser,
  selectedPersonnel,
  handlePersonnelToggle,
}: Step4Props) {
  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-[#C41E3A] mb-4">Personnel Services</h3>
        <p className="text-sm text-gray-600 mb-6">
          Select required staff and support services
        </p>
      </div>

      <div className="grid grid-cols-1 2xl:grid-cols-2 gap-3">
        {personnelServices.map((service) => (
          <div
            key={service.value}
            className="flex items-center space-x-2 p-3 border rounded-lg hover:bg-gray-50"
          >
            <Checkbox
              id={`personnel-${service.value}`}
              checked={selectedPersonnel[service.value] || false}
              onCheckedChange={() => handlePersonnelToggle(service.value)}
            />
            <Label
              htmlFor={`personnel-${service.value}`}
              className="cursor-pointer flex-1"
            >
              {service.label}
            </Label>
          </div>
        ))}
      </div>

      <div className="pt-6 border-t space-y-3">
        <h3 className="text-[#C41E3A] font-semibold text-base">Student Performing Organizations Notice</h3>
        <div className="p-4 bg-amber-50/80 border border-amber-200/80 rounded-xl text-amber-950 text-sm leading-relaxed shadow-sm">
          <p className="font-semibold text-amber-900 mb-1 flex items-center gap-2">
            <span>ℹ️</span> Talent Scholar & Performing Organizations Engagement
          </p>
          <p className="text-xs sm:text-sm text-amber-900/90 mb-2">
            Student talent and performing organizations (such as the <strong>University Band, Glee Club, Majorettes, DXMC, and ROTC Colors</strong>) operate under an independent student affairs engagement protocol and are <strong>not</strong> booked directly through facility requisition.
          </p>
          <div className="bg-white/80 border border-amber-200 rounded-lg p-3 text-xs sm:text-sm text-amber-950 space-y-1">
            <p><strong>Action Required:</strong> If your activity requires university performing organizations, please inquire directly at:</p>
            <p className="font-medium text-[#C41E3A]">📍 Office of Student Affairs (OSA) — AMS Building</p>
            <p>External requestors and campus organizers must complete the official <strong>Talent Scholar&apos;s Engagement Form</strong> and secure endorsement from the Dean of Student and Alumni Affairs:</p>
            <p className="font-semibold text-gray-900 mt-1">Dean Kenji E. Jimenea, MPA</p>
          </div>
        </div>
      </div>
    </div>
  );
}
