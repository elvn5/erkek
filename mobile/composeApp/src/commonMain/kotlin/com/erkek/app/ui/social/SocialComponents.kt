@file:OptIn(kotlin.time.ExperimentalTime::class)

package com.erkek.app.ui.social

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withLink
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.erkek.app.data.AppContainer
import com.erkek.app.data.FeedItem
import com.erkek.app.data.Named
import com.erkek.app.data.Post
import com.erkek.app.data.UserRef
import com.erkek.app.data.UserSummary
import com.erkek.app.resources.Res
import com.erkek.app.resources.action_cancel
import com.erkek.app.resources.action_delete
import com.erkek.app.resources.action_retry
import com.erkek.app.resources.cd_like
import com.erkek.app.resources.cd_more
import com.erkek.app.resources.cd_remove
import com.erkek.app.resources.cd_reply
import com.erkek.app.resources.cd_repost
import com.erkek.app.resources.cd_share
import com.erkek.app.resources.cd_views
import com.erkek.app.resources.day_today
import com.erkek.app.resources.day_yesterday
import com.erkek.app.resources.follow
import com.erkek.app.resources.follows_you
import com.erkek.app.resources.following
import com.erkek.app.resources.months_full
import com.erkek.app.resources.months_short
import com.erkek.app.resources.post_copy_link
import com.erkek.app.resources.post_delete_text
import com.erkek.app.resources.post_delete_title
import com.erkek.app.resources.post_deleted
import com.erkek.app.resources.post_link_copied
import com.erkek.app.resources.post_replying_to
import com.erkek.app.resources.post_reposted_by
import com.erkek.app.resources.post_you_reposted
import com.erkek.app.resources.report_body
import com.erkek.app.resources.report_no_mail_app
import com.erkek.app.resources.report_post
import com.erkek.app.resources.report_subject_post
import com.erkek.app.resources.time_hours
import com.erkek.app.resources.time_minutes
import com.erkek.app.resources.time_now
import com.erkek.app.resources.time_seconds
import com.erkek.app.resources.story_delete_title
import com.erkek.app.resources.story_edit
import com.erkek.app.resources.unfollow
import com.erkek.app.ui.resolve
import com.erkek.app.ui.story.StoryCard
import com.erkek.app.ui.text
import com.erkek.app.ui.toUiError
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.launch
import org.jetbrains.compose.resources.getString
import org.jetbrains.compose.resources.stringArrayResource
import org.jetbrains.compose.resources.stringResource

// ---- app-wide wiring for the signed-in screens ----

/** Navigation actions any screen or post card may need. */
interface Navigator {
    fun post(post: Post)
    fun profile(username: String)
    fun explore(query: String)
    fun compose(replyTo: Post? = null)
    /** The story editor: a new story, or [story] (one of your own) to edit. */
    fun write(story: Post? = null)
    fun follows(username: String, followers: Boolean)
    fun settings()
    fun back()
}

val LocalNavigator = staticCompositionLocalOf<Navigator> { error("No Navigator") }
val LocalContainer = staticCompositionLocalOf<AppContainer> { error("No AppContainer") }
val LocalSnackbar = staticCompositionLocalOf<SnackbarHostState> { error("No SnackbarHostState") }

// ---- avatar, names, times ----

@Composable
fun Avatar(user: Named, size: Dp = 40.dp, onClick: (() -> Unit)? = null) {
    val letter = user.displayName().firstOrNull()?.uppercaseChar()?.toString() ?: "?"
    Box(
        Modifier.size(size).clip(CircleShape).background(Color(avatarColor(user.username)))
            .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier),
        contentAlignment = Alignment.Center,
    ) {
        Text(letter, color = Color.White, fontWeight = FontWeight.Bold, fontSize = (size.value * 0.42f).sp)
    }
}

@Composable
fun relativeTime(iso: String): String = when (val a = age(iso)) {
    null -> ""
    Age.Now -> stringResource(Res.string.time_now)
    is Age.Seconds -> stringResource(Res.string.time_seconds, a.n)
    is Age.Minutes -> stringResource(Res.string.time_minutes, a.n)
    is Age.Hours -> stringResource(Res.string.time_hours, a.n)
    is Age.Date -> {
        val month = stringArrayResource(Res.array.months_short)[a.month - 1]
        if (a.thisYear) "${a.day} $month" else "${a.day} $month ${a.year}"
    }
}

/** "15:45 · 5 Dec 2026". */
@Composable
fun fullTime(iso: String): String {
    val t = localDateTime(iso) ?: return ""
    val month = stringArrayResource(Res.array.months_short)[t.month.ordinal]
    fun Int.two() = toString().padStart(2, '0')
    return "${t.hour.two()}:${t.minute.two()} · ${t.day} $month ${t.year}"
}

/** "December 2026". */
@Composable
fun monthYear(iso: String): String {
    val t = localDateTime(iso) ?: return ""
    return "${stringArrayResource(Res.array.months_full)[t.month.ordinal]} ${t.year}"
}

@Composable
fun dayHeading(iso: String): String = when (val d = day(iso)) {
    null -> ""
    Day.Today -> stringResource(Res.string.day_today)
    Day.Yesterday -> stringResource(Res.string.day_yesterday)
    is Day.Other -> {
        val month = stringArrayResource(Res.array.months_full)[d.date.month.ordinal]
        if (d.thisYear) "${d.date.day} $month" else "${d.date.day} $month ${d.date.year}"
    }
}

// ---- rich text ----

/** Post text with tappable @mentions, #hashtags and links. */
@Composable
fun RichText(text: String, style: TextStyle = MaterialTheme.typography.bodyLarge, modifier: Modifier = Modifier) {
    val nav = LocalNavigator.current
    val linkStyle = TextLinkStyles(SpanStyle(color = MaterialTheme.colorScheme.primary))
    val annotated = remember(text, linkStyle) {
        buildAnnotatedString {
            for (s in segments(text)) {
                when (s) {
                    is Segment.Text -> append(s.text)
                    is Segment.Mention -> withLink(LinkAnnotation.Clickable("m", linkStyle) { nav.profile(s.username) }) { append(s.text) }
                    is Segment.Tag -> withLink(LinkAnnotation.Clickable("t", linkStyle) { nav.explore(s.text) }) { append(s.text) }
                    is Segment.Url -> withLink(LinkAnnotation.Url(s.href, linkStyle)) { append(s.text) }
                }
            }
        }
    }
    Text(annotated, style = style, modifier = modifier)
}

// ---- posts ----

/** Applies newer copies of posts (likes, replies) from [AppContainer.posts]. */
@Composable
fun rememberLivePost(post: Post): Post {
    val updated by LocalContainer.current.posts.updated.collectAsStateWithLifecycle()
    return updated[post.id] ?: post
}

/** One post in a timeline: header, text, and the reply / repost / like / views / share row. */
@Composable
fun PostCard(
    item: Post,
    repostedBy: UserRef? = null,
    showReplyingTo: Boolean = true,
    threadLine: Boolean = false,
    clickable: Boolean = true,
    onRemove: (() -> Unit)? = null,
) {
    val post = rememberLivePost(item)
    val nav = LocalNavigator.current
    val me by LocalContainer.current.account.user.collectAsStateWithLifecycle()
    Column(
        Modifier.fillMaxWidth()
            .then(if (clickable) Modifier.clickable { nav.post(post) } else Modifier)
            .padding(start = 16.dp, end = 8.dp, top = 10.dp, bottom = if (threadLine) 0.dp else 4.dp),
    ) {
        if (repostedBy != null) {
            Row(Modifier.padding(start = 28.dp, bottom = 2.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(SocialIcons.Repost, null, Modifier.size(14.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(Modifier.width(6.dp))
                Text(
                    if (repostedBy.id == me?.id) stringResource(Res.string.post_you_reposted)
                    else stringResource(Res.string.post_reposted_by, repostedBy.displayName()),
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.clickable { nav.profile(repostedBy.username) },
                )
            }
        }
        Row {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Avatar(post.author) { nav.profile(post.author.username) }
                if (threadLine) {
                    Box(Modifier.width(2.dp).height(48.dp).background(MaterialTheme.colorScheme.outlineVariant))
                }
            }
            Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f)) {
                PostHeader(post, onRemove)
                if (showReplyingTo && post.replyToUsername != null) {
                    ReplyingTo(post.replyToUsername)
                }
                if (post.isStory) StoryCard(post) else RichText(post.body, MaterialTheme.typography.bodyLarge)
                PostActions(post)
            }
        }
    }
}

@Composable
private fun PostHeader(post: Post, onRemove: (() -> Unit)?) {
    val nav = LocalNavigator.current
    Row(verticalAlignment = Alignment.CenterVertically) {
        Row(Modifier.weight(1f).clickable { nav.profile(post.author.username) }, verticalAlignment = Alignment.CenterVertically) {
            Text(
                post.author.displayName(), fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f, fill = false),
            )
            Spacer(Modifier.width(4.dp))
            Text(
                "@${post.author.username} · ${relativeTime(post.createdAt)}",
                color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
        if (onRemove != null) {
            IconButton(onClick = onRemove, modifier = Modifier.size(32.dp)) {
                Icon(Icons.Filled.Close, stringResource(Res.string.cd_remove), Modifier.size(18.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        PostMenu(post)
    }
}

@Composable
fun ReplyingTo(username: String) {
    val nav = LocalNavigator.current
    val text = stringResource(Res.string.post_replying_to, "@$username")
    val at = text.indexOf("@$username")
    val primary = MaterialTheme.colorScheme.primary
    Text(
        buildAnnotatedString {
            append(text)
            if (at >= 0) addStyle(SpanStyle(color = primary), at, at + username.length + 1)
        },
        style = MaterialTheme.typography.bodyMedium,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        modifier = Modifier.padding(bottom = 2.dp).clickable { nav.profile(username) },
    )
}

/** "⋮" menu: copy link, and delete for your own posts. */
@Composable
fun PostMenu(post: Post) {
    val container = LocalContainer.current
    val nav = LocalNavigator.current
    val snackbar = LocalSnackbar.current
    val clipboard = LocalClipboardManager.current
    val scope = rememberCoroutineScope()
    val me by container.account.user.collectAsStateWithLifecycle()
    var open by remember { mutableStateOf(false) }
    var confirmDelete by remember { mutableStateOf(false) }
    val report = rememberReporter()
    val reportSubject = stringResource(Res.string.report_subject_post, post.author.username)
    Box {
        IconButton(onClick = { open = true }, modifier = Modifier.size(32.dp)) {
            Icon(Icons.Filled.MoreVert, stringResource(Res.string.cd_more), Modifier.size(18.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        DropdownMenu(open, onDismissRequest = { open = false }) {
            if (post.author.id == me?.id && post.isStory) {
                DropdownMenuItem(
                    text = { Text(stringResource(Res.string.story_edit)) },
                    onClick = { open = false; nav.write(post) },
                )
            }
            if (post.author.id == me?.id) {
                DropdownMenuItem(
                    text = { Text(stringResource(Res.string.action_delete), color = MaterialTheme.colorScheme.error) },
                    onClick = { open = false; confirmDelete = true },
                )
            }
            DropdownMenuItem(
                text = { Text(stringResource(Res.string.post_copy_link)) },
                onClick = {
                    open = false
                    clipboard.setText(AnnotatedString(postUrl(container, post)))
                    scope.launch { snackbar.showSnackbar(getString(Res.string.post_link_copied)) }
                },
            )
            if (post.author.id != me?.id) {
                DropdownMenuItem(
                    text = { Text(stringResource(Res.string.report_post)) },
                    onClick = {
                        open = false
                        report(reportSubject, postUrl(container, post))
                    },
                )
            }
        }
    }
    if (confirmDelete) {
        AlertDialog(
            onDismissRequest = { confirmDelete = false },
            title = { Text(stringResource(if (post.isStory) Res.string.story_delete_title else Res.string.post_delete_title)) },
            text = { Text(stringResource(Res.string.post_delete_text)) },
            confirmButton = {
                TextButton(onClick = {
                    confirmDelete = false
                    scope.launch {
                        runCatching { container.posts.delete(post) }
                            .onSuccess { snackbar.showSnackbar(getString(Res.string.post_deleted)) }
                            .onFailure { snackbar.showSnackbar(it.toUiError().resolve()) }
                    }
                }) { Text(stringResource(Res.string.action_delete), color = MaterialTheme.colorScheme.error) }
            },
            dismissButton = { TextButton(onClick = { confirmDelete = false }) { Text(stringResource(Res.string.action_cancel)) } },
        )
    }
}

fun postUrl(container: AppContainer, post: Post): String = "${container.api.siteUrl}/${post.author.username}/status/${post.id}"

fun profileUrl(container: AppContainer, username: String): String = "${container.api.siteUrl}/$username"

/** Where in-app reports (abuse, spam, child safety) go. Also on erkek.io/child-safety.html. */
const val REPORT_EMAIL = "zetxc996@gmail.com"

/**
 * Opens the user's email app with a report addressed to [REPORT_EMAIL]: the given subject and a body
 * that asks what is wrong and carries [link]. Without an email app, copies the address instead.
 */
@Composable
fun rememberReporter(): (subject: String, link: String) -> Unit {
    val uriHandler = LocalUriHandler.current
    val clipboard = LocalClipboardManager.current
    val snackbar = LocalSnackbar.current
    val scope = rememberCoroutineScope()
    return remember(uriHandler, clipboard, snackbar, scope) {
        { subject, link ->
            scope.launch {
                val body = getString(Res.string.report_body, link)
                val uri = "mailto:$REPORT_EMAIL?subject=${percentEncode(subject)}&body=${percentEncode(body)}"
                if (runCatching { uriHandler.openUri(uri) }.isFailure) {
                    clipboard.setText(AnnotatedString(REPORT_EMAIL))
                    snackbar.showSnackbar(getString(Res.string.report_no_mail_app, REPORT_EMAIL))
                }
            }
        }
    }
}

/** RFC 3986 percent-encoding of everything but unreserved characters, for mailto query values. */
internal fun percentEncode(s: String): String = buildString {
    for (b in s.encodeToByteArray()) {
        val c = b.toInt() and 0xFF
        if (c in 'A'.code..'Z'.code || c in 'a'.code..'z'.code || c in '0'.code..'9'.code || c == '-'.code || c == '.'.code || c == '_'.code || c == '~'.code) {
            append(c.toChar())
        } else {
            append('%').append("0123456789ABCDEF"[c shr 4]).append("0123456789ABCDEF"[c and 0xF])
        }
    }
}

private val LikeColor = Color(0xFFF91880)
private val RepostColor = Color(0xFF00BA7C)

@Composable
fun PostActions(post: Post) {
    val container = LocalContainer.current
    val nav = LocalNavigator.current
    val snackbar = LocalSnackbar.current
    val clipboard = LocalClipboardManager.current
    val scope = rememberCoroutineScope()
    fun run(block: suspend () -> Unit) {
        scope.launch { runCatching { block() }.onFailure { snackbar.showSnackbar(it.toUiError().resolve()) } }
    }
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Action(SocialIcons.Reply, stringResource(Res.string.cd_reply), post.replyCount) { nav.compose(post) }
        Action(SocialIcons.Repost, stringResource(Res.string.cd_repost), post.repostCount, if (post.reposted) RepostColor else null) {
            run { container.posts.setRepost(post, !post.reposted) }
        }
        Action(
            if (post.liked) Icons.Filled.Favorite else Icons.Filled.FavoriteBorder, stringResource(Res.string.cd_like), post.likeCount,
            if (post.liked) LikeColor else null,
        ) { run { container.posts.setLike(post, !post.liked) } }
        Action(SocialIcons.Views, stringResource(Res.string.cd_views), post.viewCount) { nav.post(post) }
        Action(Icons.Filled.Share, stringResource(Res.string.cd_share), 0) {
            clipboard.setText(AnnotatedString(postUrl(container, post)))
            scope.launch { snackbar.showSnackbar(getString(Res.string.post_link_copied)) }
        }
    }
}

@Composable
private fun Action(icon: ImageVector, description: String, count: Int, tint: Color? = null, onClick: () -> Unit) {
    val color = tint ?: MaterialTheme.colorScheme.onSurfaceVariant
    Row(
        Modifier.clip(RoundedCornerShape(50)).clickable(onClick = onClick).padding(horizontal = 6.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(icon, description, Modifier.size(18.dp), tint = color)
        Text(
            if (count > 0) compactNumber(count) else "",
            style = MaterialTheme.typography.labelMedium, color = color,
            modifier = Modifier.padding(start = 4.dp).width(28.dp),
        )
    }
}

// ---- people ----

@Composable
fun FollowButton(following: Boolean, busy: Boolean = false, onToggle: () -> Unit) {
    if (following) {
        var hover by remember(following) { mutableStateOf(false) }
        OutlinedButton(onClick = { if (hover) onToggle() else hover = true }, enabled = !busy) {
            Text(stringResource(if (hover) Res.string.unfollow else Res.string.following))
        }
    } else {
        Button(
            onClick = onToggle, enabled = !busy,
            colors = ButtonDefaults.buttonColors(
                containerColor = MaterialTheme.colorScheme.onSurface, contentColor = MaterialTheme.colorScheme.surface,
            ),
        ) { Text(stringResource(Res.string.follow)) }
    }
}

/** A person in a list: avatar, name, handle, bio and a follow button. */
@Composable
fun UserRow(user: UserSummary, onChanged: (UserSummary) -> Unit) {
    val nav = LocalNavigator.current
    val container = LocalContainer.current
    val snackbar = LocalSnackbar.current
    val scope = rememberCoroutineScope()
    val me by container.account.user.collectAsStateWithLifecycle()
    var busy by remember { mutableStateOf(false) }
    Row(
        Modifier.fillMaxWidth().clickable { nav.profile(user.username) }.padding(horizontal = 16.dp, vertical = 10.dp),
        verticalAlignment = Alignment.Top,
    ) {
        Avatar(user)
        Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f)) {
            Text(user.displayName(), fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("@${user.username}", color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (user.followsYou) FollowsYouBadge(Modifier.padding(start = 6.dp))
            }
            if (user.bio.isNotBlank()) RichText(user.bio, MaterialTheme.typography.bodyMedium, Modifier.padding(top = 2.dp))
        }
        if (user.id != me?.id) {
            FollowButton(user.following, busy) {
                busy = true
                scope.launch {
                    runCatching { container.api.follow(user.username, !user.following) }
                        .onSuccess { p -> onChanged(user.copy(following = p.following, followsYou = p.followsYou)) }
                        .onFailure { snackbar.showSnackbar(it.toUiError().resolve()) }
                    busy = false
                }
            }
        }
    }
}

@Composable
fun FollowsYouBadge(modifier: Modifier = Modifier) {
    Text(
        stringResource(Res.string.follows_you),
        style = MaterialTheme.typography.labelSmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        modifier = modifier.clip(RoundedCornerShape(4.dp)).background(MaterialTheme.colorScheme.surfaceContainer)
            .padding(horizontal = 4.dp, vertical = 1.dp),
    )
}

// ---- lists ----

/** Calls [onEnd] when the user scrolls near the end of the list. */
@Composable
fun LoadMoreEffect(state: LazyListState, onEnd: () -> Unit) {
    val nearEnd by remember {
        derivedStateOf {
            val info = state.layoutInfo
            val last = info.visibleItemsInfo.lastOrNull()?.index ?: -1
            info.totalItemsCount == 0 || last >= info.totalItemsCount - 6
        }
    }
    LaunchedEffect(state) {
        snapshotFlow { nearEnd }.distinctUntilChanged().filter { it }.collect { onEnd() }
    }
}

/** Spinner, error with Retry, or the empty state under a paged list. */
fun <T> LazyListScope.pagedFooter(state: PagedState<T>, onRetry: () -> Unit, empty: @Composable () -> Unit) {
    item(key = "footer") {
        when {
            state.error != null -> Column(
                Modifier.fillMaxWidth().padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text(state.error.text(), color = MaterialTheme.colorScheme.onSurfaceVariant)
                Button(onClick = onRetry) { Text(stringResource(Res.string.action_retry)) }
            }
            state.loading && !state.refreshing -> Box(Modifier.fillMaxWidth().padding(24.dp), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(Modifier.size(28.dp), strokeWidth = 3.dp)
            }
            state.empty -> empty()
        }
    }
}

@Composable
fun EmptyState(title: String, text: String = "") {
    Column(Modifier.fillMaxWidth().padding(horizontal = 32.dp, vertical = 40.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(title, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.ExtraBold)
        if (text.isNotEmpty()) Text(text, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

/**
 * A timeline with pull-to-refresh and endless scrolling. [header] goes above the posts (profile
 * header, tabs); deleted posts drop out at once.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FeedList(
    paged: Paged<FeedItem>,
    modifier: Modifier = Modifier,
    listState: LazyListState = rememberLazyListState(),
    dayHeaders: Boolean = false,
    onRemove: ((FeedItem) -> Unit)? = null,
    header: LazyListScope.() -> Unit = {},
    empty: @Composable () -> Unit,
) {
    val state by paged.state.collectAsStateWithLifecycle()
    val deleted by LocalContainer.current.posts.deleted.collectAsStateWithLifecycle()
    val items = remember(state.items, deleted) { state.items.filterNot { it.post.id in deleted } }
    LoadMoreEffect(listState, paged::loadMore)
    PullToRefreshBox(isRefreshing = state.refreshing, onRefresh = { paged.refresh(pull = true) }, modifier = modifier.fillMaxSize()) {
        LazyColumn(Modifier.fillMaxSize(), state = listState) {
            header()
            itemsIndexed(items, key = { _, it -> it.post.id + "/" + (it.repostedBy?.id ?: "") + "/" + it.at }) { i, item ->
                if (dayHeaders) {
                    val heading = dayHeading(item.at)
                    if (i == 0 || dayHeading(items[i - 1].at) != heading) {
                        Text(
                            heading, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold,
                            modifier = Modifier.padding(start = 16.dp, top = 16.dp, bottom = 4.dp),
                        )
                    }
                }
                PostCard(item.post, item.repostedBy, onRemove = onRemove?.let { { it(item) } })
                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            }
            pagedFooter(state, paged::retry, empty)
        }
    }
}

/** Tabs under a screen title (For you / Following, All / Mentions, profile tabs). */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SocialTabs(titles: List<String>, selected: Int, onSelect: (Int) -> Unit) {
    androidx.compose.material3.PrimaryTabRow(selectedTabIndex = selected) {
        titles.forEachIndexed { i, title ->
            androidx.compose.material3.Tab(
                selected = i == selected, onClick = { onSelect(i) },
                selectedContentColor = MaterialTheme.colorScheme.onSurface,
                unselectedContentColor = MaterialTheme.colorScheme.onSurfaceVariant,
                text = { Text(title, fontWeight = if (i == selected) FontWeight.Bold else FontWeight.Normal) },
            )
        }
    }
}

/** Saveable tab index. */
@Composable
fun rememberTab(key: Any? = null, initial: Int = 0) = rememberSaveable(key) { mutableStateOf(initial) }
