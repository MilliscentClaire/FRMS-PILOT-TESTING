import { useState } from 'react';
import { Package, AlertTriangle } from 'lucide-react';
import { Label } from '../ui/label';
import { Checkbox } from '../ui/checkbox';
import { Input } from '../ui/input';
import { Separator } from '../ui/separator';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import type { EquipmentItem } from '../EquipmentManagement';
import { physicalResources, quantityResources, ictResources, ictQuantityResources } from './constants';

// Equipment category filter options
const EQ_CATEGORIES = ['All', 'Furniture', 'Audio-Visual', 'Sports', 'Other'];

interface Step3Props {
  selectedResources: { [key: string]: boolean };
  handleResourceToggle: (id: string) => void;
  resourceQuantities: { [key: string]: string };
  setResourceQuantities: React.Dispatch<React.SetStateAction<{ [key: string]: string }>>;
  otherResource: string;
  setOtherResource: (val: string) => void;

  selectedICT: { [key: string]: boolean };
  handleICTToggle: (id: string) => void;
  ictQuantities: { [key: string]: string };
  setICTQuantities: React.Dispatch<React.SetStateAction<{ [key: string]: string }>>;
  otherICT: string;
  setOtherICT: (val: string) => void;

  equipmentInventory: EquipmentItem[];
  equipmentRequests: { [key: string]: number };
  handleEquipmentQuantityChange: (equipmentId: string, quantity: number) => void;
}

// ── Row component for a checkbox resource item ─────────────────────────────
function ResourceRow({
  id, label, checked, onToggle,
  qty, onQtyChange, unit,
}: {
  id: string; label: string; checked: boolean; onToggle: () => void;
  qty?: string; onQtyChange?: (v: string) => void; unit?: string;
}) {
  return (
    <div className="flex items-center gap-3 py-4 px-3 border-b border-gray-100 last:border-0 hover:bg-gray-50 transition-colors">
      <Checkbox id={id} checked={checked} onCheckedChange={onToggle} className="flex-shrink-0" />
      <label htmlFor={id} className="flex-1 text-sm cursor-pointer select-none">{label}</label>
      {unit && (
        <div className="w-32 flex-shrink-0">
          {checked ? (
            <Input
              type="number"
              min="0"
              placeholder={`# ${unit}`}
              value={qty || ''}
              onChange={e => onQtyChange?.(e.target.value)}
              className="h-7 text-sm"
            />
          ) : (
            <div className="h-7" /> /* placeholder so rows stay same height */
          )}
        </div>
      )}
    </div>
  );
}

// ── Equipment table row ────────────────────────────────────────────────────
function EquipmentRow({ equipment, requestedQty, onChange }: {
  equipment: EquipmentItem;
  requestedQty: number;
  onChange: (qty: number) => void;
}) {
  const isLowStock  = equipment.availableQuantity < equipment.totalQuantity * 0.25;
  const isOutOfStock = equipment.availableQuantity === 0;

  return (
    <tr className={`border-b border-gray-100 ${isOutOfStock ? 'bg-red-50' : isLowStock ? 'bg-yellow-50' : 'bg-white'}`}>
      <td className="py-2 pl-3 pr-2 text-sm font-medium text-gray-800 w-1/2">
        <div className="flex items-center gap-2">
          {equipment.name}
          {isLowStock && !isOutOfStock && (
            <Badge variant="outline" className="text-[10px] bg-yellow-100 text-yellow-800 border-yellow-300 py-0">Low Stock</Badge>
          )}
          {isOutOfStock && (
            <Badge variant="outline" className="text-[10px] bg-red-100 text-red-800 border-red-300 py-0">Out of Stock</Badge>
          )}
        </div>
      </td>
      <td className="py-2 px-2 text-sm text-center text-gray-500 w-24">
        <span className="font-semibold text-green-600">{equipment.availableQuantity}</span>
        <span className="text-gray-400"> / {equipment.totalQuantity}</span>
      </td>
      <td className="py-2 pl-2 pr-3 w-36">
        <div className="flex items-center gap-2">
          <Input
            type="number"
            min="0"
            max={equipment.availableQuantity}
            value={requestedQty || ''}
            onChange={e => onChange(parseInt(e.target.value) || 0)}
            placeholder="Qty"
            disabled={isOutOfStock}
            className="h-7 text-sm"
            aria-label={`Request quantity for ${equipment.name}`}
          />
          {requestedQty > 0 && (
            <Badge className="bg-[#C41E3A] text-white text-[10px] whitespace-nowrap">{requestedQty}</Badge>
          )}
        </div>
        {isOutOfStock && (
          <div className="flex items-center gap-1 mt-1 text-[10px] text-red-600">
            <AlertTriangle className="w-3 h-3" /> All reserved
          </div>
        )}
      </td>
    </tr>
  );
}

export function Step3ResourcesEquipment({
  selectedResources, handleResourceToggle, resourceQuantities, setResourceQuantities, otherResource, setOtherResource,
  selectedICT, handleICTToggle, ictQuantities, setICTQuantities, otherICT, setOtherICT,
  equipmentInventory, equipmentRequests, handleEquipmentQuantityChange,
}: Step3Props) {
  const [eqFilter, setEqFilter] = useState('All');

  const filteredInventory = eqFilter === 'All'
    ? equipmentInventory
    : equipmentInventory.filter(eq => eq.category === eqFilter);

  const categoriesInInventory = ['All', ...new Set(equipmentInventory.map(eq => eq.category))];

  const totalRequested = Object.values(equipmentRequests).filter(v => v > 0).length;

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-[#C41E3A] mb-4">Resources &amp; Equipment</h3>
        <p className="text-sm text-gray-600 mb-6">
          Select required physical resources and ICT equipment
        </p>
      </div>

      <div className="grid grid-cols-1 2xl:grid-cols-2 gap-6">
        {/* Physical Resources */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-green-600" />
            <h4 className="font-medium">Physical Resources</h4>
          </div>

          <div className="border rounded-lg overflow-hidden">
            {physicalResources.map(r => (
              <ResourceRow
                key={r.id}
                id={`resource-${r.id}`}
                label={r.label}
                checked={selectedResources[r.id] || false}
                onToggle={() => handleResourceToggle(r.id)}
              />
            ))}

            <div className="border-t border-gray-200 my-1" />

            {quantityResources.map(r => (
              <ResourceRow
                key={r.id}
                id={`resource-${r.id}`}
                label={r.label}
                checked={selectedResources[r.id] || false}
                onToggle={() => handleResourceToggle(r.id)}
                qty={resourceQuantities[r.id]}
                onQtyChange={v => setResourceQuantities(prev => ({ ...prev, [r.id]: v }))}
                unit={r.unit}
              />
            ))}

            <div className="border-t border-gray-200 my-1" />

            <ResourceRow
              id="resource-other"
              label="Other (please specify)"
              checked={selectedResources['other'] || false}
              onToggle={() => handleResourceToggle('other')}
            />
            {selectedResources['other'] && (
              <div className="px-3 pb-2">
                <Input
                  placeholder="Specify other resource…"
                  value={otherResource}
                  onChange={e => setOtherResource(e.target.value)}
                  className="h-8 text-sm"
                />
              </div>
            )}
          </div>
        </div>

        {/* ICT Resources */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-blue-600" />
            <h4 className="font-medium">ICT Resources</h4>
          </div>

          <div className="border rounded-lg overflow-hidden">
            {ictResources.map(r => (
              <ResourceRow
                key={r.id}
                id={`ict-${r.id}`}
                label={r.label}
                checked={selectedICT[r.id] || false}
                onToggle={() => handleICTToggle(r.id)}
              />
            ))}

            <div className="border-t border-gray-200 my-1" />

            {ictQuantityResources.map(r => (
              <ResourceRow
                key={r.id}
                id={`ict-${r.id}`}
                label={r.label}
                checked={selectedICT[r.id] || false}
                onToggle={() => handleICTToggle(r.id)}
                qty={ictQuantities[r.id]}
                onQtyChange={v => setICTQuantities(prev => ({ ...prev, [r.id]: v }))}
                unit={r.unit}
              />
            ))}

            <div className="border-t border-gray-200 my-1" />

            <ResourceRow
              id="ict-other"
              label="Other (please specify)"
              checked={selectedICT['other'] || false}
              onToggle={() => handleICTToggle('other')}
            />
            {selectedICT['other'] && (
              <div className="px-3 pb-2">
                <Input
                  placeholder="Specify other ICT resource…"
                  value={otherICT}
                  onChange={e => setOtherICT(e.target.value)}
                  className="h-8 text-sm"
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Equipment Inventory — Table View */}
      <Card className="border-[#C41E3A]/30">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-[#C41E3A]">
            <Package className="w-5 h-5" />
            Equipment &amp; Inventory
            {totalRequested > 0 && (
              <Badge className="ml-auto bg-[#C41E3A] text-white">{totalRequested} item{totalRequested > 1 ? 's' : ''} requested</Badge>
            )}
          </CardTitle>
          <CardDescription>
            Select required equipment from GBMO inventory. Real-time availability shown.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-0">
          {/* Category filter tabs */}
          <div className="flex gap-1 flex-wrap mb-3">
            {categoriesInInventory.map(cat => (
              <Button
                key={cat}
                type="button"
                size="sm"
                variant={eqFilter === cat ? 'default' : 'outline'}
                onClick={() => setEqFilter(cat)}
                className={`h-7 text-xs px-3 ${eqFilter === cat ? 'bg-[#C41E3A] hover:bg-[#A01830] text-white border-transparent' : 'border-gray-200'}`}
              >
                {cat}
              </Button>
            ))}
          </div>

          {/* Table */}
          <div className="border rounded-lg overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="text-left text-xs font-semibold text-gray-600 py-2 pl-3 pr-2">Equipment</th>
                  <th className="text-center text-xs font-semibold text-gray-600 py-2 px-2">Available / Total</th>
                  <th className="text-left text-xs font-semibold text-gray-600 py-2 pl-2 pr-3">Request Qty</th>
                </tr>
              </thead>
              <tbody>
                {filteredInventory.length === 0 ? (
                  <tr><td colSpan={3} className="text-center py-8 text-gray-400 text-sm">No equipment in this category</td></tr>
                ) : (
                  filteredInventory.map(equipment => (
                    <EquipmentRow
                      key={equipment.id}
                      equipment={equipment}
                      requestedQty={equipmentRequests[equipment.id] || 0}
                      onChange={qty => handleEquipmentQuantityChange(equipment.id, qty)}
                    />
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Summary of selected */}
          {totalRequested > 0 && (
            <div className="mt-4 p-3 bg-rose-50 border border-rose-100 rounded-lg">
              <p className="text-xs font-semibold text-[#C41E3A] mb-2">Request Summary</p>
              <div className="space-y-1">
                {Object.entries(equipmentRequests).map(([eqId, qty]) => {
                  const eq = equipmentInventory.find(e => e.id === eqId);
                  if (!eq || qty === 0) return null;
                  return (
                    <div key={eqId} className="flex justify-between text-xs text-gray-700">
                      <span>{eq.name}</span>
                      <Badge variant="secondary" className="text-[10px]">{qty} units</Badge>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
