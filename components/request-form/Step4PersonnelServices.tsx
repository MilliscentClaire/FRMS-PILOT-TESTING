import { Label } from "../ui/label";
import { Checkbox } from "../ui/checkbox";
import { personnelServices, specialServices } from "./constants";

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

      {isGuestUser && (
        <>
          <div className="pt-6 border-t">
            <h3 className="text-[#C41E3A] mb-2">Social / Special Services</h3>
            <p className="text-sm text-gray-600 mb-4">
              Additional services required for the event (e.g., performances,
              colours, transport)
            </p>
          </div>
          <div className="grid grid-cols-1 2xl:grid-cols-2 gap-3">
            {specialServices.map((service) => (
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
        </>
      )}
    </div>
  );
}
