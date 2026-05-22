import { Request, Response, NextFunction } from 'express';
import { ZodSchema, ZodError } from 'zod';
import { ValidationError } from './errorHandler.js';

export type ValidationSource = 'body' | 'params' | 'query';

interface ValidateOptions {
  body?: ZodSchema;
  params?: ZodSchema;
  query?: ZodSchema;
}

export const validate = (schemas: ValidateOptions) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (schemas.body) {
        const validatedBody = await schemas.body.parseAsync(req.body);
        req.body = validatedBody;
      }

      if (schemas.params) {
        const validatedParams = await schemas.params.parseAsync(req.params);
        req.params = validatedParams;
      }

      if (schemas.query) {
        const validatedQuery = await schemas.query.parseAsync(req.query);
        req.query = validatedQuery;
      }

      next();
    } catch (error) {
      if (error instanceof ZodError) {
        const errors: Record<string, unknown> = {};
        error.errors.forEach((err) => {
          const path = err.path.join('.');
          errors[path] = err.message;
        });
        next(new ValidationError('Validation failed', errors));
      } else {
        next(error);
      }
    }
  };
};

export const validateBody = (schema: ZodSchema) => {
  return validate({ body: schema });
};

export const validateParams = (schema: ZodSchema) => {
  return validate({ params: schema });
};

export const validateQuery = (schema: ZodSchema) => {
  return validate({ query: schema });
};

export const validateRequest = (
  body?: ZodSchema,
  params?: ZodSchema,
  query?: ZodSchema,
) => {
  return validate({ body, params, query });
};
