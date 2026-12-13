import {
  DynamoDBDocumentClient,
  PutCommand,
  SearchVectorsCommand,
} from '@aws-sdk/lib-dynamodb';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { putItem, searchVectors } from './dynamodb-adapter';

const send = vi.spyOn(DynamoDBDocumentClient.prototype, 'send');

const search = {
  tableName: 'books',
  indexName: 'books-by-meaning',
  searchVector: [0.1, -0.2],
  topK: 10,
  attributes: ['id', 'genre', 'price'],
};

beforeEach(() => {
  send.mockReset();
  send.mockImplementation(async () => ({}));
});

describe('putItem', () => {
  it('writes the item to the table', async () => {
    const item = { id: 'book-1', embedding: [0.1, -0.2] };

    await putItem('books', item);

    const command = send.mock.calls[0][0];
    expect(command).toBeInstanceOf(PutCommand);
    expect(command.input).toEqual({ TableName: 'books', Item: item });
  });
});

describe('searchVectors', () => {
  it('searches the index with the filters', async () => {
    await searchVectors({
      ...search,
      filters: [
        { attribute: 'genre', operator: '=', value: 'Mystery' },
        { attribute: 'price', operator: '<=', value: 0 },
      ],
    });

    const command = send.mock.calls[0][0];
    expect(command).toBeInstanceOf(SearchVectorsCommand);
    expect(command.input).toEqual({
      TableName: 'books',
      IndexName: 'books-by-meaning',
      SearchVector: [0.1, -0.2],
      TopK: 10,
      ProjectionExpression: '#id, #genre, #price',
      ExpressionAttributeNames: {
        '#id': 'id',
        '#genre': 'genre',
        '#price': 'price',
      },
      SearchConditionExpression: '#genre = :genre AND #price <= :price',
      ExpressionAttributeValues: { ':genre': 'Mystery', ':price': 0 },
    });
  });

  it('leaves out the filter expressions when there are no filters', async () => {
    await searchVectors({
      ...search,
      filters: [{ attribute: 'genre', operator: '=', value: undefined }],
    });

    const { input } = send.mock.calls[0][0];
    expect(input).not.toHaveProperty('SearchConditionExpression');
    expect(input).not.toHaveProperty('ExpressionAttributeValues');
  });

  it('returns each item with its score', async () => {
    send.mockImplementationOnce(async () => ({
      SearchResults: [{ Item: { id: 'book-1', price: 9.99 }, Score: 0.15 }],
    }));

    await expect(searchVectors({ ...search, filters: [] })).resolves.toEqual([
      { id: 'book-1', price: 9.99, score: 0.15 },
    ]);
  });

  it('returns no items when nothing matches', async () => {
    await expect(searchVectors({ ...search, filters: [] })).resolves.toEqual(
      [],
    );
  });
});
