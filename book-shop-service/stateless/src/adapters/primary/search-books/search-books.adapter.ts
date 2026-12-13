import { injectLambdaContext } from '@aws-lambda-powertools/logger/middleware';
import { MetricUnit, Metrics } from '@aws-lambda-powertools/metrics';
import { logMetrics } from '@aws-lambda-powertools/metrics/middleware';
import { Tracer } from '@aws-lambda-powertools/tracer';
import { captureLambdaHandler } from '@aws-lambda-powertools/tracer/middleware';
import middy from '@middy/core';
import httpErrorHandler from '@middy/http-error-handler';
import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';

import { apiEventSchema } from '@schemas/api-event';
import { searchBooksSchema } from '@schemas/search-books';
import { errorHandler, getHeaders, logger, validate } from '@shared';
import { searchBooksUseCase } from '@use-cases/search-books';

const tracer = new Tracer({});
const metrics = new Metrics({});
// note the logger is a singleton so we import it from @shared

const searchBooksEventSchema = apiEventSchema(searchBooksSchema);

// POST /search: finds the books closest in meaning to the search
export const searchBooksAdapter = async (
  event: APIGatewayProxyEvent,
): Promise<APIGatewayProxyResult> => {
  try {
    const { body } = validate(searchBooksEventSchema, event);

    const results = await searchBooksUseCase(body);

    tracer.putAnnotation('SuccessfulSearchBooks', true);
    metrics.addMetric('SuccessfulSearchBooks', MetricUnit.Count, 1);

    return {
      statusCode: 200,
      headers: getHeaders(),
      body: JSON.stringify({ results }),
    };
  } catch (error) {
    tracer.putAnnotation('SuccessfulSearchBooks', false);
    metrics.addMetric('SearchBooksError', MetricUnit.Count, 1);

    // logs the error and turns it into a 400 or 500 response
    return errorHandler(error);
  }
};

// the http error handler is the backstop for errors thrown outside of our adapter (i.e. by
// another middleware), as the adapter turns its own errors into responses
export const handler = middy(searchBooksAdapter)
  .use(injectLambdaContext(logger, { resetKeys: true }))
  .use(captureLambdaHandler(tracer))
  .use(logMetrics(metrics))
  .use(
    httpErrorHandler({
      logger: (error) => logger.error('unhandled error', error),
    }),
  );
