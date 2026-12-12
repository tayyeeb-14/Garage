import { Router } from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { VehicleController } from '../controllers/vehicleController.js';
import { VehicleRepository } from '../repositories/vehicleRepository.js';

const router = Router();
const vehicleRepository = new VehicleRepository();
const vehicleController = new VehicleController(vehicleRepository);

router.get('/', vehicleController.getVehicles);
router.get('/me', protect(['customer']), vehicleController.getVehicles);
router.post('/', protect(['customer']), vehicleController.createVehicle);
router.put('/:id', protect(['customer']), vehicleController.updateVehicle);
router.delete('/:id', protect(['customer']), vehicleController.deleteVehicle);

export default router;
