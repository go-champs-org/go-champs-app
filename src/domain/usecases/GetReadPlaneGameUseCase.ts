import { ReadPlaneGameFetch, ReadPlaneRepository } from '../repositories/ReadPlaneRepository';

export class GetReadPlaneGameUseCase {
  constructor(private readonly repository: ReadPlaneRepository) {}

  execute(baseUrl: string, gameId: string, etag: string | null): Promise<ReadPlaneGameFetch> {
    return this.repository.getGame(baseUrl, gameId, etag);
  }
}
