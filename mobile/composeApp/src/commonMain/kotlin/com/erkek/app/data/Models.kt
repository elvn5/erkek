package com.erkek.app.data

import kotlinx.serialization.Serializable

// Mirrors components.schemas in services/api/openapi/openapi.yaml.

@Serializable
data class User(
    val id: String,
    val email: String,
    override val name: String = "",
    override val username: String = "",
    val bio: String = "",
    val location: String = "",
    val website: String = "",
    val role: String = "user",
    val emailVerifiedAt: String? = null,
    val telegramChatId: Long? = null,
    val telegramUsername: String? = null,
    val createdAt: String = "",
) : Named

@Serializable
data class AuthResponse(
    val accessToken: String,
    val accessTokenExpiresAt: String,
    val refreshToken: String,
    val refreshTokenExpiresAt: String,
    val user: User,
)

/** The token pair kept between launches. The refresh token rotates on every use. */
@Serializable
data class Tokens(val accessToken: String, val refreshToken: String)

@Serializable
data class Session(
    val id: String,
    val userAgent: String = "",
    val ip: String = "",
    val createdAt: String,
    val lastUsedAt: String,
    val expiresAt: String,
    val current: Boolean = false,
)

@Serializable
data class TelegramLink(
    val code: String,
    val expiresIn: Int,
    val url: String? = null,
)

// ---- social ----

/** Anything with a display name and a handle (UserRef, UserSummary, Profile, User). */
interface Named {
    val name: String
    val username: String
}

@Serializable
data class UserRef(val id: String, override val username: String, override val name: String = "") : Named

@Serializable
data class UserSummary(
    val id: String,
    override val username: String,
    override val name: String = "",
    val bio: String = "",
    val following: Boolean = false,
    val followsYou: Boolean = false,
) : Named

@Serializable
data class Profile(
    val id: String,
    override val username: String,
    override val name: String = "",
    val bio: String = "",
    val location: String = "",
    val website: String = "",
    val createdAt: String = "",
    val followersCount: Int = 0,
    val followingCount: Int = 0,
    val postsCount: Int = 0,
    val following: Boolean = false,
    val followsYou: Boolean = false,
    val isMe: Boolean = false,
) : Named

@Serializable
data class Post(
    val id: String,
    /** A reply or short post's text; for a story, a plain-text excerpt (280 characters). */
    val body: String,
    val author: UserRef,
    /** Non-empty for a story (Medium-style article); replies and older short posts have none. */
    val title: String = "",
    val subtitle: String = "",
    /** Cover image path relative to the API base (`/api/v1/uploads/...`), or empty. */
    val coverUrl: String = "",
    val readingMinutes: Int = 0,
    /** Set once a story has been edited. */
    val updatedAt: String? = null,
    /** The story's cleaned HTML; only the single-post endpoint (and create / update) return it. */
    val contentHtml: String? = null,
    val replyToId: String? = null,
    val replyToUsername: String? = null,
    val createdAt: String,
    val replyCount: Int = 0,
    val repostCount: Int = 0,
    val likeCount: Int = 0,
    val viewCount: Int = 0,
    val liked: Boolean = false,
    val reposted: Boolean = false,
) {
    val isStory: Boolean get() = title.isNotEmpty()
}

@Serializable
data class PostDetail(val post: Post, val ancestors: List<Post> = emptyList())

@Serializable
data class FeedItem(val post: Post, val repostedBy: UserRef? = null, val at: String = post.createdAt)

@Serializable
data class Trend(val tag: String, val posts: Int = 0)

@Serializable
data class Notification(
    val id: String,
    val kind: String,
    val actor: UserRef,
    val post: Post? = null,
    val createdAt: String,
    val read: Boolean = false,
)

/** What the server says on the live socket; [type]: ready, notification, unread or ping. */
@Serializable
data class LiveMessage(val type: String, val unread: Int? = null, val notification: Notification? = null)

/** Cursor-paginated list (FeedPage, UserPage, NotificationPage). */
@Serializable
data class Page<T>(val items: List<T> = emptyList(), val nextCursor: String? = null)

// ---- community ----

/** Whether the community is open (three finished quests open it) and what waits there. */
@Serializable
data class Community(
    val questsCompleted: Int = 0,
    val questsRequired: Int = 3,
    val unlocked: Boolean = false,
    val requests: Int = 0,
    val unread: Int = 0,
) {
    /** Unread messages and friend requests to answer. */
    val waiting: Int get() = requests + unread
}

/** [friendship]: none, outgoing (you asked), incoming (they asked) or friends. */
@Serializable
data class Person(
    val id: String,
    override val username: String,
    override val name: String = "",
    val bio: String = "",
    val friendship: String = "none",
) : Named

@Serializable
data class Message(val id: String, val body: String, val mine: Boolean = false, val read: Boolean = false, val createdAt: String = "")

@Serializable
data class Friend(
    val id: String,
    override val username: String,
    override val name: String = "",
    val lastMessage: Message? = null,
    val unread: Int = 0,
) : Named

@Serializable
data class Friends(
    val friends: List<Friend> = emptyList(),
    val incoming: List<UserRef> = emptyList(),
    val outgoing: List<UserRef> = emptyList(),
)

@Serializable
internal data class MessageRequest(val body: String)

/** Only non-null fields are changed. */
@Serializable
data class ProfilePatch(
    val name: String? = null,
    val username: String? = null,
    val bio: String? = null,
    val location: String? = null,
    val website: String? = null,
)

// ---- quests ----

/** What the user may see of the quest path: finished quests and the current one, never what lies ahead. */
@Serializable
data class QuestPath(
    val completed: List<CompletedQuest> = emptyList(),
    /** Null when every quest available so far is done. */
    val current: CurrentQuest? = null,
    /** The user's own level: every [xpPerLevel] of experience raise it, and only finished quests give it. 0 from a server without levels. */
    val level: Int = 0,
    val xp: Int = 0,
    val xpPerLevel: Int = 1000,
    /** Finishing the business quest opens the section "Relationships". */
    val relationshipsUnlocked: Boolean = false,
) {
    /** Every action marked done, in the finished quests and the current one. */
    val actions: Int get() = completed.sumOf { it.target } + (current?.progress ?: 0)
}

@Serializable
data class CompletedQuest(
    val position: Int,
    val title: String,
    val target: Int = 1,
    val completedAt: String = "",
)

@Serializable
data class CurrentQuest(
    val position: Int,
    val title: String,
    val description: String = "",
    val target: Int = 1,
    val progress: Int = 0,
    /** The experience it gives when it is finished. */
    val xp: Int = 0,
    val startedAt: String? = null,
    /** The card attached to the quest, such as "bmi". */
    val card: String? = null,
    /** The section to read for the quest, such as "nutrition". */
    val section: String? = null,
    /** Counted by the sets of the body training, one a day, and not by hand. */
    val training: Boolean = false,
    /** Done as soon as the measured body mass index is above this, and not by hand. */
    val bmiAbove: Double? = null,
)

/** The body mass index and the weight in kilograms, as the user entered them. */
@Serializable
data class Measurement(val bmi: Double, val weight: Double)

@Serializable
data class LatestMeasurement(val measurement: Measurement? = null)

@Serializable
data class MeasurementSaved(val measurement: Measurement, val quests: QuestPath)

/** A business idea with the plan of an average month. Money is in the user's own currency. */
@Serializable
data class Niche(
    val id: String,
    val name: String,
    val price: Double,
    val unitCost: Double,
    /** Advertising for one sale. */
    val customerCost: Double,
    val sales: Int,
    val fixedCosts: Double,
    val startup: Double,
    /** What the user has put on the niche; 0 while it is only a calculation. */
    val stake: Double = 0.0,
)

/** What happened in a niche on a day like "2026-12-05". The expenses are without the advertising. */
@Serializable
data class NicheRecord(
    val nicheId: String,
    val day: String,
    val revenue: Double,
    val expenses: Double,
    val ads: Double,
    val leads: Int,
    val sales: Int,
)

@Serializable
data class Business(val niches: List<Niche> = emptyList(), val records: List<NicheRecord> = emptyList())

/** The level of the body, not the user's own, which is in [QuestPath]. It starts at 1; every finished quest, and every …PerLevel of each exercise add one. */
@Serializable
data class Level(
    val level: Int,
    val questsCompleted: Int = 0,
    val pushUps: Int = 0,
    val pushUpsPerLevel: Int = 100,
    val squats: Int = 0,
    val squatsPerLevel: Int = 100,
    val plankSeconds: Int = 0,
    val plankSecondsPerLevel: Int = 300,
    val pikePushUps: Int = 0,
    val pikePushUpsPerLevel: Int = 50,
    val handstandPushUps: Int = 0,
    val handstandPushUpsPerLevel: Int = 25,
    val sidePlankRaises: Int = 0,
    val sidePlankRaisesPerLevel: Int = 100,
    val neckCurls: Int = 0,
    val neckCurlsPerLevel: Int = 100,
    val neckExtensions: Int = 0,
    val neckExtensionsPerLevel: Int = 100,
)

/** The exercises whose sets the server keeps, with their [path]. */
enum class TrainingSet(val path: String) {
    PushUps("push-ups"), Squats("squats"), Plank("plank"), PikePushUps("pike-push-ups"),
    HandstandPushUps("handstand-push-ups"), SidePlankRaises("side-plank-raises"),
    NeckCurls("neck-curls"), NeckExtensions("neck-extensions")
}

// ---- requests ----

@Serializable
internal data class SetRequest(val count: Int, val day: String)

@Serializable
internal data class LoginRequest(val email: String, val password: String)

@Serializable
internal data class RegisterRequest(val email: String, val password: String, val name: String)

@Serializable
internal data class RefreshRequest(val refreshToken: String)

@Serializable
internal data class EmailRequest(val email: String)

@Serializable
internal data class ChangePasswordRequest(val currentPassword: String, val newPassword: String)

@Serializable
internal data class CreatePostRequest(val body: String, val replyToId: String? = null)

/** A story to publish (POST /posts) or the new version of one (PATCH /posts/{id}). */
@Serializable
data class ArticleInput(
    val title: String,
    val subtitle: String = "",
    val coverUrl: String = "",
    val contentHtml: String,
)

/** A story not published yet; [markdown] is the editor's text. */
data class StoryDraft(val title: String, val subtitle: String, val coverUrl: String, val markdown: String) {
    val isEmpty: Boolean get() = title.isBlank() && subtitle.isBlank() && coverUrl.isEmpty() && markdown.isBlank()
}

@Serializable
internal data class UploadResponse(val url: String)

/** First and only message of the client on the live socket. */
@Serializable
internal data class LiveAuth(val token: String)

@Serializable
internal data class UnreadCount(val count: Int = 0)

@Serializable
internal data class ErrorBody(val error: String? = null)

class ApiException(val status: Int, message: String) : Exception(message)
