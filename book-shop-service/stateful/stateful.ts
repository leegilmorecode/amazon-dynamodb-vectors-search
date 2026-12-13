import * as cdk from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';

import type { Construct } from 'constructs';
import { DynamoDbTable } from '../app-constructs';
import type { Stage } from '../types';
import { getRemovalPolicyFromStage } from '../utils';

export interface StatefulStackProps extends cdk.StackProps {
  stateful: {
    tableName: string;
    indexName: string;
    vectorDimensions: number;
  };
  shared: {
    stage: Stage | string;
  };
}

export class BookShopServiceStatefulStack extends cdk.Stack {
  public readonly table: dynamodb.TableV2;

  constructor(scope: Construct, id: string, props: StatefulStackProps) {
    super(scope, id, props);

    const {
      stateful: { tableName, indexName, vectorDimensions },
      shared: { stage },
    } = props;

    // create the books table, with a vector index so we can search the books by meaning.
    // genre and price are inline filters, so they are applied during the vector search
    this.table = new DynamoDbTable(this, 'BooksTable', {
      tableName,
      partitionKey: {
        name: 'id',
        type: dynamodb.AttributeType.STRING,
      },
      vectorIndexes: [
        {
          indexName,
          vectorAttributeName: 'embedding',
          dimensions: vectorDimensions,
          distanceFunction: 'COSINE',
          inlineFilters: [
            { name: 'genre', type: dynamodb.AttributeType.STRING },
            { name: 'price', type: dynamodb.AttributeType.NUMBER },
          ],
        },
      ],
      removalPolicy: getRemovalPolicyFromStage(stage),
    }).table;

    new cdk.CfnOutput(this, 'TableName', {
      description: 'The books table the add book function writes to',
      value: this.table.tableName,
    });
  }
}
