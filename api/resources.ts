import type { VercelRequest, VercelResponse } from '@vercel/node';
import { PrismaClient } from '@prisma/client';
import { verifyToken } from '../lib/auth.js';
import { expireOverduePendingReservations } from '../lib/expirationUtils.js';
import { computeInventoryAvailability, getUsableResourceQuantity } from '../lib/resourceAvailabilityUtils.js';

const prisma = new PrismaClient();

function getConditionCounts(resource: {
  quantity: number;
  goodQuantity: number;
  fairQuantity: number;
  underRepairQuantity: number;
  damagedQuantity: number;
  unrepairableQuantity: number;
}) {
  const hasBreakdown = resource.goodQuantity + resource.fairQuantity +
    resource.underRepairQuantity + resource.damagedQuantity +
    resource.unrepairableQuantity > 0;
  return {
    goodQuantity: hasBreakdown
      ? resource.goodQuantity
      : Math.max(0, resource.quantity - resource.underRepairQuantity -
        resource.damagedQuantity - resource.unrepairableQuantity),
    fairQuantity: resource.fairQuantity,
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const tokenUser = verifyToken(req);
  if (!tokenUser) return res.status(401).json({ error: 'Unauthorized' });

  // GET: list all resources (with per-date availability if dates provided)
  if (req.method === 'GET') {
    try {
      await expireOverduePendingReservations(prisma);
      const { dateStart, dateEnd, startDate, endDate, dates, dateTimes } = req.query;
      const effStart = (dateStart || startDate) ? String(dateStart || startDate) : undefined;
      const effEnd = (dateEnd || endDate) ? String(dateEnd || endDate) : undefined;

      if ((effStart && effEnd) || dates) {
        const { availabilityById, resources: enriched } = await computeInventoryAvailability(prisma, {
          startDate: effStart,
          endDate: effEnd,
          dates: dates ? String(dates) : undefined,
          dateTimes: dateTimes ? String(dateTimes) : undefined,
        });

        const withAvailability = enriched.map(r => ({
          id: r.id,
          name: r.name,
          category: r.category,
          quantity: r.quantity,
          ...getConditionCounts(r),
          needsRepairQuantity: r.underRepairQuantity,
          underRepairQuantity: r.underRepairQuantity,
          damagedQuantity: r.damagedQuantity,
          missingQuantity: r.unrepairableQuantity,
          unrepairableQuantity: r.unrepairableQuantity,
          available: availabilityById[r.id] ?? r.availableQuantity,
          condition: r.condition,
          location: r.location,
          notes: r.notes,
          managedBy: r.managedBy,
          rentalFee: r.rentalFee,
        }));

        return res.status(200).json(withAvailability);
      }

      const resources = await prisma.resource.findMany({
        orderBy: [{ category: 'asc' }, { name: 'asc' }],
      });

      // No dates: return with usable running totals
      const result = resources.map(r => ({
        id: r.id,
        name: r.name,
        category: r.category,
        quantity: r.quantity,
        ...getConditionCounts(r),
        needsRepairQuantity: r.underRepairQuantity,
        underRepairQuantity: r.underRepairQuantity,
        damagedQuantity: r.damagedQuantity,
        missingQuantity: r.unrepairableQuantity,
        unrepairableQuantity: r.unrepairableQuantity,
        // Without date context, still subtract damaged/repair from displayed available
        available: getUsableResourceQuantity(r),
        condition: r.condition,
        location: r.location,
        notes: r.notes,
        managedBy: r.managedBy,
        rentalFee: r.rentalFee,
      }));

      return res.status(200).json(result);
    } catch (error: any) {
      console.error('GET /api/resources error:', error);
      return res.status(500).json({ error: 'Failed to fetch resources', details: String(error) });
    }
  }

  // POST: create new resource (admin only)
  if (req.method === 'POST') {
    if (!['admin', 'staff'].includes((tokenUser as any).role)) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    try {
      const {
        name, category, quantity, condition, location, notes, managedBy, rentalFee,
        goodQuantity, fairQuantity, underRepairQuantity, damagedQuantity, unrepairableQuantity,
      } = req.body;
      if (!name || !category) return res.status(400).json({ error: 'name and category are required' });

      const parsedQuantity = Number(quantity ?? 1);
      const counts = [goodQuantity, fairQuantity, underRepairQuantity, damagedQuantity, unrepairableQuantity]
        .map(value => Number(value ?? 0));
      if (!Number.isInteger(parsedQuantity) || parsedQuantity < 0 ||
          counts.some(value => !Number.isInteger(value) || value < 0) ||
          (counts.some(value => value > 0) && counts.reduce((sum, value) => sum + value, 0) !== parsedQuantity)) {
        return res.status(400).json({ error: 'Condition counts must be non-negative integers that add up to the total quantity' });
      }
      const resource = await prisma.resource.create({
        data: {
          name,
          category,
          quantity: parsedQuantity,
          goodQuantity: counts[0],
          fairQuantity: counts[1],
          underRepairQuantity: counts[2],
          damagedQuantity: counts[3],
          unrepairableQuantity: counts[4],
          condition: condition || 'good',
          location,
          notes,
          managedBy: managedBy || (category === 'ict' ? 'ict' : 'gbmo'),
          ...(rentalFee !== undefined ? { rentalFee: Number(rentalFee) || 0 } : {}),
        },
      });
      return res.status(201).json(resource);
    } catch (error: any) {
      console.error('POST /api/resources error:', error);
      return res.status(500).json({ error: 'Failed to create resource', details: String(error) });
    }
  }

  // PATCH: update resource (admin only)
  if (req.method === 'PATCH') {
    if (!['admin', 'staff'].includes((tokenUser as any).role)) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    try {
      const {
        id, name, category, quantity, condition, location, notes,
        goodQuantity, fairQuantity, underRepairQuantity, damagedQuantity, unrepairableQuantity,
      } = req.body;
      if (!id) return res.status(400).json({ error: 'id is required' });

      const current = await prisma.resource.findUnique({ where: { id } });
      if (!current) return res.status(404).json({ error: 'Resource not found' });
      const nextQuantity = quantity === undefined ? current.quantity : Number(quantity);
      const countInputs = [goodQuantity, fairQuantity, underRepairQuantity, damagedQuantity, unrepairableQuantity];
      const suppliedBreakdown = countInputs.some(value => value !== undefined);
      const currentCounts = [
        current.goodQuantity, current.fairQuantity, current.underRepairQuantity,
        current.damagedQuantity, current.unrepairableQuantity,
      ];
      const nextCounts = countInputs.map((value, index) => Number(value ?? currentCounts[index]));
      if (!Number.isInteger(nextQuantity) || nextQuantity < 0 ||
          nextCounts.some(value => !Number.isInteger(value) || value < 0) ||
          (suppliedBreakdown && nextCounts.reduce((sum, value) => sum + value, 0) !== nextQuantity)) {
        return res.status(400).json({ error: 'Condition counts must be non-negative integers that add up to the total quantity' });
      }
      const resource = await prisma.resource.update({
        where: { id },
        data: {
          ...(name !== undefined && { name }),
          ...(category !== undefined && { category }),
          ...(quantity !== undefined && { quantity: nextQuantity }),
          ...(goodQuantity !== undefined && { goodQuantity: nextCounts[0] }),
          ...(fairQuantity !== undefined && { fairQuantity: nextCounts[1] }),
          ...(underRepairQuantity !== undefined && { underRepairQuantity: nextCounts[2] }),
          ...(damagedQuantity !== undefined && { damagedQuantity: nextCounts[3] }),
          ...(unrepairableQuantity !== undefined && { unrepairableQuantity: nextCounts[4] }),
          ...(condition !== undefined && { condition }),
          ...(location !== undefined && { location }),
          ...(notes !== undefined && { notes }),
        },
      });
      return res.status(200).json(resource);
    } catch (error: any) {
      console.error('PATCH /api/resources error:', error);
      return res.status(500).json({ error: 'Failed to update resource', details: String(error) });
    }
  }

  // PUT: Report Damage / Mark Repaired (admin/staff only)
  if (req.method === 'PUT') {
    if (!['admin', 'staff'].includes((tokenUser as any).role)) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    try {
      const { id, action, damagedQuantity, underRepairQuantity, unrepairableQuantity, repairedQuantity } = req.body;
      if (!id || !action) return res.status(400).json({ error: 'id and action are required' });

      const current = await prisma.resource.findUnique({ where: { id } });
      if (!current) return res.status(404).json({ error: 'Resource not found' });

      let updateData: any = {};

      if (action === 'report_damage') {
        // Admin sets how many are damaged/under repair/unrepairable
        if (damagedQuantity !== undefined) updateData.damagedQuantity = Math.max(0, parseInt(damagedQuantity));
        if (underRepairQuantity !== undefined) updateData.underRepairQuantity = Math.max(0, parseInt(underRepairQuantity));
        if (unrepairableQuantity !== undefined) {
          const newUnrepairable = Math.max(0, parseInt(unrepairableQuantity));
          // Permanently reduce quantity by new unrepairable items
          const addedUnrepairable = newUnrepairable - current.unrepairableQuantity;
          if (addedUnrepairable > 0) {
            updateData.quantity = Math.max(0, current.quantity - addedUnrepairable);
          }
          updateData.unrepairableQuantity = newUnrepairable;
        }
      } else if (action === 'mark_repaired') {
        // Move items from underRepair back to available stock
        const qty = Math.min(Math.max(0, parseInt(repairedQuantity) || 0), current.underRepairQuantity);
        updateData.underRepairQuantity = current.underRepairQuantity - qty;
        // Items are already in total quantity (they were never subtracted), just decrease underRepair count
      }

      const resource = await prisma.resource.update({ where: { id }, data: updateData });
      return res.status(200).json(resource);
    } catch (error: any) {
      console.error('PUT /api/resources error:', error);
      return res.status(500).json({ error: 'Failed to update damage info', details: String(error) });
    }
  }

  // DELETE: remove resource (admin only)
  if (req.method === 'DELETE') {
    if (!['admin'].includes((tokenUser as any).role)) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    try {
      const { id } = req.body;
      if (!id) return res.status(400).json({ error: 'id is required' });
      await prisma.resource.delete({ where: { id } });
      return res.status(200).json({ success: true });
    } catch (error: any) {
      console.error('DELETE /api/resources error:', error);
      return res.status(500).json({ error: 'Failed to delete resource', details: String(error) });
    }
  }

  return res.status(405).json({ message: 'Method not allowed' });
}
