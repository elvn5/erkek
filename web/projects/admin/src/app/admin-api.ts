import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  API_BASE,
  AdminCreatePostRequest,
  AdminCreateUserRequest,
  AdminDashboard,
  AdminPostPage,
  AdminUpdatePostRequest,
  AdminUpdateUserRequest,
  AdminUser,
  AdminUserPage,
  AdminUserQuest,
  Post,
} from '@erkek/shared';
import { Observable } from 'rxjs';

export type PostKind = 'all' | 'story' | 'short' | 'reply';

export interface PageQuery {
  q: string;
  page: number;
  limit: number;
}

/** Typed client for /api/v1/admin. */
@Injectable({ providedIn: 'root' })
export class AdminApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(API_BASE)}/admin`;

  dashboard(): Observable<AdminDashboard> {
    return this.http.get<AdminDashboard>(`${this.base}/dashboard`);
  }

  // ---- users ----
  users(query: PageQuery): Observable<AdminUserPage> {
    return this.http.get<AdminUserPage>(`${this.base}/users`, { params: pageParams(query) });
  }
  user(id: string): Observable<AdminUser> {
    return this.http.get<AdminUser>(this.userUrl(id));
  }
  createUser(user: AdminCreateUserRequest): Observable<AdminUser> {
    return this.http.post<AdminUser>(`${this.base}/users`, user);
  }
  /** Changes only the fields present in the patch. */
  updateUser(id: string, patch: AdminUpdateUserRequest): Observable<AdminUser> {
    return this.http.patch<AdminUser>(this.userUrl(id), patch);
  }
  deleteUser(id: string): Observable<void> {
    return this.http.delete<void>(this.userUrl(id));
  }

  // ---- quest progress ----
  /** Every quest in path order; `started` tells whether the user has progress on it. */
  progress(userId: string): Observable<AdminUserQuest[]> {
    return this.http.get<AdminUserQuest[]>(`${this.userUrl(userId)}/progress`);
  }
  /** Creates or replaces the progress; reaching the target finishes the quest. */
  setProgress(userId: string, questId: string, progress: number): Observable<AdminUserQuest[]> {
    return this.http.put<AdminUserQuest[]>(this.progressUrl(userId, questId), { progress });
  }
  deleteProgress(userId: string, questId: string): Observable<void> {
    return this.http.delete<void>(this.progressUrl(userId, questId));
  }

  // ---- posts ----
  posts(query: PageQuery & { kind: PostKind }): Observable<AdminPostPage> {
    return this.http.get<AdminPostPage>(`${this.base}/posts`, { params: pageParams(query).set('kind', query.kind) });
  }
  post(id: string): Observable<Post> {
    return this.http.get<Post>(this.postUrl(id));
  }
  createPost(post: AdminCreatePostRequest): Observable<Post> {
    return this.http.post<Post>(`${this.base}/posts`, post);
  }
  updatePost(id: string, post: AdminUpdatePostRequest): Observable<Post> {
    return this.http.patch<Post>(this.postUrl(id), post);
  }
  deletePost(id: string): Observable<void> {
    return this.http.delete<void>(this.postUrl(id));
  }

  private userUrl(id: string): string {
    return `${this.base}/users/${encodeURIComponent(id)}`;
  }
  private progressUrl(userId: string, questId: string): string {
    return `${this.userUrl(userId)}/progress/${encodeURIComponent(questId)}`;
  }
  private postUrl(id: string): string {
    return `${this.base}/posts/${encodeURIComponent(id)}`;
  }
}

function pageParams(query: PageQuery): HttpParams {
  const params = new HttpParams().set('page', query.page).set('limit', query.limit);
  return query.q ? params.set('q', query.q) : params;
}
