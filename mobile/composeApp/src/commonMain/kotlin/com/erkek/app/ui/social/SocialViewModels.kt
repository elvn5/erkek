package com.erkek.app.ui.social

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.erkek.app.data.AppContainer
import com.erkek.app.data.FeedItem
import com.erkek.app.data.Notification
import com.erkek.app.data.Page
import com.erkek.app.data.Post
import com.erkek.app.data.PostDetail
import com.erkek.app.data.Profile
import com.erkek.app.data.ProfilePatch
import com.erkek.app.data.Trend
import com.erkek.app.data.UserSummary
import com.erkek.app.resources.Res
import com.erkek.app.resources.error_username_taken
import com.erkek.app.resources.post_not_found
import com.erkek.app.resources.profile_not_found
import com.erkek.app.ui.UiError
import com.erkek.app.ui.toUiError
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** Max post length, counted in code points like the API does. */
const val POST_MAX = 280

fun String.codePointLength(): Int {
    var n = 0
    var i = 0
    while (i < length) {
        if (this[i].isHighSurrogate() && i + 1 < length && this[i + 1].isLowSurrogate()) i++
        i++
        n++
    }
    return n
}

/** Home: For you and Following timelines; your new posts appear on top of both. */
class HomeViewModel(private val container: AppContainer) : ViewModel() {
    private fun pager(tab: String) = Paged(viewModelScope, { container.api.feed(tab, it) }, onPage = { items ->
        container.posts.remember(items.map { it.post })
    })

    val forYou = pager("for_you")
    val following = pager("following")

    init {
        forYou.refresh()
        following.refresh()
        viewModelScope.launch {
            container.posts.created.collect { post ->
                if (post.replyToId == null) listOf(forYou, following).forEach { p -> p.update { listOf(FeedItem(post)) + it } }
            }
        }
    }
}

/** New post or reply. */
class ComposeViewModel(private val container: AppContainer, replyToId: String?) : ViewModel() {
    val replyTo: Post? = replyToId?.let(container.posts::find)
    var text by mutableStateOf("")
    var busy by mutableStateOf(false)
        private set
    var error by mutableStateOf<UiError?>(null)
        private set
    var sent by mutableStateOf<Post?>(null)
        private set

    val left: Int get() = POST_MAX - text.codePointLength()
    val canPost: Boolean get() = text.isNotBlank() && left >= 0 && !busy

    fun submit() {
        if (!canPost) return
        busy = true
        error = null
        viewModelScope.launch {
            runCatching { container.posts.create(text, replyTo) }
                .onSuccess { sent = it }
                .onFailure { error = it.toUiError() }
            busy = false
        }
    }
}

/** A post with the thread above it and the replies below. */
class PostDetailViewModel(private val container: AppContainer, private val id: String) : ViewModel() {
    private val _detail = MutableStateFlow<PostDetail?>(container.posts.find(id)?.let { PostDetail(it) })
    val detail: StateFlow<PostDetail?> = _detail.asStateFlow()

    private val _error = MutableStateFlow<UiError?>(null)
    val error: StateFlow<UiError?> = _error.asStateFlow()

    val replies = Paged(viewModelScope, { container.api.replies(id, it) }, onPage = { items -> container.posts.remember(items.map { it.post }) })

    init {
        load()
        container.background { container.api.recordView(id) } // counts the view
        viewModelScope.launch {
            container.posts.created.collect { post -> if (post.replyToId == id) replies.update { listOf(FeedItem(post)) + it } }
        }
    }

    fun load() {
        _error.value = null
        viewModelScope.launch {
            runCatching { container.api.post(id) }
                .onSuccess { d ->
                    container.posts.remember(d.ancestors + d.post)
                    _detail.value = d
                }
                .onFailure { _error.value = it.toUiError(mapOf(404 to Res.string.post_not_found)) }
        }
        replies.refresh()
    }
}

/** Search, trends and who to follow. */
class ExploreViewModel(private val container: AppContainer, initialQuery: String) : ViewModel() {
    private val _query = MutableStateFlow(initialQuery.trim())

    /** The submitted search; empty shows trends. */
    val query: StateFlow<String> = _query.asStateFlow()

    private val _trends = MutableStateFlow<List<Trend>?>(null)
    val trends: StateFlow<List<Trend>?> = _trends.asStateFlow()

    private val _suggested = MutableStateFlow<List<UserSummary>?>(null)
    val suggested: StateFlow<List<UserSummary>?> = _suggested.asStateFlow()

    private val _people = MutableStateFlow<List<UserSummary>?>(null)
    val people: StateFlow<List<UserSummary>?> = _people.asStateFlow()

    private val _error = MutableStateFlow<UiError?>(null)
    val error: StateFlow<UiError?> = _error.asStateFlow()

    val posts = Paged(viewModelScope, { container.api.searchPosts(_query.value, it) }, onPage = { items ->
        container.posts.remember(items.map { it.post })
    })

    init {
        loadExplore()
        if (_query.value.isNotEmpty()) search(_query.value)
    }

    fun loadExplore() {
        _error.value = null
        viewModelScope.launch {
            runCatching {
                val t = async { container.api.trends() }
                val w = async { container.api.whoToFollow() }
                _trends.value = t.await()
                _suggested.value = w.await()
            }.onFailure { _error.value = it.toUiError() }
        }
    }

    fun search(q: String) {
        _query.value = q.trim()
        if (_query.value.isEmpty()) return
        _people.value = null
        posts.refresh()
        viewModelScope.launch {
            runCatching { container.api.searchUsers(_query.value) }
                .onSuccess { _people.value = it }
                .onFailure { _people.value = emptyList() }
        }
    }

    fun clear() {
        _query.value = ""
    }

    fun replaceSuggested(user: UserSummary) = _suggested.update { list -> list?.map { if (it.id == user.id) user else it } }

    fun replacePerson(user: UserSummary) = _people.update { list -> list?.map { if (it.id == user.id) user else it } }
}

class NotificationsViewModel(private val container: AppContainer) : ViewModel() {
    val list: Paged<Notification> = Paged(viewModelScope, container.api::notifications, onPage = ::remember)

    init {
        list.refresh()
        viewModelScope.launch {
            container.notifications.arrived.collect { n ->
                remember(listOf(n))
                val state = list.state.value
                // A first page on its way would replace it, and may have been read before it was there.
                if (state.refreshing || state.loading && state.items.isEmpty()) list.refresh(pull = state.refreshing)
                else list.update { all -> listOf(n) + all.filter { it.id != n.id } }
            }
        }
        viewModelScope.launch { container.notifications.missed.collect { catchUp() } }
    }

    private fun remember(items: List<Notification>) = container.posts.remember(items.mapNotNull { it.post })

    /** Puts what was missed on top; starts over if that is more than a page, or if older ones are gone. */
    private suspend fun catchUp() {
        val page = runCatching { container.api.notifications(null) }.getOrNull() ?: return
        remember(page.items)
        val state = list.state.value
        if (state.loading && state.items.isEmpty() || state.refreshing) return
        val merged = if (page.nextCursor == null && !state.done) null else mergeFresh(state.items, page)
        if (merged == null) list.refresh(pull = state.items.isNotEmpty()) else list.update { merged }
    }

    /** They are on screen: the dot goes out, but they stay highlighted until the user leaves. */
    fun seen() = container.background { container.notifications.markAllRead() }

    fun left() {
        if (container.notifications.unread.value == 0) list.update { all -> all.map { if (it.read) it else it.copy(read = true) } }
    }
}

/** The loaded list with a fresh first page on top; null if the two do not overlap. */
internal fun mergeFresh(loaded: List<Notification>, fresh: Page<Notification>): List<Notification>? {
    if (fresh.nextCursor == null) return fresh.items
    val at = loaded.indexOfFirst { it.id == fresh.items.lastOrNull()?.id }
    return if (at < 0) null else fresh.items + loaded.drop(at + 1)
}

enum class ProfileTab(val api: String) { Posts("posts"), Replies("replies"), Likes("likes") }

class ProfileViewModel(private val container: AppContainer, private val username: String) : ViewModel() {
    private val _profile = MutableStateFlow<Profile?>(null)
    val profile: StateFlow<Profile?> = _profile.asStateFlow()

    private val _error = MutableStateFlow<UiError?>(null)
    val error: StateFlow<UiError?> = _error.asStateFlow()

    var followBusy by mutableStateOf(false)
        private set

    private val feeds = mutableMapOf<ProfileTab, Paged<FeedItem>>()

    /** The current handle: changes when you rename yourself in Edit profile. */
    private var handle = username

    init {
        load()
        viewModelScope.launch {
            container.posts.created.collect { post ->
                if (_profile.value?.isMe == true) {
                    val tab = if (post.replyToId == null) ProfileTab.Posts else ProfileTab.Replies
                    feeds[tab]?.update { listOf(FeedItem(post)) + it }
                    if (post.replyToId == null) _profile.update { it?.copy(postsCount = it.postsCount + 1) }
                }
            }
        }
    }

    fun feed(tab: ProfileTab): Paged<FeedItem> = feeds.getOrPut(tab) {
        Paged(viewModelScope, { container.api.userPosts(handle, tab.api, it) }, onPage = { items ->
            container.posts.remember(items.map { it.post })
        }).also { it.refresh() }
    }

    fun load() {
        _error.value = null
        viewModelScope.launch {
            runCatching { container.api.profile(handle) }
                .onSuccess { _profile.value = it }
                .onFailure { _error.value = it.toUiError(mapOf(404 to Res.string.profile_not_found)) }
        }
    }

    fun refreshAll() {
        load()
        feeds.values.forEach { it.refresh(pull = true) }
    }

    fun toggleFollow(onError: (UiError) -> Unit) {
        val p = _profile.value ?: return
        followBusy = true
        viewModelScope.launch {
            runCatching { container.api.follow(p.username, !p.following) }
                .onSuccess { _profile.value = it }
                .onFailure { onError(it.toUiError()) }
            followBusy = false
        }
    }

    /** Edit profile; returns the error or null. */
    suspend fun save(patch: ProfilePatch): UiError? = runCatching {
        val user = container.account.update(patch)
        handle = user.username
        _profile.update { it?.copy(name = user.name, bio = user.bio, location = user.location, website = user.website) }
    }.exceptionOrNull()?.toUiError(mapOf(409 to Res.string.error_username_taken))
}

class FollowsViewModel(private val container: AppContainer, username: String) : ViewModel() {
    private val _name = MutableStateFlow<Profile?>(null)
    val profile: StateFlow<Profile?> = _name.asStateFlow()

    val followers = Paged(viewModelScope, { container.api.follows(username, "followers", it) })
    val following = Paged(viewModelScope, { container.api.follows(username, "following", it) })

    init {
        followers.refresh()
        following.refresh()
        viewModelScope.launch { runCatching { container.api.profile(username) }.onSuccess { _name.value = it } }
    }

    fun replace(user: UserSummary) {
        listOf(followers, following).forEach { p -> p.update { list -> list.map { if (it.id == user.id) user else it } } }
    }
}
