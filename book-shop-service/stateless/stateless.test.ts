import * as cdk from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { beforeAll, describe, expect, it } from 'vitest';

import { BookShopServiceStatefulStack } from '../stateful/stateful';
import { BookShopServiceStatelessStack } from './stateless';

let template: Template;

beforeAll(() => {
  const app = new cdk.App();
  const env = { account: '111111111111', region: 'eu-west-1' };
  const stateful = {
    tableName: 'gilmore-books-test',
    indexName: 'books-by-meaning',
    vectorDimensions: 1024,
  };
  const shared = {
    stage: 'test',
    serviceName: 'gilmore-books-service-test',
    metricNamespace: 'gilmore-books-test',
    logLevel: 'DEBUG' as const,
  };

  const statefulStack = new BookShopServiceStatefulStack(app, 'StatefulStack', {
    env,
    stateful,
    shared,
  });

  const stack = new BookShopServiceStatelessStack(app, 'StatelessStack', {
    env,
    stateful,
    shared,
    stateless: {
      memorySize: 512,
      timeoutSeconds: 25,
      modelId: 'amazon.titan-embed-text-v2:0',
      allowedOrigin: 'http://localhost:5173',
      throttlingRateLimit: 5,
      throttlingBurstLimit: 10,
    },
    table: statefulStack.table,
  });

  template = Template.fromStack(stack);
});

// the iam statements for the function whose policy is named after the construct id
const getStatements = (constructId: string) => {
  const [policy] = Object.entries(template.findResources('AWS::IAM::Policy'))
    .filter(([logicalId]) => logicalId.startsWith(constructId))
    .map(([, resource]) => resource);
  return policy.Properties.PolicyDocument.Statement;
};

const invokeModelStatement = {
  Effect: 'Allow',
  Action: 'bedrock:InvokeModel',
  Resource: {
    'Fn::Join': [
      '',
      [
        'arn:',
        { Ref: 'AWS::Partition' },
        ':bedrock:eu-west-1::foundation-model/amazon.titan-embed-text-v2:0',
      ],
    ],
  },
};

const xrayStatement = expect.objectContaining({
  Action: ['xray:PutTraceSegments', 'xray:PutTelemetryRecords'],
});

describe('the functions', () => {
  it.each(['gilmore-books-add-book-test', 'gilmore-books-search-books-test'])(
    '%s runs on node 24',
    (functionName) => {
      template.hasResourceProperties('AWS::Lambda::Function', {
        FunctionName: functionName,
        Runtime: 'nodejs24.x',
        Architectures: ['arm64'],
      });
    },
  );

  it.each(['gilmore-books-add-book-test', 'gilmore-books-search-books-test'])(
    '%s configures powertools, without logging the event',
    (functionName) => {
      template.hasResourceProperties('AWS::Lambda::Function', {
        FunctionName: functionName,
        TracingConfig: { Mode: 'Active' },
        Environment: {
          Variables: Match.objectLike({
            POWERTOOLS_SERVICE_NAME: 'gilmore-books-service-test',
            POWERTOOLS_LOG_LEVEL: 'DEBUG',
            POWERTOOLS_LOGGER_LOG_EVENT: 'false',
            POWERTOOLS_METRICS_NAMESPACE: 'gilmore-books-test',
          }),
        },
      });
    },
  );

  it('only lets add book write to the table', () => {
    expect(getStatements('AddBook')).toEqual([
      xrayStatement,
      invokeModelStatement,
      expect.objectContaining({ Action: 'dynamodb:PutItem' }),
    ]);
  });

  it('only lets search books search the vector index', () => {
    expect(getStatements('SearchBooks')).toEqual([
      xrayStatement,
      invokeModelStatement,
      expect.objectContaining({
        Action: 'dynamodb:SearchVectors',
        Resource: {
          'Fn::Join': ['', [expect.anything(), '/index/books-by-meaning']],
        },
      }),
    ]);
  });
});

describe('the api', () => {
  it.each([
    ['books', 'PUT', 'AddBook'],
    ['search', 'POST', 'SearchBooks'],
  ])('routes /%s (%s) to the %s function', (pathPart, method, constructId) => {
    const [resourceId] = Object.keys(
      template.findResources('AWS::ApiGateway::Resource', {
        Properties: { PathPart: pathPart },
      }),
    );
    const methods = Object.values(
      template.findResources('AWS::ApiGateway::Method', {
        Properties: { HttpMethod: method, ResourceId: { Ref: resourceId } },
      }),
    );

    expect(methods).toHaveLength(1);
    expect(JSON.stringify(methods[0].Properties.Integration.Uri)).toContain(
      `"${constructId}`,
    );
  });

  it('is throttled', () => {
    template.hasResourceProperties('AWS::ApiGateway::Stage', {
      MethodSettings: [
        Match.objectLike({ ThrottlingRateLimit: 5, ThrottlingBurstLimit: 10 }),
      ],
    });
  });

  it.each(['DEFAULT_4XX', 'DEFAULT_5XX'])(
    'adds the cors header to its own %s errors',
    (responseType) => {
      template.hasResourceProperties('AWS::ApiGateway::GatewayResponse', {
        ResponseType: responseType,
        ResponseParameters: {
          'gatewayresponse.header.Access-Control-Allow-Origin':
            "'http://localhost:5173'",
        },
      });
    },
  );
});
