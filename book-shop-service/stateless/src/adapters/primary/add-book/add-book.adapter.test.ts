import type { APIGatewayProxyEvent, Context } from 'aws-lambda';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// we mock the secondary adapters only, so everything else is the real handler
vi.mock('@adapters/secondary/bedrock-adapter', () => ({
  createEmbedding: vi.fn(async () => [0.1, -0.2]),
}));
vi.mock('@adapters/secondary/dynamodb-adapter', () => ({
  putItem: vi.fn(async () => undefined),
}));

import { createEmbedding } from '@adapters/secondary/bedrock-adapter';
import { putItem } from '@adapters/secondary/dynamodb-adapter';
import { handler } from './add-book.adapter';

const context = { awsRequestId: 'request-123' } as Context;

const book = {
  id: 'book-1',
  title: 'The Harbour',
  blurb: 'A seaside mystery',
  genre: 'Mystery',
  price: 9.99,
};

const apiEvent = (body: unknown = book) =>
  ({
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }) as APIGatewayProxyEvent;

beforeEach(() => {
  vi.clearAllMocks();
});

describe('add book handler', () => {
  it('embeds the title and blurb, and writes the book with its embedding', async () => {
    const response = await handler(apiEvent(), context);

    expect(createEmbedding).toHaveBeenCalledWith(
      'The Harbour\n\nA seaside mystery',
    );
    expect(putItem).toHaveBeenCalledWith(expect.any(String), {
      ...book,
      embedding: [0.1, -0.2],
    });
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toEqual({ book });
  });

  it('returns the cors header, so the browser can read the response', async () => {
    const response = await handler(apiEvent(), context);

    expect(response.headers).toEqual({
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': 'http://localhost:5173',
    });
  });

  it.each([
    ['a negative price', { ...book, price: -1 }],
    ['a price which is not a number', { ...book, price: '9.99' }],
    ['a blank blurb', { ...book, blurb: '  ' }],
    ['an unknown field', { ...book, author: 'Lee' }],
    ['a body that is not json', '{oops'],
    ['an empty body', ''],
  ])('returns a 400 for %s', async (_, body) => {
    const response = await handler(apiEvent(body), context);

    expect(response.statusCode).toBe(400);
    expect(response.headers).toHaveProperty('Access-Control-Allow-Origin');
    expect(createEmbedding).not.toHaveBeenCalled();
    expect(putItem).not.toHaveBeenCalled();
  });

  it('tells the caller which field is invalid', async () => {
    const response = await handler(apiEvent({ ...book, price: -1 }), context);

    expect(JSON.parse(response.body).message).toContain('body.price');
  });

  it('tells the caller when the body is not json', async () => {
    const response = await handler(apiEvent('{oops'), context);

    const { message } = JSON.parse(response.body);
    expect(message).toContain('Request body must be valid JSON');
    expect(message).not.toContain('expected object');
  });

  it('does not write the book when the embedding fails', async () => {
    vi.mocked(createEmbedding).mockRejectedValueOnce(new Error('boom'));

    const response = await handler(apiEvent(), context);

    expect(response.statusCode).toBe(500);
    expect(putItem).not.toHaveBeenCalled();
  });

  it('returns a generic 500 when dynamodb fails', async () => {
    vi.mocked(putItem).mockRejectedValueOnce(new Error('boom'));

    const response = await handler(apiEvent(), context);

    expect(response.statusCode).toBe(500);
    expect(response.headers).toHaveProperty('Access-Control-Allow-Origin');
    expect(response.body).not.toContain('boom');
  });
});
