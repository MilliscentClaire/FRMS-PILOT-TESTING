import type { VercelRequest, VercelResponse } from '@vercel/node';
import { PrismaClient } from '@prisma/client';
import { verifyToken } from '../lib/auth.js';
import { createFacilitySchema, updateFacilitySchema } from '../lib/schemas.js';

const prisma = new PrismaClient();

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const tokenUser = verifyToken(req);
  if (!tokenUser) return res.status(401).json({ error: 'Unauthorized' });
  if (req.method === 'GET') {
    try {
      const facilities = await prisma.facility.findMany({
        orderBy: { name: 'asc' }
      });
      return res.status(200).json(facilities);
    } catch (error: any) {
      return res.status(500).json({ error: 'Failed to fetch facilities' });
    }
  }

  if (req.method === 'POST') {
    try {
      const parsed = createFacilitySchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Validation failed', details: parsed.error.format() });
      }
      const { name, type, capacity, description, amenities, imageUrl } = parsed.data;
      const facility = await prisma.facility.create({
        data: { name, type, capacity, description, amenities, imageUrl },
      });
      return res.status(201).json(facility);
    } catch (error: any) {
      return res.status(500).json({ error: 'Failed to create facility' });
    }
  }

  // PATCH — update facility fields (name, type, capacity, isAvailable)
  if (req.method === 'PATCH') {
    try {
      const parsed = updateFacilitySchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Validation failed', details: parsed.error.format() });
      }
      const { id, ...updateData } = parsed.data;
      const facility = await prisma.facility.update({
        where: { id },
        data: updateData,
      });
      return res.status(200).json(facility);
    } catch (error: any) {
      if (error.code === 'P2025') {
        return res.status(404).json({ error: 'Facility not found' });
      }
      return res.status(500).json({ error: 'Failed to update facility' });
    }
  }

  // DELETE — soft-delete (default) or hard-delete
  if (req.method === 'DELETE') {
    try {
      const { id, hard } = req.body || {};
      if (!id) return res.status(400).json({ error: 'Facility ID is required' });

      if (hard) {
        // Check for linked reservations before hard-deleting
        const reservationCount = await prisma.reservation.count({ where: { facilityId: id } });
        if (reservationCount > 0) {
          return res.status(409).json({
            error: 'Cannot permanently delete facility with existing reservations. Use soft-delete instead.',
            reservationCount,
          });
        }
        // Also remove any blocked dates for this facility
        await prisma.blockedDate.deleteMany({ where: { facilityId: id } });
        await prisma.facility.delete({ where: { id } });
        return res.status(200).json({ message: 'Facility permanently deleted' });
      }

      // Soft-delete: set isAvailable = false
      const facility = await prisma.facility.update({
        where: { id },
        data: { isAvailable: false },
      });
      return res.status(200).json(facility);
    } catch (error: any) {
      if (error.code === 'P2025') {
        return res.status(404).json({ error: 'Facility not found' });
      }
      return res.status(500).json({ error: 'Failed to delete facility' });
    }
  }

  return res.status(405).json({ message: 'Method not allowed' });
}
