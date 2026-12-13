import { z } from 'zod';

export const genreSchema = z.string().trim().min(1).max(100);

// prices are in pounds (not pence)
export const priceSchema = z.number().min(0).max(100_000);

export const bookSchema = z.strictObject({
  id: z.string().trim().min(1).max(100),
  title: z.string().trim().min(1).max(200),
  blurb: z.string().trim().min(1).max(4000),
  genre: genreSchema,
  price: priceSchema,
});
