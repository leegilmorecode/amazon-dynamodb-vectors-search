# Amazon DynamoDB Vector Search

Gilmore Books is a small semantic-search example built with DynamoDB vector indexes, Amazon Bedrock Titan Text Embeddings V2, TypeScript and the AWS CDK. Search for a book by meaning, optionally filtering by genre and maximum price.

![image](./docs/images/cover.png)

> This is a learning example, not production-ready. The API is publicly accessible and has no authentication; anyone with its URL can write books and invoke Bedrock. Deploy only in a dedicated development account, do not use sensitive data, and destroy the stacks when finished. AWS usage incurs charges.

The article for this repo can be found here: https://blog.serverlessadvocate.com/amazon-dynamodb-vector-search-semantic-search-without-a-vector-database-1eff9ce4bb23

## Architecture

```mermaid
flowchart LR
  ui["Local Vite app"] -->|"PUT /books · POST /search"| api["API Gateway REST API"]
  api --> ingest["Ingest Lambda"]
  api --> search["Search Lambda"]
  ingest --> bedrock["Bedrock · Titan Text Embeddings V2"]
  search --> bedrock
  ingest -->|"PutItem"| table["DynamoDB books table"]
  table -. "asynchronous indexing" .-> index["Vector index · COSINE<br/>inline filters: genre, price"]
  search -->|"SearchVectors"| index
```

Ingest embeds the title and blurb and stores the 1,024-number vector with the book. Search embeds the query with the same model, then applies the optional filters inside the vector search. COSINE scores are distances: lower is closer. Results are approximate and eventually consistent; a newly written book may take a little time to appear.

## Deploying

Prerequisites: Node.js 24, npm, AWS credentials, a CDK-bootstrapped AWS account, and access to `amazon.titan-embed-text-v2:0` in the selected region. Check Bedrock model access and DynamoDB vector search availability in that region. Deployment and requests incur AWS charges.

1. In `book-shop-service/app-config/app-config.ts`, replace the placeholder account IDs with your own and, if necessary, change the region. Ephemeral stages use the develop account.
2. From `book-shop-service`, run `npm install`, select your AWS profile, and bootstrap if needed: `npx cdk bootstrap aws://ACCOUNT_ID/eu-west-1`.
3. Run `npm run deploy:develop`. The stateless stack outputs `ApiUrl` and the stateful stack outputs `TableName`; outputs are also written to `cdk-outputs.json`.
4. Create `book-shop-service/.env.local` with `VITE_API_URL=https://YOUR_API_ID.execute-api.REGION.amazonaws.com/prod/` using the `ApiUrl` output. Run `npm run dev`, and open **http://localhost:5173**. The API permits this origin only for browser CORS. CORS is not authentication.
5. Add books individually or use **Add sample books**, then try a search such as “a cosy mystery set by the sea”. Try filtering by genre `Mystery` and maximum price `10`.

The sample button overwrites its fixed IDs and regenerates their embeddings each time. Individual additions also overwrite an existing ID. Writes and indexing are asynchronous; if results are empty just after ingestion, wait and search again. A new vector index can briefly reject searches even after it becomes active; wait and retry. Errors are displayed in the UI and logged by Lambda.

### API

`PUT /books` accepts `{"id":"book-1","title":"...","blurb":"...","genre":"Mystery","price":9.99}`. Price is in pounds, not pence.

`POST /search` accepts `{"query":"cosy mystery","genre":"Mystery","maxPrice":10}`; the two filters are optional. The response is `{"results":[{"id":"...","title":"...","blurb":"...","genre":"...","price":9.99,"score":0.1}]}` with up to 10 matches.

An invalid request gets a `400` and any other failure gets a `500`, both as `{"message":"..."}`.

## Tests and cleanup

From `book-shop-service`, run `npm test`, `npm run typecheck`, `npm run format`, `npm run build`, and `npm run synth:develop`. Tests mock AWS calls; they do not prove AWS deployment, model access, index readiness or relevance.

Run `npm run remove:develop` to remove both stacks. The develop table is destroyed along with its books; `staging` and `prod` tables are retained. The table (including its point-in-time recovery backups), API and logs may incur charges until removed.

See the AWS documentation for [vector indexes](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/VectorSearch.html), [creating and searching indexes](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/VectorSearchWorkingWith.html), and [Titan embeddings](https://docs.aws.amazon.com/bedrock/latest/userguide/titan-embedding-models.html).
