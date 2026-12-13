import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from '@aws-sdk/client-bedrock-runtime';
import { config } from '@config';
import { logger } from '@shared/logger';
import { z } from 'zod';

const modelId = config.get('modelId');
const dimensions = Number(config.get('vectorDimensions'));

// the client is created once per execution environment and reused across invocations
const client = new BedrockRuntimeClient({ region: config.get('region') });

const embeddingResponseSchema = z.object({
  embedding: z.array(z.number()).length(dimensions),
});

/**
 * Creates an embedding: a list of numbers which represents the meaning of the text.
 */
export async function createEmbedding(text: string): Promise<number[]> {
  const { body } = await client.send(
    new InvokeModelCommand({
      modelId,
      contentType: 'application/json',
      accept: 'application/json',
      body: JSON.stringify({ inputText: text, dimensions }),
    }),
  );

  // we parse rather than validate, as a bad response from the model is our error (a 500)
  // and not the caller's (a 400)
  const { embedding } = embeddingResponseSchema.parse(
    JSON.parse(new TextDecoder().decode(body)),
  );

  logger.debug('embedding created', { modelId, dimensions });

  return embedding;
}
