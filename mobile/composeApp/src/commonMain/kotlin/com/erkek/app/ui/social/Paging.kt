package com.erkek.app.ui.social

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.erkek.app.data.AppContainer
import com.erkek.app.data.FeedItem
import com.erkek.app.data.Page
import com.erkek.app.ui.UiError
import com.erkek.app.ui.toUiError
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class PagedState<T>(
    val items: List<T> = emptyList(),
    /** A page is being fetched (first one or the next). */
    val loading: Boolean = false,
    /** Pull-to-refresh in progress: the old items stay on screen until the new ones arrive. */
    val refreshing: Boolean = false,
    val error: UiError? = null,
    /** No more pages. */
    val done: Boolean = false,
) {
    /** Loaded everything and there is nothing: show the empty state. */
    val empty: Boolean get() = done && items.isEmpty() && error == null
}

/** Cursor pagination over [load]: first page on [refresh], following ones on [loadMore]. */
class Paged<T>(
    private val scope: CoroutineScope,
    private val load: suspend (cursor: String?) -> Page<T>,
    private val onPage: (List<T>) -> Unit = {},
) {
    private val _state = MutableStateFlow(PagedState<T>())
    val state: StateFlow<PagedState<T>> = _state.asStateFlow()

    private var cursor: String? = null
    private var job: Job? = null

    /** Starts over; with [pull] the current items stay visible meanwhile. */
    fun refresh(pull: Boolean = false) {
        job?.cancel()
        cursor = null
        _state.update {
            if (pull) it.copy(refreshing = true, error = null) else PagedState(loading = true)
        }
        fetch(replace = true)
    }

    fun loadMore() {
        val s = _state.value
        if (s.loading || s.refreshing || s.done || s.error != null) return
        _state.update { it.copy(loading = true) }
        fetch(replace = false)
    }

    /** Retries after an error. */
    fun retry() {
        if (_state.value.items.isEmpty()) {
            refresh()
        } else {
            _state.update { it.copy(error = null) }
            loadMore()
        }
    }

    fun update(transform: (List<T>) -> List<T>) = _state.update { it.copy(items = transform(it.items)) }

    private fun fetch(replace: Boolean) {
        val from = cursor
        job = scope.launch {
            runCatching { load(from) }
                .onSuccess { page ->
                    onPage(page.items)
                    cursor = page.nextCursor
                    _state.update {
                        PagedState(
                            items = if (replace) page.items else it.items + page.items,
                            done = page.nextCursor == null,
                        )
                    }
                }
                .onFailure { e ->
                    val error = e.toUiError()
                    _state.update { it.copy(loading = false, refreshing = false, error = error) }
                }
        }
    }
}

/** A timeline: Home, a profile tab, search results, replies, history. */
open class FeedViewModel(
    protected val container: AppContainer,
    /** Puts posts published on this device at the top (Home, own profile). */
    prependCreated: ((com.erkek.app.data.Post) -> Boolean)? = null,
    load: suspend (cursor: String?) -> Page<FeedItem>,
) : ViewModel() {
    val feed = Paged(viewModelScope, load, onPage = { items -> container.posts.remember(items.map { it.post }) })

    init {
        feed.refresh()
        if (prependCreated != null) {
            viewModelScope.launch {
                container.posts.created.collect { post ->
                    if (prependCreated(post)) feed.update { listOf(FeedItem(post)) + it }
                }
            }
        }
    }
}
