import { DollarSign, AlertCircle } from 'lucide-react';
import { Badge } from '../ui/badge';
import type { EquipmentItem } from '../EquipmentManagement';
import { physicalResources, quantityResources, ictResources, ictQuantityResources, personnelServices } from './constants';

interface Step5Props {
  isGuestUser: boolean;
  activityType: string;
  eventName: string;
  selectedDates: Date[];
  timeStart: string;
  timeEnd: string;
  requestingDept: string;
  contactPerson: string;
  contactPhone: string;
  contactEmail: string;
  participants: string;
  programDetails: string;
  getVenueDisplay: () => string;
  expectedNumber: string;
  selectedResources: { [key: string]: boolean };
  resourceQuantities: { [key: string]: string };
  otherResource: string;
  selectedICT: { [key: string]: boolean };
  ictQuantities: { [key: string]: string };
  otherICT: string;
  equipmentRequests: { [key: string]: number };
  equipmentInventory: EquipmentItem[];
  selectedPersonnel: { [key: string]: boolean };
}

export function Step5ReviewSubmit({
  isGuestUser, activityType, eventName, selectedDates, timeStart, timeEnd,
  requestingDept, contactPerson, contactPhone, contactEmail, participants,
  programDetails, getVenueDisplay, expectedNumber, selectedResources,
  resourceQuantities, otherResource, selectedICT, ictQuantities, otherICT,
  equipmentRequests, equipmentInventory, selectedPersonnel
}: Step5Props) {
  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-[#C41E3A] mb-4">Review & Submit</h3>
        <p className="text-sm text-gray-600 mb-6">
          Please review your request before submitting
        </p>
      </div>

      <div className="space-y-3">
        <h4 className="font-medium flex items-center gap-2">
          <div className="w-6 h-6 rounded-full bg-green-600 text-white flex items-center justify-center text-sm">1</div>
          Activity Details
        </h4>
        <div className="ml-8 p-4 bg-gray-50 rounded-lg space-y-2 text-sm">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-2">
            {!isGuestUser && (
              <>
                <span className="text-gray-600">Activity Type:</span>
                <span className="capitalize font-medium">{activityType} Sponsored</span>
              </>
            )}
            {isGuestUser && (
              <>
                <span className="text-gray-600">Event Type:</span>
                <span className="font-medium">Guest Event</span>
              </>
            )}
            <span className="text-gray-600">Event Name:</span>
            <span className="font-medium">{eventName}</span>
            <span className="text-gray-600">Date(s):</span>
            <span className="font-medium">
              {selectedDates.map(d => d.toLocaleDateString()).join(', ')}
            </span>
            <span className="text-gray-600">Time:</span>
            <span className="font-medium">{timeStart} - {timeEnd}</span>
            {requestingDept && (
              <>
                <span className="text-gray-600">{isGuestUser ? 'Organization:' : 'Department:'}</span>
                <span className="font-medium">{requestingDept}</span>
              </>
            )}
            {isGuestUser && (
              <>
                <span className="text-gray-600">Contact Person:</span>
                <span className="font-medium">{contactPerson}</span>
                <span className="text-gray-600">Contact Phone:</span>
                <span className="font-medium">{contactPhone}</span>
                <span className="text-gray-600">Contact Email:</span>
                <span className="font-medium">{contactEmail}</span>
              </>
            )}
            {participants && (
              <>
                <span className="text-gray-600">Participants:</span>
                <span className="font-medium">{participants}</span>
              </>
            )}
          </div>
          {programDetails && (
            <div className="pt-2 border-t">
              <span className="text-gray-600">Program Details:</span>
              <p className="mt-1">{programDetails}</p>
            </div>
          )}
        </div>
      </div>

      {isGuestUser && (
        <div className="space-y-3">
          <h4 className="font-medium flex items-center gap-2">
            <DollarSign className="w-6 h-6 rounded-full bg-blue-600 text-white p-1" />
            Payment Information
          </h4>
          <div className="ml-8 p-4 bg-blue-50 border border-blue-200 rounded-lg space-y-3 text-sm">
            <div className="flex items-center gap-2 text-blue-800">
              <AlertCircle className="w-4 h-4" />
              <p>Payment details will be provided after approval by GBMO Administrator</p>
            </div>
            <div className="pt-2 border-t border-blue-200">
              <p className="text-gray-700">
                Once your request is approved, you will receive an invoice with payment instructions. 
                All external events require payment before the reservation is confirmed.
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="space-y-3">
        <h4 className="font-medium flex items-center gap-2">
          <div className="w-6 h-6 rounded-full bg-green-600 text-white flex items-center justify-center text-sm">2</div>
          Venue & Attendees
        </h4>
        <div className="ml-8 p-4 bg-gray-50 rounded-lg space-y-2 text-sm">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-2">
            <span className="text-gray-600">Venue:</span>
            <span className="font-medium">{getVenueDisplay()}</span>
            <span className="text-gray-600">Expected Attendees:</span>
            <span className="font-medium">{expectedNumber} people</span>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <h4 className="font-medium flex items-center gap-2">
          <div className="w-6 h-6 rounded-full bg-green-600 text-white flex items-center justify-center text-sm">3</div>
          Resources & Equipment
        </h4>
        <div className="ml-8 p-4 bg-gray-50 rounded-lg space-y-3 text-sm">
          {Object.keys(selectedResources).filter(k => selectedResources[k]).length > 0 && (
            <div>
              <p className="text-gray-600 mb-2">Physical Resources:</p>
              <div className="flex flex-wrap gap-2">
                {physicalResources
                  .filter(r => selectedResources[r.id])
                  .map(r => (
                    <Badge key={r.id} variant="secondary" className="bg-green-100 text-green-800">
                      {r.label}
                    </Badge>
                  ))}
                {quantityResources
                  .filter(r => selectedResources[r.id])
                  .map(r => (
                    <Badge key={r.id} variant="secondary" className="bg-green-100 text-green-800">
                      {r.label}: {resourceQuantities[r.id] || '0'} {r.unit}
                    </Badge>
                  ))}
                {selectedResources['other'] && otherResource && (
                  <Badge variant="secondary" className="bg-green-100 text-green-800">
                    Other: {otherResource}
                  </Badge>
                )}
              </div>
            </div>
          )}
          {Object.keys(selectedICT).filter(k => selectedICT[k]).length > 0 && (
            <div>
              <p className="text-gray-600 mb-2">ICT Resources:</p>
              <div className="flex flex-wrap gap-2">
                {ictResources
                  .filter(r => selectedICT[r.id])
                  .map(r => (
                    <Badge key={r.id} variant="secondary" className="bg-blue-100 text-blue-800">
                      {r.label}
                    </Badge>
                  ))}
                {ictQuantityResources
                  .filter(r => selectedICT[r.id])
                  .map(r => (
                    <Badge key={r.id} variant="secondary" className="bg-blue-100 text-blue-800">
                      {r.label}: {ictQuantities[r.id] || '0'} {r.unit}
                    </Badge>
                  ))}
                {selectedICT['other'] && otherICT && (
                  <Badge variant="secondary" className="bg-blue-100 text-blue-800">
                    Other: {otherICT}
                  </Badge>
                )}
              </div>
            </div>
          )}
          {Object.keys(equipmentRequests).length > 0 && (
            <div>
              <p className="text-gray-600 mb-2">GBMO Equipment Inventory:</p>
              <div className="flex flex-wrap gap-2">
                {Object.entries(equipmentRequests).map(([eqId, qty]) => {
                  const equipment = equipmentInventory.find(eq => eq.id === eqId);
                  if (!equipment || qty === 0) return null;
                  
                  return (
                    <Badge key={eqId} variant="secondary" className="bg-[#C41E3A]/10 text-[#C41E3A] border border-[#C41E3A]/30">
                      {equipment.name}: {qty} units
                    </Badge>
                  );
                })}
              </div>
            </div>
          )}
          {Object.keys(selectedResources).filter(k => selectedResources[k]).length === 0 &&
            Object.keys(selectedICT).filter(k => selectedICT[k]).length === 0 &&
            Object.keys(equipmentRequests).length === 0 && (
            <p className="text-gray-500 italic">No resources or equipment selected</p>
          )}
        </div>
      </div>

      <div className="space-y-3">
        <h4 className="font-medium flex items-center gap-2">
          <div className="w-6 h-6 rounded-full bg-green-600 text-white flex items-center justify-center text-sm">4</div>
          Personnel Services
        </h4>
        <div className="ml-8 p-4 bg-gray-50 rounded-lg text-sm">
          {Object.keys(selectedPersonnel).filter(k => selectedPersonnel[k]).length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {personnelServices
                .filter(s => selectedPersonnel[s.value])
                .map(s => (
                  <Badge key={s.value} variant="secondary" className="bg-purple-100 text-purple-800">
                    {s.label}
                  </Badge>
                ))}
            </div>
          ) : (
            <p className="text-gray-500 italic">No personnel services selected</p>
          )}
        </div>
      </div>
    </div>
  );
}
