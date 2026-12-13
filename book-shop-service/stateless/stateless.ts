import * as path from 'node:path';

import * as cdk from 'aws-cdk-lib';
import * as apigateway from 'aws-cdk-lib/aws-apigateway';
import type * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as iam from 'aws-cdk-lib/aws-iam';
import type { Construct } from 'constructs';

import type { LogLevel } from '../app-config';
import { LambdaFunction, RestApi } from '../app-constructs';
import type { Stage } from '../types';
import { getRemovalPolicyFromStage } from '../utils';

export interface StatelessStackProps extends cdk.StackProps {
  stateless: {
    memorySize: number;
    timeoutSeconds: number;
    modelId: string;
    allowedOrigin: string;
    throttlingRateLimit: number;
    throttlingBurstLimit: number;
  };
  shared: {
    stage: Stage | string;
    serviceName: string;
    metricNamespace: string;
    logLevel: LogLevel;
  };
  stateful: {
    tableName: string;
    indexName: string;
    vectorDimensions: number;
  };
  table: dynamodb.ITableV2;
}

export class BookShopServiceStatelessStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: StatelessStackProps) {
    super(scope, id, props);

    const {
      shared: { stage, serviceName, metricNamespace, logLevel },
      stateless: {
        memorySize,
        timeoutSeconds,
        modelId,
        allowedOrigin,
        throttlingRateLimit,
        throttlingBurstLimit,
      },
      stateful: { tableName, indexName, vectorDimensions },
      table,
    } = props;

    const removalPolicy = getRemovalPolicyFromStage(stage);
    const timeout = cdk.Duration.seconds(timeoutSeconds);

    const lambdaEnvironment = {
      STAGE: stage,
      TABLE_NAME: tableName,
      MODEL_ID: modelId,
      VECTOR_DIMENSIONS: vectorDimensions.toString(),
      ALLOWED_ORIGIN: allowedOrigin,
      POWERTOOLS_SERVICE_NAME: serviceName,
      POWERTOOLS_LOG_LEVEL: logLevel,
      POWERTOOLS_LOGGER_LOG_EVENT: 'false',
      POWERTOOLS_METRICS_NAMESPACE: metricNamespace,
      POWERTOOLS_TRACE_ENABLED: 'true',
      POWERTOOLS_TRACER_CAPTURE_HTTPS_REQUESTS: 'true',
      POWERTOOLS_TRACER_CAPTURE_RESPONSE: 'true',
      POWERTOOLS_TRACER_CAPTURE_ERROR: 'true',
    };

    // the add book function, which embeds a book and writes it to the books table
    const { function: addBookFunction } = new LambdaFunction(this, 'AddBook', {
      functionName: `gilmore-books-add-book-${stage}`,
      description: `Gilmore Books add book ${stage}`,
      entry: path.join(
        __dirname,
        './src/adapters/primary/add-book/add-book.adapter.ts',
      ),
      removalPolicy,
      timeout,
      memorySize,
      environment: lambdaEnvironment,
    });

    // the search books function, which embeds the search and finds the closest books
    const { function: searchBooksFunction } = new LambdaFunction(
      this,
      'SearchBooks',
      {
        functionName: `gilmore-books-search-books-${stage}`,
        description: `Gilmore Books search books ${stage}`,
        entry: path.join(
          __dirname,
          './src/adapters/primary/search-books/search-books.adapter.ts',
        ),
        removalPolicy,
        timeout,
        memorySize,
        environment: {
          ...lambdaEnvironment,
          INDEX_NAME: indexName,
        },
      },
    );

    // both functions create embeddings with the same model
    const invokeModelPolicy = new iam.PolicyStatement({
      actions: ['bedrock:InvokeModel'],
      resources: [
        this.formatArn({
          service: 'bedrock',
          account: '', // foundation models are owned by aws, so have no account id
          resource: 'foundation-model',
          resourceName: modelId,
        }),
      ],
    });
    addBookFunction.addToRolePolicy(invokeModelPolicy);
    searchBooksFunction.addToRolePolicy(invokeModelPolicy);

    // give the add book function access to write to the books table
    table.grant(addBookFunction, 'dynamodb:PutItem');

    // give the search books function access to search the vector index only. there is no
    // grant for this on the L2 yet
    searchBooksFunction.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['dynamodb:SearchVectors'],
        resources: [`${table.tableArn}/index/${indexName}`],
      }),
    );

    // the api the ui calls. note: it's public with no authentication, as this is a demo
    const { api } = new RestApi(this, 'Books', {
      restApiName: serviceName,
      description: `Gilmore Books api ${stage}`,
      allowedOrigin,
      allowedMethods: ['PUT', 'POST'],
      throttlingRateLimit,
      throttlingBurstLimit,
    });

    // PUT /books
    api.root
      .addResource('books')
      .addMethod('PUT', new apigateway.LambdaIntegration(addBookFunction));

    // POST /search
    api.root
      .addResource('search')
      .addMethod('POST', new apigateway.LambdaIntegration(searchBooksFunction));

    new cdk.CfnOutput(this, 'ApiUrl', {
      description: 'The books api url (set it as VITE_API_URL for the ui)',
      value: api.url,
    });
  }
}
