import type {
  searchBooksSchema,
  searchResultSchema,
} from '@schemas/search-books';
import type { z } from 'zod';

export type SearchBooks = z.infer<typeof searchBooksSchema>;

export type SearchResult = z.infer<typeof searchResultSchema>;
