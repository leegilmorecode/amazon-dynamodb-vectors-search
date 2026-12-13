import * as apigateway from 'aws-cdk-lib/aws-apigateway';

import { Construct } from 'constructs';

interface RestApiProps extends Pick<
  apigateway.RestApiProps,
  'restApiName' | 'description'
> {
  /**
   * The name of the api
   */
  restApiName: string;
  /**
   * The only browser origin which can call the api (cors)
   */
  allowedOrigin: string;
  /**
   * The http methods the browser can use
   */
  allowedMethods: string[];
  /**
   * How many requests per second the api allows (steady state)
   */
  throttlingRateLimit: number;
  /**
   * How many requests the api allows in a burst
   */
  throttlingBurstLimit: number;
}

/**
 * A rest api which only one browser origin can call (cors), and which is throttled as
 * every request to this demo can invoke bedrock.
 */
export class RestApi extends Construct {
  public readonly api: apigateway.RestApi;

  constructor(scope: Construct, id: string, props: RestApiProps) {
    super(scope, id);

    const {
      allowedOrigin,
      allowedMethods,
      throttlingRateLimit,
      throttlingBurstLimit,
      ...customProps
    } = props;

    this.api = new apigateway.RestApi(this, `${id}Api`, {
      ...customProps,
      deployOptions: { throttlingRateLimit, throttlingBurstLimit },
      defaultCorsPreflightOptions: {
        allowOrigins: [allowedOrigin],
        allowMethods: ['OPTIONS', ...allowedMethods],
        allowHeaders: ['Content-Type'],
      },
    });

    // errors from the api itself (i.e. when throttled) never reach our functions, so they
    // need the cors header too or the browser hides them from the ui
    const responseHeaders = {
      'Access-Control-Allow-Origin': `'${allowedOrigin}'`,
    };

    this.api.addGatewayResponse('Default4xx', {
      type: apigateway.ResponseType.DEFAULT_4XX,
      responseHeaders,
    });

    this.api.addGatewayResponse('Default5xx', {
      type: apigateway.ResponseType.DEFAULT_5XX,
      responseHeaders,
    });
  }
}
