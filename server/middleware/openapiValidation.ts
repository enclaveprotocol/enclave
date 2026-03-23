import type { Application, RequestHandler } from "express";
import Ajv, { type ValidateFunction } from "ajv";
import { buildOpenApiSpec } from "../openapi";
import { error } from "../lib/response";

type ResponseValidators = Record<number, ValidateFunction>;

type CompiledOperation = {
  method: string;
  path: string;
  matcher: RegExp;
  requestRequired: boolean;
  requestValidator?: ValidateFunction;
  responseValidators: ResponseValidators;
};

type OpenApiSpec = {
  paths?: Record<string, Record<string, any>>;
  components?: { schemas?: Record<string, unknown> };
};

function pathToRegex(path: string) {
  const escaped = path
    .replace(/\//g, "\\/")
    .replace(/\{[^}]+\}/g, "[^/]+");
  return new RegExp(`^${escaped}$`);
}

function compileValidators(spec: OpenApiSpec) {
  const ajv = new Ajv({ allErrors: true, removeAdditional: "all", strict: false });
  const operations: CompiledOperation[] = [];

  for (const [path, methods] of Object.entries(spec.paths ?? {})) {
    for (const [method, operation] of Object.entries(methods)) {
      const requestBody = operation?.requestBody;
      const requestSchema = requestBody?.content?.["application/json"]?.schema;
      const requestRequired = requestBody?.required === true;
      const requestValidator = requestSchema
        ? ajv.compile({ ...requestSchema, components: spec.components })
        : undefined;

      const responseValidators: ResponseValidators = {};
      for (const [status, response] of Object.entries(operation?.responses ?? {})) {
        const statusCode = Number(status);
        if (!Number.isFinite(statusCode)) continue;
        const responseSchema = response?.content?.["application/json"]?.schema;
        if (responseSchema) {
          responseValidators[statusCode] = ajv.compile({ ...responseSchema, components: spec.components });
        }
      }

      operations.push({
        method: method.toLowerCase(),
        path,
        matcher: pathToRegex(path),
        requestRequired,
        requestValidator,
        responseValidators,
      });
    }
  }

  return operations;
}

function matchOperation(operations: CompiledOperation[], method: string, path: string) {
  return operations.find((operation) => operation.method === method && operation.matcher.test(path));
}

export function createOpenApiValidator(app: Application): RequestHandler {
  let compiled: CompiledOperation[] | null = null;
  const validateResponses = process.env.OPENAPI_VALIDATE_RESPONSES === "true";

  return (req, res, next) => {
    if (!compiled) {
      const spec = buildOpenApiSpec(app);
      compiled = compileValidators(spec as OpenApiSpec);
    }

    const path = req.path.length === 0 ? "/" : req.path;
    const operation = matchOperation(compiled, req.method.toLowerCase(), path);
    if (!operation) {
      return next();
    }

    if (operation.requestValidator) {
      if (operation.requestRequired && req.body === undefined) {
        return error(res, 400, "validation_error", "Request body is required");
      }

      if (req.body !== undefined && !operation.requestValidator(req.body)) {
        return error(res, 400, "validation_error", "Request body validation failed", {
          issues: operation.requestValidator.errors ?? [],
        });
      }
    }

    if (validateResponses && Object.keys(operation.responseValidators).length > 0) {
      const originalJson = res.json.bind(res);
      res.json = (body: unknown) => {
        const status = res.statusCode || 200;
        const validator = operation.responseValidators[status];
        if (validator && !validator(body)) {
          res.status(500);
          return originalJson({
            error: {
              code: "response_validation_error",
              message: "Response body validation failed",
              details: { issues: validator.errors ?? [] },
            },
          });
        }
        return originalJson(body);
      };
    }

    return next();
  };
}
