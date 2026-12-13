type ConfigSchema = {
  stage: string;
  tableName: string;
  indexName: string;
  modelId: string;
  vectorDimensions: string;
  allowedOrigin: string;
  region: string;
};

const schema: Record<keyof ConfigSchema, { env: string; default: string }> = {
  stage: { env: 'STAGE', default: 'local' },
  tableName: { env: 'TABLE_NAME', default: '' },
  indexName: { env: 'INDEX_NAME', default: '' },
  modelId: { env: 'MODEL_ID', default: 'amazon.titan-embed-text-v2:0' },
  vectorDimensions: { env: 'VECTOR_DIMENSIONS', default: '1024' },
  allowedOrigin: { env: 'ALLOWED_ORIGIN', default: 'http://localhost:5173' },
  // lambda sets AWS_REGION for us
  region: { env: 'AWS_REGION', default: 'eu-west-1' },
};

const loaded: ConfigSchema = Object.entries(schema).reduce(
  (acc, [key, { env, default: def }]) => {
    acc[key as keyof ConfigSchema] = process.env[env] ?? def;
    return acc;
  },
  {} as ConfigSchema,
);

class Config {
  private values: ConfigSchema;
  constructor(values: ConfigSchema) {
    this.values = values;
  }
  get<K extends keyof ConfigSchema>(key: K): ConfigSchema[K] {
    if (!(key in this.values)) {
      throw new Error(`Unknown config key: ${String(key)}`);
    }
    return this.values[key];
  }
}

export const config = new Config(loaded);
