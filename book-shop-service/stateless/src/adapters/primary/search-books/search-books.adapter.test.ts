import type { APIGatewayProxyEvent, Context } from 'aws-lambda';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const book = {
  id: 'book-1',
  title: 'The Harbour',
  blurb: 'A seaside mystery',
  genre: 'Mystery',
  price: 9.99,
};

// we mock the secondary adapters only, so everything else is the real handler
vi.mock('@adapters/secondary/bedrock-adapter', () => ({
  createEmbedding: vi.fn(async () => [0.1, -0.2]),
}));
vi.mock('@adapters/secondary/dynamodb-adapter', () => ({
  searchVectors: vi.fn(async () => [{ ...book, score: 0.15 }]),
}));

import { createEmbedding } from '@adapters/secondary/bedrock-adapter';
import { searchVectors } from '@adapters/secondary/dynamodb-adapter';
import { handler } from './search-books.adapter';

const context = { awsRequestId: 'request-123' } as Context;

const apiEvent = (body: unknown) =>
  ({
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }) as APIGatewayProxyEvent;

beforeEach(() => {
  vi.clearAllMocks();
});

describe('search books handler', () => {
  it('searches with the embedding of the query and returns the matches', async () => {
    const response = await handler(apiEvent({ query: 'cosy coast' }), context);

    expect(createEmbedding).toHaveBeenCalledWith('cosy coast');
    expect(searchVectors).toHaveBeenCalledWith(
      expect.objectContaining({ searchVector: [0.1, -0.2], topK: 10 }),
    );
    expect(response.statusCode).toBe(200);
    expect(response.headers).toHaveProperty('Access-Control-Allow-Origin');
    expect(JSON.parse(response.body)).toEqual({
      results: [{ ...book, score: 0.15 }],
    });
  });

  it('never asks for the embedding to be returned', async () => {
    await handler(apiEvent({ query: 'cosy coast' }), context);

    expect(searchVectors).toHaveBeenCalledWith(
      expect.objectContaining({
        attributes: ['id', 'title', 'blurb', 'genre', 'price'],
      }),
    );
  });

  it('passes both filters to the search, including a maximum price of zero', async () => {
    await handler(
      apiEvent({ query: 'cosy coast', genre: 'Mystery', maxPrice: 0 }),
      context,
    );

    expect(searchVectors).toHaveBeenCalledWith(
      expect.objectContaining({
        filters: [
          { attribute: 'genre', operator: '=', value: 'Mystery' },
          { attribute: 'price', operator: '<=', value: 0 },
        ],
      }),
    );
  });

  it.each([
    ['a blank query', { query: ' ' }],
    ['no query', {}],
    [
      'a maximum price which is not a number',
      { query: 'hello', maxPrice: '10' },
    ],
    ['a body that is not json', '{oops'],
  ])('returns a 400 for %s', async (_, body) => {
    const response = await handler(apiEvent(body), context);

    expect(response.statusCode).toBe(400);
    expect(createEmbedding).not.toHaveBeenCalled();
    expect(searchVectors).not.toHaveBeenCalled();
  });

  it.each([
    ['has no score', { ...book, score: undefined }],
    ['is missing a field', { id: 'book-1', score: 0.1 }],
  ])('returns a 500 (not a 400) when a match %s', async (_, item) => {
    vi.mocked(searchVectors).mockResolvedValueOnce([item]);

    const response = await handler(apiEvent({ query: 'cosy coast' }), context);

    expect(response.statusCode).toBe(500);
  });

  it('returns a generic 500 when dynamodb fails', async () => {
    vi.mocked(searchVectors).mockRejectedValueOnce(new Error('boom'));

    const response = await handler(apiEvent({ query: 'cosy coast' }), context);

    expect(response.statusCode).toBe(500);
    expect(response.headers).toHaveProperty('Access-Control-Allow-Origin');
    expect(response.body).not.toContain('boom');
  });
});
