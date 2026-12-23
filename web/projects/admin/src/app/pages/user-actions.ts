import { Injectable, inject } from '@angular/core';
import { AdminUser } from '@erkek/shared';
import { AdminApi } from '../admin-api';
import { AskService } from '../ask.service';

@Injectable({ providedIn: 'root' })
export class UserActions {
  private readonly api = inject(AdminApi);
  private readonly ask = inject(AskService);

  delete(user: AdminUser, done: () => void): void {
    this.ask.delete({
      header: `Delete @${user.username}?`,
      message: `The account ${user.email} will be deleted with all its posts (${user.postsCount}) and quest progress. This cannot be undone.`,
      request: () => this.api.deleteUser(user.id),
      success: `@${user.username} was deleted`,
      done,
    });
  }
}
