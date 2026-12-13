import { injectLambdaContext } from '@aws-lambda-powertools/logger/middleware';
import { MetricUnit, Metrics } from '@aws-lambda-powertools/metrics';
import { logMetrics } from '@aws-lambda-powertools/metrics/middleware';
import { Tracer } from '@aws-lambda-powertools/tracer';
import { captureLambdaHandler } from '@aws-lambda-powertools/tracer/middleware';
import middy from '@middy/core';
import httpErrorHandler from '@middy/http-error-handler';
import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';

import { apiEventSchema } from '@schemas/api-event';
import { bookSchema } from '@schemas/book';
import { errorHandler, getHeaders, logger, validate } from '@shared';
import { addBookUseCase } from '@use-cases/add-book';

const tracer = new Tracer({});
const metrics = new Metrics({});
// note the logger is a singleton so we import it from @shared

const addBookEventSchema = apiEventSchema(bookSchema);

// PUT /books: adds a book to the shop (or replaces the one with the same id)
export const addBookAdapter = async (
  event: APIGatewayProxyEvent,
): Promise<APIGatewayProxyResult> => {
  try {
    const { body } = validate(addBookEventSchema, event);

    // the book id goes on every log line from here on (injectLambdaContext resets it at
    // the end of the invocation)
    logger.appendKeys({ bookId: body.id });

    const book = await addBookUseCase(body);

    tracer.putAnnotation('SuccessfulAddBook', true);
    metrics.addMetric('SuccessfulAddBook', MetricUnit.Count, 1);

    return {
      statusCode: 200,
      headers: getHeaders(),
      body: JSON.stringify({ book }),
    };
  } catch (error) {
    tracer.putAnnotation('SuccessfulAddBook', false);
    metrics.addMetric('AddBookError', MetricUnit.Count, 1);

    // logs the error and turns it into a 400 or 500 response
    return errorHandler(error);
  }
};

// the http error handler is the backstop for errors thrown outside of our adapter (i.e. by
// another middleware), as the adapter turns its own errors into responses
export const handler = middy(addBookAdapter)
  .use(injectLambdaContext(logger, { resetKeys: true }))
  .use(captureLambdaHandler(tracer))
  .use(logMetrics(metrics))
  .use(
    httpErrorHandler({
      logger: (error) => logger.error('unhandled error', error),
    }),
  );
