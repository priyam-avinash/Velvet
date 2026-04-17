import { CODENAMES } from '../constants/codenames';

export const getCodename = (id: number): string =>
  CODENAMES[id % CODENAMES.length];
