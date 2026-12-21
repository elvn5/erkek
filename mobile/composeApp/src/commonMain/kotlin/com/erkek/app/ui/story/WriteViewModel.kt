package com.erkek.app.ui.story

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.text.input.TextFieldValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.erkek.app.data.AppContainer
import com.erkek.app.data.ArticleInput
import com.erkek.app.data.Post
import com.erkek.app.data.StoryDraft
import com.erkek.app.resources.Res
import com.erkek.app.resources.post_not_found
import com.erkek.app.resources.write_image_too_large
import com.erkek.app.resources.write_image_type
import com.erkek.app.resources.write_image_unreadable
import com.erkek.app.resources.write_not_yours
import com.erkek.app.ui.UiError
import com.erkek.app.ui.toUiError
import kotlinx.coroutines.launch

const val TITLE_MAX = 150
const val SUBTITLE_MAX = 200

/**
 * The story editor: a new story ([editId] null, kept as an in-memory draft while the user is
 * away) or one of the user's own stories.
 */
class WriteViewModel(private val container: AppContainer, val editId: String?) : ViewModel() {
    var title by mutableStateOf("")
        private set
    var subtitle by mutableStateOf("")
        private set
    var cover by mutableStateOf("")
        private set
    var body by mutableStateOf(TextFieldValue(""))
    var preview by mutableStateOf(false)

    var loading by mutableStateOf(editId != null)
        private set
    var loadError by mutableStateOf<UiError?>(null)
        private set

    private var uploads by mutableIntStateOf(0)
    var coverUploading by mutableStateOf(false)
        private set
    val uploading: Boolean get() = uploads > 0

    var busy by mutableStateOf(false)
        private set
    var error by mutableStateOf<UiError?>(null)
    var published by mutableStateOf<Post?>(null)
        private set

    private var finished = false

    val canPublish: Boolean
        get() = title.isNotBlank() && body.text.isNotBlank() && !busy && !uploading && !loading

    val draft: StoryDraft get() = StoryDraft(title, subtitle, cover, body.text)

    init {
        if (editId != null) {
            load()
        } else {
            container.posts.storyDraft?.let { d ->
                title = d.title
                subtitle = d.subtitle
                cover = d.coverUrl
                body = TextFieldValue(d.markdown)
            }
            viewModelScope.launch {
                snapshotFlow { draft }.collect { d -> if (!finished) container.posts.storyDraft = d.takeUnless { it.isEmpty } }
            }
        }
    }

    fun load() {
        val id = editId ?: return
        loading = true
        loadError = null
        viewModelScope.launch {
            runCatching { container.api.post(id).post }
                .onSuccess { p ->
                    if (p.author.id != container.account.user.value?.id && container.account.user.value != null) {
                        loadError = UiError.Localized(Res.string.write_not_yours)
                    } else {
                        title = p.title
                        subtitle = p.subtitle
                        cover = p.coverUrl
                        body = TextFieldValue(htmlToMarkdown(p.contentHtml.orEmpty()))
                    }
                }
                .onFailure { loadError = it.toUiError(mapOf(404 to Res.string.post_not_found)) }
            loading = false
        }
    }

    fun changeTitle(v: String) {
        title = v.replace('\n', ' ').take(TITLE_MAX)
    }

    fun changeSubtitle(v: String) {
        subtitle = v.replace('\n', ' ').take(SUBTITLE_MAX)
    }

    fun removeCover() {
        cover = ""
    }

    fun uploadCover(image: PickedImage?) = upload(image, isCover = true) { cover = it }

    /** Uploads [image] and puts it on its own line at the cursor. */
    fun insertImage(image: PickedImage?) = upload(image, isCover = false) { url -> body = insertBlock(body, "![]($url)") }

    private fun upload(image: PickedImage?, isCover: Boolean, onDone: (String) -> Unit) {
        if (image == null) {
            error = UiError.Localized(Res.string.write_image_unreadable)
            return
        }
        error = null
        uploads++
        if (isCover) coverUploading = true
        viewModelScope.launch {
            runCatching { container.api.uploadImage(image.bytes, image.mimeType) }
                .onSuccess(onDone)
                .onFailure {
                    error = it.toUiError(mapOf(413 to Res.string.write_image_too_large, 415 to Res.string.write_image_type))
                }
            uploads--
            if (isCover) coverUploading = false
        }
    }

    fun publish() {
        if (!canPublish) return
        busy = true
        error = null
        val input = ArticleInput(
            title = title.trim(), subtitle = subtitle.trim(), coverUrl = cover, contentHtml = markdownToHtml(body.text),
        )
        viewModelScope.launch {
            runCatching {
                if (editId != null) container.posts.updateArticle(editId, input) else container.posts.createArticle(input)
            }.onSuccess {
                finished = true
                if (editId == null) container.posts.storyDraft = null
                published = it
            }.onFailure { error = it.toUiError() }
            busy = false
        }
    }

    fun discard() {
        finished = true
        if (editId == null) container.posts.storyDraft = null
    }
}
