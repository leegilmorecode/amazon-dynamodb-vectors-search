import { createEmbedding } from '@adapters/secondary/bedrock-adapter';
import { searchVectors } from '@adapters/secondary/dynamodb-adapter';
import { config } from '@config';
import type { SearchBooks, SearchResult } from '@dto/search-books';
import { bookSchema } from '@schemas/book';
import { searchResultSchema } from '@schemas/search-books';
import { logger } from '@shared';
import { z } from 'zod';

const tableName = config.get('tableName');
const indexName = config.get('indexName');

const maxResults = 10;

export async function searchBooksUseCase({
  query,
  genre,
  maxPrice,
}: SearchBooks): Promise<SearchResult[]> {
  // the search must be embedded with the same model as the books to be comparable
  const searchVector = await createEmbedding(query);

  const items = await searchVectors({
    tableName,
    indexName,
    searchVector,
    topK: maxResults,
    // everything except the embedding, which is large and no use to the caller
    attributes: Object.keys(bookSchema.shape),
    filters: [
      { attribute: 'genre', operator: '=', value: genre },
      { attribute: 'price', operator: '<=', value: maxPrice },
    ],
  });

  // we parse rather than validate, as a bad item in the table is our error (a 500) and
  // not the caller's (a 400)
  const results = z.array(searchResultSchema).parse(items);

  // we don't log the query, as people can type anything into a search
  logger.info('books searched', {
    genre,
    maxPrice,
    resultCount: results.length,
  });

  return results;
}
