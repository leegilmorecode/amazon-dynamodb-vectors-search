import * as cdk from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { beforeAll, describe, expect, it } from 'vitest';

import { BookShopServiceStatefulStack } from './stateful';

let template: Template;

beforeAll(() => {
  const app = new cdk.App();
  const stack = new BookShopServiceStatefulStack(app, 'StatefulStack', {
    env: { account: '111111111111', region: 'eu-west-1' },
    stateful: {
      tableName: 'gilmore-books-test',
      indexName: 'books-by-meaning',
      vectorDimensions: 1024,
    },
    shared: { stage: 'test' },
  });
  template = Template.fromStack(stack);
});

const getTable = () => {
  const [table] = Object.values(
    template.findResources('AWS::DynamoDB::GlobalTable'),
  );
  return table.Properties;
};

describe('the books table', () => {
  it('is on demand, which vector indexes need', () => {
    template.hasResourceProperties('AWS::DynamoDB::GlobalTable', {
      TableName: 'gilmore-books-test',
      BillingMode: 'PAY_PER_REQUEST',
      KeySchema: [{ AttributeName: 'id', KeyType: 'HASH' }],
    });
  });

  it('has a cosine vector index, filtered by genre and price', () => {
    expect(getTable().VectorIndexes).toEqual([
      {
        IndexName: 'books-by-meaning',
        Dimensions: 1024,
        DistanceFunction: 'COSINE',
        VectorAttribute: { AttributeName: 'embedding' },
        Projection: { ProjectionType: 'ALL' },
        SearchSchema: [
          { AttributeName: 'genre', SearchSchemaElementType: 'INLINE_FILTER' },
          { AttributeName: 'price', SearchSchemaElementType: 'INLINE_FILTER' },
        ],
      },
    ]);
  });

  it('defines the key and each attribute we filter on', () => {
    expect(getTable().AttributeDefinitions).toEqual([
      { AttributeName: 'id', AttributeType: 'S' },
      { AttributeName: 'genre', AttributeType: 'S' },
      { AttributeName: 'price', AttributeType: 'N' },
    ]);
  });
});
