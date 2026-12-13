import { createEmbedding } from '@adapters/secondary/bedrock-adapter';
import { putItem } from '@adapters/secondary/dynamodb-adapter';
import { config } from '@config';
import type { Book } from '@dto/book';
import { logger } from '@shared';

const tableName = config.get('tableName');

export async function addBookUseCase(book: Book): Promise<Book> {
  // the title and blurb are what people search by meaning. the genre and price are
  // filters, so they aren't part of the embedding
  const embedding = await createEmbedding(`${book.title}\n\n${book.blurb}`);

  // adding a book with an existing id replaces it. the vector index is updated
  // asynchronously, so the book can take a little time to appear in a search
  await putItem(tableName, { ...book, embedding });

  logger.info('book added', {
    bookId: book.id,
    genre: book.genre,
    price: book.price,
  });

  return book;
}
