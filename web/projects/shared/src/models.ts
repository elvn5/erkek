// Domain types come from the OpenAPI contract (api.gen.ts, regenerate with `npm run gen:api`).
import type { components } from './api.gen';

type Schemas = components['schemas'];

export type User = Schemas['User'];
export type AuthResponse = Schemas['AuthResponse'];
export type Session = Schemas['Session'];
export type Note = Schemas['Note'];
export type NoteRequest = Schemas['NoteRequest'];
export type TelegramLink = Schemas['TelegramLink'];
export type AdminDashboard = Schemas['AdminDashboard'];
export type AdminUser = Schemas['AdminUser'];
export type AdminUserPage = Schemas['AdminUserPage'];
export type AdminCreateUserRequest = Schemas['AdminCreateUserRequest'];
export type AdminUpdateUserRequest = Schemas['AdminUpdateUserRequest'];
export type AdminUserQuest = Schemas['AdminUserQuest'];
export type AdminPostPage = Schemas['AdminPostPage'];
export type AdminCreatePostRequest = Schemas['AdminCreatePostRequest'];
export type AdminUpdatePostRequest = Schemas['AdminUpdatePostRequest'];
export type ApiError = Schemas['Error'];
export type UserRef = Schemas['UserRef'];
export type UserSummary = Schemas['UserSummary'];
export type UserPage = Schemas['UserPage'];
export type Profile = Schemas['Profile'];
export type Post = Schemas['Post'];
export type PostDetail = Schemas['PostDetail'];
export type ArticleInput = Schemas['ArticleInput'];
export type FeedItem = Schemas['FeedItem'];
export type FeedPage = Schemas['FeedPage'];
export type Trend = Schemas['Trend'];
export type Notification = Schemas['Notification'];
export type NotificationPage = Schemas['NotificationPage'];
export type LiveMessage = Schemas['LiveMessage'];
export type UpdateMeRequest = Schemas['UpdateMeRequest'];
export type QuestPath = Schemas['QuestPath'];
export type CompletedQuest = Schemas['CompletedQuest'];
export type Community = Schemas['Community'];
export type Person = Schemas['Person'];
export type PersonPage = Schemas['PersonPage'];
export type Friend = Schemas['Friend'];
export type Friends = Schemas['Friends'];
export type Message = Schemas['Message'];
export type MessagePage = Schemas['MessagePage'];
export type Level = Schemas['Level'];
export type Measurement = Schemas['Measurement'];
export type CurrentQuest = Schemas['CurrentQuest'];

export type { components, paths } from './api.gen';
