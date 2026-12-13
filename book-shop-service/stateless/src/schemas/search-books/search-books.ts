import { bookSchema, genreSchema, priceSchema } from '@schemas/book';
import { z } from 'zod';

export const searchBooksSchema = z.strictObject({
  query: z.string().trim().min(1).max(4000),
  genre: genreSchema.optional(),
  maxPrice: priceSchema.optional(),
});

export const searchResultSchema = z.strictObject({
  ...bookSchema.shape,
  // the cosine distance between the search and the book (lower is closer)
  score: z.number(),
});
