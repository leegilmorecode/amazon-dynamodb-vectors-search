import { Region, Stage } from '../types';

export type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';

export interface EnvironmentConfig {
  shared: {
    stage: Stage | string;
    serviceName: string;
    // the cloudwatch namespace our functions publish their custom metrics to
    metricNamespace: string;
    logLevel: LogLevel;
  };
  env: {
    // the aws account id (12 digits) the stage deploys to
    account: string;
    region: string;
  };
  stateless: {
    // the memory size of our functions in mb
    memorySize: number;
    // how long our functions can run. api gateway gives up after 29 seconds, so keep
    // this under it
    timeoutSeconds: number;
    // the bedrock model which turns books and searches into embeddings
    modelId: string;
    // the only browser origin which can call the api (cors)
    allowedOrigin: string;
    // how many requests per second the api allows (steady state, and in a burst)
    throttlingRateLimit: number;
    throttlingBurstLimit: number;
  };
  stateful: {
    tableName: string;
    // the name of the vector index on the books table
    indexName: string;
    // the length of each embedding. the index and the model must agree on this, and
    // titan text embeddings v2 supports 256, 512 or 1024
    vectorDimensions: number;
  };
}

// todo: replace these placeholder account ids with your own before deploying. cdk will
// refuse to deploy a stage whose account doesn't match the credentials you deploy with
const accounts: Record<Stage, string> = {
  [Stage.develop]: '111111111111',
  [Stage.test]: '222222222222',
  [Stage.staging]: '333333333333',
  [Stage.prod]: '444444444444',
};

// we pin the region to dublin (check vector search and the model are available in your region)
const region = Region.dublin;

// changing the model means embedding every book again, as embeddings from different
// models can't be compared
const embeddingModelId = 'amazon.titan-embed-text-v2:0';

// the ui only runs locally (npm run dev) in this demo
const localOrigin = 'http://localhost:5173';

export const getEnvironmentConfig = (stage: string): EnvironmentConfig => {
  switch (stage) {
    case Stage.test:
      return {
        shared: {
          stage: Stage.test,
          serviceName: `gilmore-books-service-${Stage.test}`,
          metricNamespace: `gilmore-books-${Stage.test}`,
          logLevel: 'DEBUG',
        },
        env: { account: accounts[Stage.test], region },
        stateless: {
          memorySize: 512,
          timeoutSeconds: 25,
          modelId: embeddingModelId,
          allowedOrigin: localOrigin,
          throttlingRateLimit: 5,
          throttlingBurstLimit: 10,
        },
        stateful: {
          tableName: `gilmore-books-${Stage.test}`,
          indexName: 'books-by-meaning',
          vectorDimensions: 1024,
        },
      };
    case Stage.staging:
      return {
        shared: {
          stage: Stage.staging,
          serviceName: `gilmore-books-service-${Stage.staging}`,
          metricNamespace: `gilmore-books-${Stage.staging}`,
          logLevel: 'INFO',
        },
        env: { account: accounts[Stage.staging], region },
        stateless: {
          memorySize: 1024,
          timeoutSeconds: 25,
          modelId: embeddingModelId,
          allowedOrigin: localOrigin,
          throttlingRateLimit: 5,
          throttlingBurstLimit: 10,
        },
        stateful: {
          tableName: `gilmore-books-${Stage.staging}`,
          indexName: 'books-by-meaning',
          vectorDimensions: 1024,
        },
      };
    case Stage.prod:
      return {
        shared: {
          stage: Stage.prod,
          serviceName: `gilmore-books-service-${Stage.prod}`,
          metricNamespace: `gilmore-books-${Stage.prod}`,
          logLevel: 'INFO',
        },
        env: { account: accounts[Stage.prod], region },
        stateless: {
          memorySize: 1024,
          timeoutSeconds: 25,
          modelId: embeddingModelId,
          allowedOrigin: localOrigin,
          throttlingRateLimit: 5,
          throttlingBurstLimit: 10,
        },
        stateful: {
          tableName: `gilmore-books-${Stage.prod}`,
          indexName: 'books-by-meaning',
          vectorDimensions: 1024,
        },
      };
    case Stage.develop:
      return {
        shared: {
          stage: Stage.develop,
          serviceName: `gilmore-books-service-${Stage.develop}`,
          metricNamespace: `gilmore-books-${Stage.develop}`,
          logLevel: 'DEBUG',
        },
        env: { account: accounts[Stage.develop], region },
        stateless: {
          memorySize: 512,
          timeoutSeconds: 25,
          modelId: embeddingModelId,
          allowedOrigin: localOrigin,
          throttlingRateLimit: 5,
          throttlingBurstLimit: 10,
        },
        stateful: {
          tableName: `gilmore-books-${Stage.develop}`,
          indexName: 'books-by-meaning',
          vectorDimensions: 1024,
        },
      };
    default:
      // ephemeral environments (i.e. pr-123 or feature branches)
      return {
        shared: {
          stage: stage,
          serviceName: `gilmore-books-service-${stage}`,
          metricNamespace: `gilmore-books-${stage}`,
          logLevel: 'DEBUG',
        },
        // ephemeral environments deploy to the develop account
        env: { account: accounts[Stage.develop], region },
        stateless: {
          memorySize: 512,
          timeoutSeconds: 25,
          modelId: embeddingModelId,
          allowedOrigin: localOrigin,
          throttlingRateLimit: 5,
          throttlingBurstLimit: 10,
        },
        stateful: {
          tableName: `gilmore-books-${stage}`,
          indexName: 'books-by-meaning',
          vectorDimensions: 1024,
        },
      };
  }
};
