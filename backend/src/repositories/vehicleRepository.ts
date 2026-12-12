import { Vehicle } from '../models/Vehicle.js';

export class VehicleRepository {
  async findAll(query: Record<string, unknown> = {}) {
    const filter: Record<string, unknown> = {};
    if (query.customerId) {
      filter.customer = query.customerId;
    }
    return Vehicle.find(filter).sort({ createdAt: -1 }).lean();
  }

  async findById(id: string) {
    return Vehicle.findById(id).lean();
  }

  async create(data: Record<string, unknown>) {
    return Vehicle.create(data);
  }

  async update(id: string, data: Record<string, unknown>) {
    return Vehicle.findByIdAndUpdate(id, data, { new: true, runValidators: true }).lean();
  }

  async delete(id: string) {
    return Vehicle.findByIdAndDelete(id).lean();
  }
}
