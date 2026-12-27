package com.erkek.app.ui.social

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.erkek.app.data.ApiException
import com.erkek.app.data.AppContainer
import com.erkek.app.data.Friends
import com.erkek.app.data.Message
import com.erkek.app.data.Named
import com.erkek.app.data.Page
import com.erkek.app.data.Person
import com.erkek.app.data.UserRef
import com.erkek.app.ui.UiError
import com.erkek.app.ui.toUiError
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.time.ExperimentalTime
import kotlin.time.Instant
import kotlin.uuid.ExperimentalUuidApi
import kotlin.uuid.Uuid

/** Max message length, counted in code points like the API does. */
const val MESSAGE_MAX = 2000

/** The community: friends with their chats, requests, and the people to befriend. */
class CommunityViewModel(private val container: AppContainer) : ViewModel() {
    var friends by mutableStateOf<Friends?>(null)
        private set
    var blocked by mutableStateOf<List<UserRef>>(emptyList())
        private set
    var error by mutableStateOf<UiError?>(null)
        private set
    var busy by mutableStateOf(false)
        private set
    var query by mutableStateOf("")
        private set

    val people = Paged<Person>(viewModelScope, { container.api.people(query.trim(), it) })
    private var searching: Job? = null

    /** Loads everything anew; what is on screen stays until then. */
    fun load() {
        error = null
        viewModelScope.launch {
            runCatching { container.community.refresh() }.onFailure { error = it.toUiError() }
            if (container.community.state.value?.unlocked != true) return@launch
            people.refresh(pull = true)
            loadFriends()
            runCatching { container.api.blocked() }.onSuccess { blocked = it }
        }
    }

    suspend fun loadFriends() {
        runCatching { container.api.friends() }
            .onSuccess { friends = it; error = null }
            .onFailure { if (friends == null) error = it.toUiError() else it.toUiError() }
    }

    fun search(text: String) {
        query = text
        searching?.cancel()
        searching = viewModelScope.launch {
            delay(300)
            people.refresh()
        }
    }

    fun befriend(user: Named, onError: (UiError) -> Unit) = act(onError) {
        setFriendship(user, container.api.befriend(user.username).friendship)
    }

    fun unfriend(user: Named, onError: (UiError) -> Unit) = act(onError) {
        container.api.unfriend(user.username)
        setFriendship(user, "none")
    }

    fun unblock(user: Named, onError: (UiError) -> Unit) = act(onError) {
        container.api.unblock(user.username)
        blocked = blocked.filterNot { it.username == user.username }
        people.refresh(pull = true)
    }

    private fun setFriendship(user: Named, friendship: String) =
        people.update { list -> list.map { if (it.username == user.username) it.copy(friendship = friendship) else it } }

    private fun act(onError: (UiError) -> Unit, block: suspend () -> Unit) {
        if (busy) return
        busy = true
        viewModelScope.launch {
            runCatching {
                block()
                loadFriends()
                container.community.refresh()
            }.onFailure { onError(it.toUiError()) }
            busy = false
        }
    }
}

/** A chat as shown: newest first, and the cursor of the messages before it. */
data class Chat(val messages: List<Message>, val earlier: String?) {
    /** Puts an older page, or one message, into the chat. */
    fun with(more: List<Message>, earlier: String? = this.earlier) = Chat(merge(messages, more), earlier)
}

/**
 * Puts the newest page into what is shown. Messages that are there already are updated, as they may have been read
 * since. If so much was written that the page no longer reaches the shown messages, it replaces them rather than
 * leave a gap.
 */
internal fun Chat?.withNewest(page: Page<Message>): Chat {
    val known = this?.messages?.mapTo(HashSet()) { it.id }
    if (known == null || (page.nextCursor != null && page.items.none { it.id in known })) return Chat(page.items, page.nextCursor)
    return with(page.items)
}

@OptIn(ExperimentalTime::class)
private fun merge(shown: List<Message>, page: List<Message>): List<Message> =
    (shown.associateBy { it.id } + page.associateBy { it.id }).values
        .sortedByDescending { runCatching { Instant.parse(it.createdAt) }.getOrDefault(Instant.DISTANT_PAST) }

/** A chat with a friend; the screen calls [poll] every few seconds while it is visible. */
class ChatViewModel(private val container: AppContainer, val username: String) : ViewModel() {
    var chat by mutableStateOf<Chat?>(null)
        private set
    /** No longer friends, or no such person. */
    var closed by mutableStateOf(false)
        private set
    var error by mutableStateOf<UiError?>(null)
        private set
    var draft by mutableStateOf("")
    var sending by mutableStateOf(false)
        private set

    private var loadingEarlier = false

    /** The message being sent keeps its id until it arrives, so a retry can't repeat it. */
    private var outgoing: Pair<String, String>? = null

    val canSend: Boolean get() = chat != null && !sending && draft.isNotBlank() && draft.trim().codePointLength() <= MESSAGE_MAX

    suspend fun poll() {
        if (closed) return
        runCatching { container.api.messages(username) }
            .onSuccess { page ->
                error = null
                chat = chat.withNewest(page)
                if (page.items.any { !it.mine && !it.read }) {
                    runCatching {
                        container.api.readMessages(username)
                        container.community.refresh()
                    }.onFailure { it.toUiError() }
                }
            }
            .onFailure {
                val e = it.toUiError()
                if (it is ApiException && (it.status == 403 || it.status == 404)) closed = true else error = e
            }
    }

    fun loadEarlier() {
        val cursor = chat?.earlier ?: return
        if (loadingEarlier) return
        loadingEarlier = true
        viewModelScope.launch {
            // On failure scrolling to the end tries again.
            runCatching { container.api.messages(username, cursor) }
                .onSuccess { page -> chat = chat?.with(page.items, page.nextCursor) }
            loadingEarlier = false
        }
    }

    @OptIn(ExperimentalUuidApi::class)
    fun send(onError: (UiError) -> Unit) {
        if (!canSend) return
        val body = draft.trim()
        val message = outgoing?.takeIf { it.second == body } ?: (Uuid.random().toString() to body).also { outgoing = it }
        sending = true
        viewModelScope.launch {
            runCatching { container.api.sendMessage(username, message.first, body) }
                .onSuccess {
                    outgoing = null
                    // Keeps what was typed meanwhile.
                    if (draft.trim() == body) draft = ""
                    chat = chat?.with(listOf(it))
                }
                .onFailure { onError(it.toUiError()) }
            sending = false
        }
    }

    fun unfriend(onDone: () -> Unit, onError: (UiError) -> Unit) = leave(onDone, onError) { container.api.unfriend(username) }

    fun block(onDone: () -> Unit, onError: (UiError) -> Unit) = leave(onDone, onError) { container.api.block(username) }

    private fun leave(onDone: () -> Unit, onError: (UiError) -> Unit, call: suspend () -> Unit) {
        viewModelScope.launch {
            runCatching { call() }.onSuccess { onDone() }.onFailure { onError(it.toUiError()) }
        }
    }
}
