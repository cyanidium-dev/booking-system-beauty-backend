import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { AuthUser } from '../auth-user.interface';
import { ActorContextService } from '../actor-context.service';

@Injectable()
export class ActorContextInterceptor implements NestInterceptor {
  constructor(private readonly actorContext: ActorContextService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest<{ user?: AuthUser }>();
    return this.actorContext.runWithActor(request.user, () => next.handle());
  }
}

