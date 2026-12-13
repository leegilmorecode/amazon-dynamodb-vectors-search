import * as cdk from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';

import { Construct } from 'constructs';

interface VectorIndexProps {
  /**
   * The vector index name
   */
  indexName: string;
  /**
   * The attribute which holds the embedding (a list of numbers)
   */
  vectorAttributeName: string;
  /**
   * The length of each embedding
   */
  dimensions: number;
  /**
   * How the distance between two embeddings is measured
   */
  distanceFunction: 'COSINE';
  /**
   * The attributes a search can filter on
   */
  inlineFilters?: dynamodb.Attribute[];
}

interface DynamoDbTableProps extends Pick<
  dynamodb.TablePropsV2,
  | 'removalPolicy'
  | 'partitionKey'
  | 'sortKey'
  | 'tableName'
  | 'globalSecondaryIndexes'
> {
  /**
   * The partition key attribute for the table
   */
  partitionKey: dynamodb.Attribute;
  /**
   * The sort key attribute for the table
   */
  sortKey?: dynamodb.Attribute;
  /**
   * The removal policy for the table
   */
  removalPolicy: cdk.RemovalPolicy;
  /**
   * The table name
   */
  tableName: string;
  /**
   * Any global secondary indexes for the table
   */
  globalSecondaryIndexes?: dynamodb.GlobalSecondaryIndexPropsV2[];
  /**
   * Any vector indexes for the table
   */
  vectorIndexes?: VectorIndexProps[];
}

type FixedDynamoDbTableProps = Omit<
  dynamodb.TablePropsV2,
  | 'removalPolicy'
  | 'partitionKey'
  | 'sortKey'
  | 'tableName'
  | 'globalSecondaryIndexes'
>;

export class DynamoDbTable extends Construct {
  public readonly table: dynamodb.TableV2;

  constructor(scope: Construct, id: string, props: DynamoDbTableProps) {
    super(scope, id);

    const { vectorIndexes = [], ...customProps } = props;

    // these are our fixed props which every table in our org gets
    const fixedProps: FixedDynamoDbTableProps = {
      billing: dynamodb.Billing.onDemand(),
      encryption: dynamodb.TableEncryptionV2.awsManagedKey(),
      pointInTimeRecoverySpecification: {
        pointInTimeRecoveryEnabled: true,
      },
    };

    this.table = new dynamodb.TableV2(this, `${id}Table`, {
      // fixed props
      ...fixedProps,
      // custom props
      ...customProps,
    });

    if (vectorIndexes.length > 0) this.addVectorIndexes(vectorIndexes);
  }

  // the TableV2 L2 doesn't support vector indexes yet, so we set them on its L1
  private addVectorIndexes(vectorIndexes: VectorIndexProps[]): void {
    const cfnTable = this.table.node.defaultChild as dynamodb.CfnGlobalTable;

    cfnTable.vectorIndexes = vectorIndexes.map(
      ({
        indexName,
        vectorAttributeName,
        dimensions,
        distanceFunction,
        inlineFilters = [],
      }) => ({
        indexName,
        vectorAttribute: { attributeName: vectorAttributeName },
        dimensions,
        distanceFunction,
        projection: { projectionType: dynamodb.ProjectionType.ALL },
        searchSchema: inlineFilters.map(({ name }) => ({
          attributeName: name,
          searchSchemaElementType: 'INLINE_FILTER',
        })),
      }),
    );

    // dynamodb needs a definition for every attribute we filter on, as well as the keys
    // (which the L2 has already defined)
    const definitions: dynamodb.CfnGlobalTable.AttributeDefinitionProperty[] =
      cdk.Stack.of(this).resolve(cfnTable.attributeDefinitions);

    const filters = vectorIndexes
      .flatMap(({ inlineFilters = [] }) => inlineFilters)
      .map(({ name, type }) => ({ attributeName: name, attributeType: type }));

    cfnTable.attributeDefinitions = [
      ...new Map(
        [...definitions, ...filters].map((definition) => [
          definition.attributeName,
          definition,
        ]),
      ).values(),
    ];
  }
}
