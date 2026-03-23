import { Injectable } from '@nestjs/common';
import { AsyncLocalStorage } from 'async_hooks';
import { AuthUser } from './auth-user.interface';

interface ActorStore {
  actor?: AuthUser;
}

@Injectable()
export class ActorContextService {
  private readonly storage = new AsyncLocalStorage<ActorStore>();

  runWithActor<T>(actor: AuthUser | undefined, callback: () => T): T {
    return this.storage.run({ actor }, callback);
  }

  getActor(): AuthUser | undefined {
    return this.storage.getStore()?.actor;
  }
}

