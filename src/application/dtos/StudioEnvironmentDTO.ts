import type { EnvironmentConfig } from '@domain/entities/Environment';
import type { TourConfig, TourEnvironmentEntry } from '@domain/entities/TourGraph';

export type StudioTourDTO = TourConfig;
export type StudioEnvironmentDTO = EnvironmentConfig;
export type StudioEnvironmentOptionDTO = Pick<TourEnvironmentEntry, 'id' | 'name'>;
