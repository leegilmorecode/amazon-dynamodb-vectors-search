import type { bookSchema } from '@schemas/book';
import type { z } from 'zod';

export type Book = z.infer<typeof bookSchema>;
