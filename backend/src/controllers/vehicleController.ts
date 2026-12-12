import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../middleware/authMiddleware.js';
import { VehicleRepository } from '../repositories/vehicleRepository.js';

const vehicleSchema = z.object({
  plateNumber: z.string().min(3).max(20),
  make: z.string().min(1).max(100),
  modelName: z.string().min(1).max(100),
  year: z.number().int().min(1900).max(2100),
  color: z.string().max(50).optional(),
  vin: z.string().max(30).optional(),
});

export class VehicleController {
  constructor(private readonly vehicleRepository: VehicleRepository) {}

  getVehicles = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authReq = req as AuthenticatedRequest;
      const query = authReq.originalUrl.includes('/api/vehicles/me') && authReq.user?.role === 'customer'
        ? { customerId: authReq.user.sub }
        : req.query as Record<string, unknown>;
      const vehicles = await this.vehicleRepository.findAll(query);
      res.json({ success: true, data: vehicles });
    } catch (error) {
      next(error);
    }
  };

  createVehicle = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const parsed = vehicleSchema.parse(req.body);
      const vehicle = await this.vehicleRepository.create({ ...parsed, customer: req.user?.sub });
      res.status(201).json({ success: true, data: vehicle });
    } catch (error) {
      next(error);
    }
  };

  updateVehicle = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const existing = await this.vehicleRepository.findById(id);
      if (!existing) return res.status(404).json({ success: false, message: 'Vehicle not found' });
      if (existing.customer?.toString() !== req.user?.sub) return res.status(403).json({ success: false, message: 'Forbidden' });
      const parsed = vehicleSchema.partial().parse(req.body);
      const vehicle = await this.vehicleRepository.update(id, parsed);
      res.json({ success: true, data: vehicle });
    } catch (error) {
      next(error);
    }
    return undefined;
  };

  deleteVehicle = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const existing = await this.vehicleRepository.findById(id);
      if (!existing) return res.status(404).json({ success: false, message: 'Vehicle not found' });
      if (existing.customer?.toString() !== req.user?.sub) return res.status(403).json({ success: false, message: 'Forbidden' });
      await this.vehicleRepository.delete(id);
      res.json({ success: true, data: { id } });
    } catch (error) {
      next(error);
    }
    return undefined;
  };
}
