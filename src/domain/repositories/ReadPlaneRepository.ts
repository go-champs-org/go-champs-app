import { ReadPlaneGameResponse } from '../../models/ReadPlaneGame';

// A Read Plane answer: the projection with the ETag that names it, or word
// that nothing was folded into the game since the ETag sent (`304`).
export type ReadPlaneGameFetch =
  | { status: 'updated'; game: ReadPlaneGameResponse; etag: string | null }
  | { status: 'unchanged' };

export interface ReadPlaneRepository {
  getGame(baseUrl: string, gameId: string, etag: string | null): Promise<ReadPlaneGameFetch>;
}
