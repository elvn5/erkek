import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE } from './config';
import {
  ArticleInput,
  Community,
  FeedPage,
  Friends,
  Message,
  MessagePage,
  NotificationPage,
  Person,
  PersonPage,
  Post,
  Level,
  PostDetail,
  Profile,
  Business,
  Measurement,
  Niche,
  NicheRecord,
  QuestPath,
  Trend,
  UpdateMeRequest,
  User,
  UserRef,
  UserPage,
  UserSummary,
} from './models';

export type HomeTab = 'for_you' | 'following';
export type ProfileTab = 'posts' | 'replies' | 'likes';

/** Typed client for the social endpoints (posts, people, explore, notifications). */
@Injectable({ providedIn: 'root' })
export class SocialApi {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE);

  // ---- posts ----
  feed(tab: HomeTab, cursor?: string | null): Observable<FeedPage> {
    return this.http.get<FeedPage>(`${this.base}/feed`, { params: page({ tab }, cursor) });
  }
  createPost(body: string, replyToId?: string | null): Observable<Post> {
    return this.http.post<Post>(`${this.base}/posts`, { body, replyToId: replyToId ?? null });
  }
  /** Publishes a story (Medium-style article). */
  createArticle(input: ArticleInput): Observable<Post> {
    return this.http.post<Post>(`${this.base}/posts`, input);
  }
  /** Edits the signed-in user's story. */
  updateArticle(id: string, input: ArticleInput): Observable<Post> {
    return this.http.patch<Post>(`${this.base}/posts/${enc(id)}`, input);
  }
  /** Uploads an image for a story; returns the path to use as coverUrl or <img src>. */
  uploadImage(file: Blob): Observable<{ url: string }> {
    const form = new FormData();
    form.append('file', file);
    return this.http.post<{ url: string }>(`${this.base}/uploads`, form);
  }
  post(id: string): Observable<PostDetail> {
    return this.http.get<PostDetail>(`${this.base}/posts/${enc(id)}`);
  }
  deletePost(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/posts/${enc(id)}`);
  }
  replies(id: string, cursor?: string | null): Observable<FeedPage> {
    return this.http.get<FeedPage>(`${this.base}/posts/${enc(id)}/replies`, { params: page({}, cursor) });
  }
  like(id: string, on: boolean): Observable<Post> {
    const url = `${this.base}/posts/${enc(id)}/like`;
    return on ? this.http.put<Post>(url, null) : this.http.delete<Post>(url);
  }
  repost(id: string, on: boolean): Observable<Post> {
    const url = `${this.base}/posts/${enc(id)}/repost`;
    return on ? this.http.put<Post>(url, null) : this.http.delete<Post>(url);
  }

  // ---- people ----
  profile(username: string): Observable<Profile> {
    return this.http.get<Profile>(`${this.base}/users/${enc(username)}`);
  }
  userPosts(username: string, tab: ProfileTab, cursor?: string | null): Observable<FeedPage> {
    return this.http.get<FeedPage>(`${this.base}/users/${enc(username)}/posts`, { params: page({ tab }, cursor) });
  }
  follows(username: string, direction: 'followers' | 'following', cursor?: string | null): Observable<UserPage> {
    return this.http.get<UserPage>(`${this.base}/users/${enc(username)}/${direction}`, { params: page({}, cursor) });
  }
  follow(username: string, on: boolean): Observable<Profile> {
    const url = `${this.base}/users/${enc(username)}/follow`;
    return on ? this.http.put<Profile>(url, null) : this.http.delete<Profile>(url);
  }
  updateMe(patch: UpdateMeRequest): Observable<User> {
    return this.http.patch<User>(`${this.base}/me`, patch);
  }

  // ---- explore ----
  searchPosts(q: string, cursor?: string | null): Observable<FeedPage> {
    return this.http.get<FeedPage>(`${this.base}/search/posts`, { params: page({ q }, cursor) });
  }
  searchUsers(q: string): Observable<UserSummary[]> {
    return this.http.get<UserSummary[]>(`${this.base}/search/users`, { params: { q } });
  }
  trends(): Observable<Trend[]> {
    return this.http.get<Trend[]>(`${this.base}/explore/trends`);
  }
  whoToFollow(): Observable<UserSummary[]> {
    return this.http.get<UserSummary[]>(`${this.base}/explore/who-to-follow`);
  }

  // ---- notifications ----
  notifications(cursor?: string | null): Observable<NotificationPage> {
    return this.http.get<NotificationPage>(`${this.base}/notifications`, { params: page({}, cursor) });
  }
  unreadCount(): Observable<{ count: number }> {
    return this.http.get<{ count: number }>(`${this.base}/notifications/unread-count`);
  }
  markNotificationsRead(): Observable<void> {
    return this.http.post<void>(`${this.base}/notifications/read`, null);
  }

  // ---- community: friends and chats, open after three quests ----
  community(): Observable<Community> {
    return this.http.get<Community>(`${this.base}/me/community`);
  }
  people(q: string, cursor?: string | null): Observable<PersonPage> {
    return this.http.get<PersonPage>(`${this.base}/community/people`, { params: page(q ? { q } : {}, cursor) });
  }
  friends(): Observable<Friends> {
    return this.http.get<Friends>(`${this.base}/community/friends`);
  }
  /** Asks to be friends, or accepts if they have asked. */
  befriend(username: string): Observable<Person> {
    return this.http.put<Person>(`${this.base}/community/friends/${enc(username)}`, null);
  }
  /** Ends a friendship, declines a request or takes one back. */
  unfriend(username: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/community/friends/${enc(username)}`);
  }
  blocked(): Observable<UserRef[]> {
    return this.http.get<UserRef[]>(`${this.base}/community/blocks`);
  }
  block(username: string): Observable<void> {
    return this.http.put<void>(`${this.base}/community/blocks/${enc(username)}`, null);
  }
  unblock(username: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/community/blocks/${enc(username)}`);
  }
  /** The chat with a friend, newest first. */
  messages(username: string, cursor?: string | null): Observable<MessagePage> {
    return this.http.get<MessagePage>(`${this.base}/community/chats/${enc(username)}/messages`, {
      params: page({ limit: '50' }, cursor),
    });
  }
  /** Writes to a friend; the same `id` is never stored twice. */
  sendMessage(username: string, id: string, body: string): Observable<Message> {
    return this.http.put<Message>(`${this.base}/community/chats/${enc(username)}/messages/${enc(id)}`, { body });
  }
  readMessages(username: string): Observable<void> {
    return this.http.post<void>(`${this.base}/community/chats/${enc(username)}/read`, null);
  }

  // ---- quests ----
  /** Finished quests and the current one; later quests are never sent. */
  quests(): Observable<QuestPath> {
    return this.http.get<QuestPath>(`${this.base}/me/quests`);
  }
  /** Counts one more action on the current quest. */
  advanceQuest(): Observable<QuestPath> {
    return this.http.post<QuestPath>(`${this.base}/me/quests/progress`, null);
  }

  /** The latest body mass index and weight the user entered. */
  measurement(): Observable<{ measurement: Measurement | null }> {
    return this.http.get<{ measurement: Measurement | null }>(`${this.base}/me/measurements`);
  }
  /** Records them; the current quest completes if it waits for such an index. */
  addMeasurement(bmi: number, weight: number): Observable<{ measurement: Measurement; quests: QuestPath }> {
    return this.http.post<{ measurement: Measurement; quests: QuestPath }>(`${this.base}/me/measurements`, {
      bmi,
      weight,
    });
  }

  // ---- business ----
  /** The niches the user calculated, the oldest first, and what they recorded in them, by day. */
  business(): Observable<Business> {
    return this.http.get<Business>(`${this.base}/me/business`);
  }
  /** Creates the niche under the id it brings, or replaces it. */
  putNiche({ id, ...niche }: Niche): Observable<Niche> {
    return this.http.put<Niche>(`${this.base}/me/business/niches/${id}`, niche);
  }
  /** Its records go with it. */
  deleteNiche(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/me/business/niches/${id}`);
  }
  /** Writes down a day, over what was there for that day. */
  putNicheRecord({ nicheId, day, ...record }: NicheRecord): Observable<NicheRecord> {
    return this.http.put<NicheRecord>(`${this.base}/me/business/niches/${nicheId}/records/${day}`, record);
  }
  deleteNicheRecord(nicheId: string, day: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/me/business/niches/${nicheId}/records/${day}`);
  }

  // ---- level ----
  /** The level and what it is made of: finished quests and exercises. */
  level(): Observable<Level> {
    return this.http.get<Level>(`${this.base}/me/level`);
  }
  /** Records a set of an exercise done today, for the plank its seconds; the same `id` never counts twice. */
  addSet(
    exercise:
      | 'push-ups'
      | 'squats'
      | 'plank'
      | 'pike-push-ups'
      | 'handstand-push-ups'
      | 'side-plank-raises'
      | 'neck-curls'
      | 'neck-extensions',
    id: string,
    count: number,
  ): Observable<Level> {
    return this.http.put<Level>(`${this.base}/me/${exercise}/${enc(id)}`, { count, day: localDay(new Date()) });
  }

  // ---- views ----
  recordView(postId: string): Observable<void> {
    return this.http.put<void>(`${this.base}/me/history/${enc(postId)}`, null);
  }
}

function enc(s: string): string {
  return encodeURIComponent(s);
}

function page(params: Record<string, string>, cursor?: string | null): HttpParams {
  let p = new HttpParams({ fromObject: params });
  if (cursor) p = p.set('cursor', cursor);
  return p;
}

/** The date where the user is, such as 2026-01-31. */
function localDay(d: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}
