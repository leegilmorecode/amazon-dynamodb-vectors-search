#!/usr/bin/env node

import * as cdk from 'aws-cdk-lib';

import { getEnvironmentConfig } from '../app-config';
import { BookShopServiceStatefulStack } from '../stateful/stateful';
import { BookShopServiceStatelessStack } from '../stateless/stateless';
import { getStage } from '../utils';

const stage = getStage(process.env.STAGE as string);
if (!stage) {
  throw new Error('STAGE must be set (i.e. STAGE=develop)');
}

const appConfig = getEnvironmentConfig(stage);

const app = new cdk.App();

const statefulStack = new BookShopServiceStatefulStack(
  app,
  `BookShopServiceStatefulStack${stage}`,
  {
    env: appConfig.env,
    stateful: appConfig.stateful,
    shared: appConfig.shared,
    stackName: `gilmore-books-service-${stage}-stateful`,
  },
);

new BookShopServiceStatelessStack(
  app,
  `BookShopServiceStatelessStack${stage}`,
  {
    env: appConfig.env,
    stateless: appConfig.stateless,
    stateful: appConfig.stateful,
    shared: appConfig.shared,
    table: statefulStack.table,
    stackName: `gilmore-books-service-${stage}-stateless`,
  },
);
