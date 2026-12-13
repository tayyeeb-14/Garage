import { z } from 'zod';

const coordinateRefinement = <T extends z.ZodRawShape>(schema: z.ZodObject<T>) => schema.superRefine((address, context) => {
  const hasLatitude = address.latitude !== undefined;
  const hasLongitude = address.longitude !== undefined;
  if (hasLatitude !== hasLongitude) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Latitude and longitude must be provided together',
      path: [hasLatitude ? 'longitude' : 'latitude'],
    });
  }
});

export const addressDetailsFields = {
  formattedAddress: z.string().trim().min(3).max(500).optional(),
  label: z.string().trim().min(1).max(50).optional(),
  houseNumber: z.string().trim().max(100).optional(),
  street: z.string().trim().max(250).optional(),
  line1: z.string().trim().min(3).max(250),
  line2: z.string().trim().max(250).optional(),
  landmark: z.string().trim().max(250).optional(),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  postalCode: z.string().trim().max(20).optional(),
  country: z.string().trim().max(100).optional(),
  latitude: z.number().finite().min(-90).max(90).optional(),
  longitude: z.number().finite().min(-180).max(180).optional(),
};

export const addressDetailsSchema = coordinateRefinement(z.object(addressDetailsFields));

export const savedAddressSchema = coordinateRefinement(z.object({
  id: z.string().optional(),
  isDefault: z.boolean().optional(),
  ...addressDetailsFields,
}));
