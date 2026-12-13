import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  PutCommand,
  SearchVectorsCommand,
} from '@aws-sdk/lib-dynamodb';
import { config } from '@config';
import { logger } from '@shared/logger';

// the client is created once per execution environment and reused across invocations
const client = DynamoDBDocumentClient.from(
  new DynamoDBClient({ region: config.get('region') }),
  {
    marshallOptions: { removeUndefinedValues: true },
  },
);

/**
 * Writes the item, replacing any item with the same key.
 */
export async function putItem<T extends Record<string, unknown>>(
  tableName: string,
  item: T,
): Promise<void> {
  await client.send(
    new PutCommand({
      TableName: tableName,
      Item: item,
    }),
  );

  logger.debug('item written', { tableName });
}

export interface VectorFilter {
  attribute: string;
  operator: '=' | '<=';
  // a filter without a value is ignored
  value?: string | number;
}

interface SearchVectorsOptions {
  tableName: string;
  indexName: string;
  searchVector: number[];
  // how many of the closest items to return
  topK: number;
  // the attributes to return for each item
  attributes: string[];
  // the attributes filtered on must be inline filters on the index
  filters: VectorFilter[];
}

/**
 * Finds the items closest in meaning to the search vector, with the closest first.
 * Each item is returned with its score (the distance from the search vector).
 */
export async function searchVectors({
  tableName,
  indexName,
  searchVector,
  topK,
  attributes,
  filters,
}: SearchVectorsOptions): Promise<Record<string, unknown>[]> {
  const activeFilters = filters.filter(({ value }) => value !== undefined);

  // every attribute has a placeholder, so none can clash with a dynamodb reserved word
  const names = new Set([
    ...attributes,
    ...activeFilters.map(({ attribute }) => attribute),
  ]);

  const { SearchResults = [] } = await client.send(
    new SearchVectorsCommand({
      TableName: tableName,
      IndexName: indexName,
      SearchVector: searchVector,
      TopK: topK,
      ProjectionExpression: attributes.map((name) => `#${name}`).join(', '),
      ExpressionAttributeNames: Object.fromEntries(
        [...names].map((name) => [`#${name}`, name]),
      ),
      // dynamodb rejects empty expressions, so we leave them out when there are no filters
      ...(activeFilters.length > 0 && {
        SearchConditionExpression: activeFilters
          .map(
            ({ attribute, operator }) =>
              `#${attribute} ${operator} :${attribute}`,
          )
          .join(' AND '),
        ExpressionAttributeValues: Object.fromEntries(
          activeFilters.map(({ attribute, value }) => [`:${attribute}`, value]),
        ),
      }),
    }),
  );

  logger.debug('vectors searched', {
    tableName,
    indexName,
    resultCount: SearchResults.length,
  });

  return SearchResults.map(({ Item, Score }) => ({ ...Item, score: Score }));
}
