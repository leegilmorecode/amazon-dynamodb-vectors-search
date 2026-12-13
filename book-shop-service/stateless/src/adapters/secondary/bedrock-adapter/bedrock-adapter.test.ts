import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from '@aws-sdk/client-bedrock-runtime';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createEmbedding } from './bedrock-adapter';

const send = vi.spyOn(BedrockRuntimeClient.prototype, 'send');

const mockEmbedding = (embedding: number[]) =>
  send.mockImplementationOnce(async () => ({
    body: new TextEncoder().encode(JSON.stringify({ embedding })),
  }));

beforeEach(() => {
  send.mockReset();
});

describe('createEmbedding', () => {
  it('requests an embedding with the dimensions of the vector index', async () => {
    mockEmbedding(Array(1024).fill(0.1));

    await expect(createEmbedding('hello')).resolves.toHaveLength(1024);

    const command = send.mock.calls[0][0] as InvokeModelCommand;
    expect(command).toBeInstanceOf(InvokeModelCommand);
    expect(command.input.modelId).toBe('amazon.titan-embed-text-v2:0');
    expect(JSON.parse(command.input.body as string)).toEqual({
      inputText: 'hello',
      dimensions: 1024,
    });
  });

  it('throws when the embedding has the wrong dimensions', async () => {
    mockEmbedding([0.1]);

    await expect(createEmbedding('hello')).rejects.toThrow();
  });
});
