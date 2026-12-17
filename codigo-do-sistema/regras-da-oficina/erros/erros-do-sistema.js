export class DomainError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   * @param {number} httpStatus
   * @param {Record<string, unknown>} [details]
   */
  constructor(code, message, httpStatus, details = {}) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.httpStatus = httpStatus;
    this.details = details;
  }
}

export class ValidationError extends DomainError {
  constructor(code, message, details = {}) {
    super(code, message, 400, details);
  }
}

export class NotFoundError extends DomainError {
  constructor(message = 'O registro procurado não foi encontrado.', details = {}) {
    super('NOT_FOUND', message, 404, details);
  }
}

export class ConflictError extends DomainError {
  constructor(code, message, details = {}) {
    super(code, message, 409, details);
  }
}