package com.erkek.app.data

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.async
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import androidx.compose.ui.graphics.ImageBitmap
import org.jetbrains.compose.resources.decodeToImageBitmap

/** The signed-in user, shared by the screens that show or change it. */
class AccountRepository(private val api: ApiClient) {
    private val _user = MutableStateFlow<User?>(null)
    val user: StateFlow<User?> = _user.asStateFlow()

    suspend fun refresh(): User = api.me().also { _user.value = it }

    suspend fun update(patch: ProfilePatch): User = api.updateMe(patch).also { _user.value = it }

    fun clear() {
        _user.value = null
    }
}

/**
 * Keeps every screen's copy of a post in step: a like on the post page shows in the timeline
 * behind it, a deleted post disappears everywhere, a new post appears at the top of Home.
 */
class PostsRepository(private val api: ApiClient) {
    private val _updated = MutableStateFlow<Map<String, Post>>(emptyMap())

    /** Newer versions of posts than the ones lists loaded. */
    val updated: StateFlow<Map<String, Post>> = _updated.asStateFlow()

    private val _deleted = MutableStateFlow<Set<String>>(emptySet())
    val deleted: StateFlow<Set<String>> = _deleted.asStateFlow()

    private val _created = MutableSharedFlow<Post>(extraBufferCapacity = 8, onBufferOverflow = BufferOverflow.DROP_OLDEST)

    /** Posts and replies published from this device. */
    val created: SharedFlow<Post> = _created.asSharedFlow()

    /** The new story being written, kept while the user leaves the editor (not across launches). */
    var storyDraft: StoryDraft? = null

    /** Posts seen in any list, so the reply screen can show what is being replied to. */
    private val known = mutableMapOf<String, Post>()

    fun remember(posts: Iterable<Post>) {
        posts.forEach { known[it.id] = it }
    }

    fun find(id: String): Post? = _updated.value[id] ?: known[id]

    private fun put(post: Post) {
        known[post.id] = post
        _updated.update { it + (post.id to post) }
    }

    /** Optimistic toggle: shows the change at once, then the server's counts, or rolls back. */
    suspend fun setLike(post: Post, on: Boolean) = optimistic(post, post.copy(liked = on, likeCount = post.likeCount + if (on) 1 else -1)) {
        api.like(post.id, on)
    }

    suspend fun setRepost(post: Post, on: Boolean) =
        optimistic(post, post.copy(reposted = on, repostCount = post.repostCount + if (on) 1 else -1)) { api.repost(post.id, on) }

    private suspend fun optimistic(before: Post, guess: Post, call: suspend () -> Post) {
        put(guess)
        try {
            put(call())
        } catch (e: Throwable) {
            put(before)
            throw e
        }
    }

    suspend fun create(body: String, replyTo: Post?): Post {
        val post = api.createPost(body, replyTo?.id)
        put(post)
        replyTo?.let { find(it.id) ?: it }?.let { parent -> put(parent.copy(replyCount = parent.replyCount + 1)) }
        _created.tryEmit(post)
        return post
    }

    /** Publishes a story; it appears on top of Home. */
    suspend fun createArticle(input: ArticleInput): Post {
        val post = api.createArticle(input)
        put(post)
        _created.tryEmit(post)
        return post
    }

    suspend fun updateArticle(id: String, input: ArticleInput): Post = api.updateArticle(id, input).also(::put)

    suspend fun delete(post: Post) {
        api.deletePost(post.id)
        _deleted.update { it + post.id }
    }

    fun clear() {
        storyDraft = null
        known.clear()
        _updated.value = emptyMap()
        _deleted.value = emptySet()
    }
}

/** Unread notifications count for the tab badge. */
class NotificationsRepository(private val api: ApiClient) {
    private val _unread = MutableStateFlow(0)
    val unread: StateFlow<Int> = _unread.asStateFlow()

    suspend fun refreshUnread() {
        _unread.value = api.unreadCount()
    }

    suspend fun markAllRead() {
        api.markNotificationsRead()
        _unread.value = 0
    }

    fun clear() {
        _unread.value = 0
    }
}

/** Whether the community is open and what waits there, for the badges. */
class CommunityRepository(private val api: ApiClient) {
    private val _state = MutableStateFlow<Community?>(null)
    val state: StateFlow<Community?> = _state.asStateFlow()

    suspend fun refresh() {
        _state.value = api.community()
    }

    fun clear() {
        _state.value = null
    }
}

/**
 * Decoded images by URL (story covers and inline images), kept within a memory budget. Uploaded
 * images never change, so an entry never goes stale.
 */
class ImageCache(private val api: ApiClient, private val budgetBytes: Long = 64L * 1024 * 1024) {
    private val entries = LinkedHashMap<String, ImageBitmap>()
    private val inFlight = mutableMapOf<String, Deferred<ImageBitmap>>()
    private val mutex = Mutex()
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    fun cached(path: String): ImageBitmap? = entries[path]

    suspend fun load(path: String): ImageBitmap {
        val job = mutex.withLock {
            entries[path]?.let { return it }
            inFlight.getOrPut(path) {
                scope.async {
                    try {
                        val image = api.download(path).decodeToImageBitmap()
                        mutex.withLock { store(path, image) }
                        image
                    } finally {
                        mutex.withLock { inFlight.remove(path) }
                    }
                }
            }
        }
        return job.await()
    }

    private fun store(path: String, image: ImageBitmap) {
        entries.remove(path)
        entries[path] = image
        var total = entries.values.sumOf { it.width.toLong() * it.height * 4 }
        val iter = entries.entries.iterator()
        while (total > budgetBytes && entries.size > 1 && iter.hasNext()) {
            val e = iter.next()
            if (e.key == path) continue
            total -= e.value.width.toLong() * e.value.height * 4
            iter.remove()
        }
    }
}

/** Everything the UI needs, created once per process by the platform entry point. */
class AppContainer(val api: ApiClient, val preferences: AppPreferences) {
    val account = AccountRepository(api)
    val posts = PostsRepository(api)
    val notifications = NotificationsRepository(api)
    val community = CommunityRepository(api)
    val images = ImageCache(api)

    /** Outlives screens: used for work that must finish after the UI moved on (sign-out). */
    private val appScope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    /** Fire-and-forget calls whose result nobody waits for (view counts). */
    fun background(block: suspend () -> Unit) {
        appScope.launch { runCatching { block() } }
    }

    /** Shows the sign-in screen immediately; the server-side revoke continues in the background. */
    fun signOut() {
        appScope.launch(start = CoroutineStart.UNDISPATCHED) { api.logout() }
    }

    fun clearUserData() {
        account.clear()
        posts.clear()
        notifications.clear()
        community.clear()
    }
}
