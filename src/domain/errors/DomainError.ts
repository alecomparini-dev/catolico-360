export class DomainError extends Error {
  public readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = new.target.name;
    this.code = code;
  }
}

export class InvalidEnvironmentError extends DomainError {
  constructor(message: string) {
    super('INVALID_ENVIRONMENT', message);
  }
}

export class InvalidPolygonError extends DomainError {
  constructor(message: string) {
    super('INVALID_POLYGON', message);
  }
}

export class EnvironmentNotFoundError extends DomainError {
  constructor(environmentId: string) {
    super('ENVIRONMENT_NOT_FOUND', `Ambiente "${environmentId}" não encontrado.`);
  }
}

export class SpawnPointNotFoundError extends DomainError {
  constructor(environmentId: string, spawnId: string) {
    super(
      'SPAWN_POINT_NOT_FOUND',
      `SpawnPoint "${spawnId}" não encontrado no ambiente "${environmentId}".`,
    );
  }
}

export class DuplicateEnvironmentError extends DomainError {
  constructor(environmentId: string) {
    super(
      'DUPLICATE_ENVIRONMENT',
      `Já existe um ambiente com o ID "${environmentId}".`,
    );
  }
}

export class PanoramaProcessingError extends DomainError {
  constructor(message: string) {
    super('PANORAMA_PROCESSING_ERROR', message);
  }
}

export class InvalidVotiveCandleError extends DomainError {
  constructor(message: string) {
    super('INVALID_VOTIVE_CANDLE', message);
  }
}
