import { config } from '@config';

// with a lambda proxy integration we return the cors header ourselves, as api gateway
// only adds it to the preflight (OPTIONS) response
export const getHeaders = (): Record<string, string> => {
  return {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': config.get('allowedOrigin'),
  };
};
