// check the region you pick supports dynamodb vector search and the bedrock embedding
// model before deploying
export enum Region {
  dublin = 'eu-west-1',
  london = 'eu-west-2',
  virginia = 'us-east-1',
  ohio = 'us-east-2',
  oregon = 'us-west-2',
}

export enum Stage {
  develop = 'develop',
  staging = 'staging',
  prod = 'prod',
  test = 'test',
}
