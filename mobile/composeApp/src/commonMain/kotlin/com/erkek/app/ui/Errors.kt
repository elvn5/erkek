package com.erkek.app.ui

import androidx.compose.runtime.Composable
import com.erkek.app.data.ApiException
import com.erkek.app.resources.Res
import com.erkek.app.resources.business_limit
import com.erkek.app.resources.error_generic
import com.erkek.app.resources.error_network
import com.erkek.app.resources.error_rate_limited
import com.erkek.app.resources.error_username_reserved
import com.erkek.app.resources.error_website
import kotlinx.coroutines.CancellationException
import org.jetbrains.compose.resources.StringResource
import org.jetbrains.compose.resources.getString
import org.jetbrains.compose.resources.stringResource

/** An error as the UI shows it: a localized string, or the server's own message. */
sealed interface UiError {
    data class Localized(val res: StringResource) : UiError
    data class Server(val message: String) : UiError
}

/** Maps a failure to a [UiError]; [overrides] maps HTTP statuses to screen-specific messages. */
fun Throwable.toUiError(overrides: Map<Int, StringResource> = emptyMap()): UiError {
    if (this is CancellationException) throw this
    if (this !is ApiException) return UiError.Localized(Res.string.error_network)
    overrides[status]?.let { return UiError.Localized(it) }
    if (status == 429) return UiError.Localized(Res.string.error_rate_limited)
    val text = message.orEmpty()
    if (text.isBlank() || status >= 500) return UiError.Localized(Res.string.error_generic)
    return serverMessages[text.lowercase()]?.let { UiError.Localized(it) } ?: UiError.Server(text)
}

/** The server answers in English; these are the messages a user can run into that share a status with others. */
private val serverMessages = mapOf(
    "this username is reserved" to Res.string.error_username_reserved,
    "you can keep up to 50 niches" to Res.string.business_limit,
    "website must be an http(s) link" to Res.string.error_website,
)

@Composable
fun UiError.text(): String = when (this) {
    is UiError.Localized -> stringResource(res)
    is UiError.Server -> message
}

suspend fun UiError.resolve(): String = when (this) {
    is UiError.Localized -> getString(res)
    is UiError.Server -> message
}
