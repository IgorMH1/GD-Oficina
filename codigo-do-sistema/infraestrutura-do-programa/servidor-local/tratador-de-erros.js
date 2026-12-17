import { DomainError } from '../../regras-da-oficina/erros/erros-do-sistema.js';

export function registerErrorHandler(app) {
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof DomainError) {
      return reply.status(error.httpStatus).send({
        error: {
          code: error.code,
          message: error.message,
          details: error.details
        }
      });
    }

    if (error.validation) {
      return reply.status(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Verifique os campos destacados antes de salvar.',
          details: { validation: error.validation }
        }
      });
    }

    request.log.error({ err: error }, 'Unhandled server error');

    return reply.status(500).send({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Ocorreu um erro interno. Tente novamente ou verifique os registros.',
        details: {}
      }
    });
  });
}