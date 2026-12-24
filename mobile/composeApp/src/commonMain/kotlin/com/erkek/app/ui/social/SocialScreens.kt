package com.erkek.app.ui.social

import androidx.compose.ui.draw.clip
import com.erkek.app.resources.story_edited
import com.erkek.app.resources.story_title
import com.erkek.app.resources.write_new
import com.erkek.app.ui.story.CoverMaxHeight
import com.erkek.app.ui.story.RemoteImage
import com.erkek.app.ui.story.StoryColumnWidth
import androidx.compose.foundation.layout.widthIn
import com.erkek.app.ui.story.StoryBody
import com.erkek.app.ui.story.readTime
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Clear
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.erkek.app.data.Notification
import com.erkek.app.resources.Res
import com.erkek.app.resources.action_back
import com.erkek.app.resources.action_cancel
import com.erkek.app.resources.action_retry
import com.erkek.app.resources.app_name
import com.erkek.app.resources.compose_placeholder
import com.erkek.app.resources.compose_post
import com.erkek.app.resources.compose_reply
import com.erkek.app.resources.compose_reply_placeholder
import com.erkek.app.resources.compose_reply_sent
import com.erkek.app.resources.compose_sent
import com.erkek.app.resources.explore_people
import com.erkek.app.resources.explore_search
import com.erkek.app.resources.explore_top
import com.erkek.app.resources.explore_trending
import com.erkek.app.resources.explore_trend_posts
import com.erkek.app.resources.explore_no_people
import com.erkek.app.resources.explore_no_results
import com.erkek.app.resources.explore_no_results_text
import com.erkek.app.resources.explore_no_trends
import com.erkek.app.resources.explore_who_to_follow
import com.erkek.app.resources.history_clear
import com.erkek.app.resources.history_clear_text
import com.erkek.app.resources.history_clear_title
import com.erkek.app.resources.history_empty
import com.erkek.app.resources.history_empty_text
import com.erkek.app.resources.history_title
import com.erkek.app.resources.home_empty_following
import com.erkek.app.resources.home_empty_following_text
import com.erkek.app.resources.home_empty_for_you
import com.erkek.app.resources.home_empty_for_you_text
import com.erkek.app.resources.home_following
import com.erkek.app.resources.home_for_you
import com.erkek.app.resources.notifications_all
import com.erkek.app.resources.notifications_empty
import com.erkek.app.resources.notifications_empty_all
import com.erkek.app.resources.notifications_empty_mentions
import com.erkek.app.resources.notifications_followed
import com.erkek.app.resources.notifications_liked
import com.erkek.app.resources.notifications_mentions
import com.erkek.app.resources.notifications_reposted
import com.erkek.app.resources.notifications_title
import com.erkek.app.resources.post_title
import com.erkek.app.resources.post_views
import com.erkek.app.ui.ErkekLogo
import com.erkek.app.ui.ErrorText
import com.erkek.app.ui.UiError
import com.erkek.app.ui.resolve
import com.erkek.app.ui.text
import kotlinx.coroutines.launch
import org.jetbrains.compose.resources.getString
import org.jetbrains.compose.resources.pluralStringResource
import org.jetbrains.compose.resources.stringResource

// ---- Home ----

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeScreen(vm: HomeViewModel) {
    val nav = LocalNavigator.current
    val me by LocalContainer.current.account.user.collectAsStateWithLifecycle()
    var tab by rememberTab()
    val forYouList = rememberLazyListState()
    val followingList = rememberLazyListState()
    Scaffold(
        topBar = {
            Column {
                TopAppBar(
                    title = { Icon(ErkekLogo, stringResource(Res.string.app_name), Modifier.size(36.dp)) },
                    navigationIcon = {
                        me?.let { u -> Box(Modifier.padding(horizontal = 12.dp)) { Avatar(u, 32.dp) { nav.profile(u.username) } } }
                    },
                )
                SocialTabs(listOf(stringResource(Res.string.home_for_you), stringResource(Res.string.home_following)), tab) { tab = it }
            }
        },
        floatingActionButton = { ComposeFab() },
        contentWindowInsets = androidx.compose.foundation.layout.WindowInsets(0),
    ) { padding ->
        val modifier = Modifier.padding(padding)
        if (tab == 0) {
            FeedList(vm.forYou, modifier, forYouList) {
                EmptyState(stringResource(Res.string.home_empty_for_you), stringResource(Res.string.home_empty_for_you_text))
            }
        } else {
            FeedList(vm.following, modifier, followingList) {
                EmptyState(stringResource(Res.string.home_empty_following), stringResource(Res.string.home_empty_following_text))
            }
        }
    }
}

@Composable
fun ComposeFab() {
    val nav = LocalNavigator.current
    FloatingActionButton(onClick = { nav.write() }, containerColor = MaterialTheme.colorScheme.primary) {
        Icon(Icons.Filled.Add, stringResource(Res.string.write_new), tint = MaterialTheme.colorScheme.onPrimary)
    }
}

@Composable
fun BackButton() {
    val nav = LocalNavigator.current
    IconButton(onClick = nav::back) { Icon(Icons.AutoMirrored.Filled.ArrowBack, stringResource(Res.string.action_back)) }
}

// ---- Compose ----

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ComposeScreen(vm: ComposeViewModel) {
    val nav = LocalNavigator.current
    val snackbar = LocalSnackbar.current
    val me by LocalContainer.current.account.user.collectAsStateWithLifecycle()
    val focus = remember { FocusRequester() }
    val sent = vm.sent
    LaunchedEffect(sent) {
        if (sent != null) {
            nav.back()
            snackbar.showSnackbar(getString(if (sent.replyToId != null) Res.string.compose_reply_sent else Res.string.compose_sent))
        }
    }
    LaunchedEffect(Unit) { focus.requestFocus() }
    Scaffold(
        topBar = {
            TopAppBar(
                title = {},
                navigationIcon = { IconButton(onClick = nav::back) { Icon(Icons.Filled.Close, stringResource(Res.string.action_cancel)) } },
                actions = {
                    Button(onClick = vm::submit, enabled = vm.canPost, modifier = Modifier.padding(end = 8.dp)) {
                        if (vm.busy) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
                        else Text(stringResource(if (vm.replyTo != null) Res.string.compose_reply else Res.string.compose_post))
                    }
                },
            )
        },
    ) { padding ->
        Column(
            Modifier.padding(padding).consumeWindowInsets(padding).imePadding().fillMaxSize().verticalScroll(rememberScrollState()),
        ) {
            vm.replyTo?.let { parent ->
                Row(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                    Avatar(parent.author)
                    Spacer(Modifier.width(10.dp))
                    Column {
                        Text(
                            "${parent.author.displayName()}  @${parent.author.username} · ${relativeTime(parent.createdAt)}",
                            fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis,
                        )
                        if (parent.isStory) Text(parent.title, fontWeight = FontWeight.Bold, maxLines = 3, overflow = TextOverflow.Ellipsis)
                        Text(parent.body, maxLines = 6, overflow = TextOverflow.Ellipsis)
                        ReplyingTo(parent.author.username)
                    }
                }
            }
            Row(Modifier.padding(horizontal = 16.dp)) {
                me?.let { Avatar(it) }
                TextField(
                    value = vm.text,
                    onValueChange = { vm.text = it },
                    placeholder = {
                        Text(stringResource(if (vm.replyTo != null) Res.string.compose_reply_placeholder else Res.string.compose_placeholder))
                    },
                    colors = TextFieldDefaults.colors(
                        focusedContainerColor = Color.Transparent, unfocusedContainerColor = Color.Transparent,
                        focusedIndicatorColor = Color.Transparent, unfocusedIndicatorColor = Color.Transparent,
                    ),
                    textStyle = MaterialTheme.typography.titleMedium,
                    modifier = Modifier.weight(1f).focusRequester(focus),
                )
            }
            Row(Modifier.fillMaxWidth().padding(16.dp), horizontalArrangement = Arrangement.End, verticalAlignment = Alignment.CenterVertically) {
                ErrorText(vm.error)
                Spacer(Modifier.weight(1f))
                if (vm.text.isNotEmpty()) CharacterRing(vm.left)
            }
        }
    }
}

/** Circle that fills up towards the 280-character limit; shows the count in the last 20. */
@Composable
private fun CharacterRing(left: Int) {
    val color = when {
        left < 0 -> MaterialTheme.colorScheme.error
        left <= 20 -> Color(0xFFFFD400)
        else -> MaterialTheme.colorScheme.primary
    }
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        if (left <= 20) Text(left.toString(), color = color, style = MaterialTheme.typography.labelLarge)
        CircularProgressIndicator(
            progress = { ((POST_MAX - left).toFloat() / POST_MAX).coerceIn(0f, 1f) },
            modifier = Modifier.size(22.dp), color = color, strokeWidth = 3.dp,
            trackColor = MaterialTheme.colorScheme.outlineVariant,
        )
    }
}

// ---- Post ----

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PostDetailScreen(vm: PostDetailViewModel) {
    val nav = LocalNavigator.current
    val detail by vm.detail.collectAsStateWithLifecycle()
    val error by vm.error.collectAsStateWithLifecycle()
    val deleted by LocalContainer.current.posts.deleted.collectAsStateWithLifecycle()
    val repliesState by vm.replies.state.collectAsStateWithLifecycle()
    val listState = rememberLazyListState()
    LoadMoreEffect(listState, vm.replies::loadMore)

    val d = detail
    LaunchedEffect(d?.post?.id in deleted) { if (d != null && d.post.id in deleted) nav.back() }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(stringResource(if (detail?.post?.isStory == true) Res.string.story_title else Res.string.post_title)) },
                navigationIcon = { BackButton() },
            )
        },
        contentWindowInsets = androidx.compose.foundation.layout.WindowInsets(0),
    ) { padding ->
        if (d == null) {
            Box(Modifier.padding(padding).fillMaxSize(), contentAlignment = Alignment.Center) {
                val e = error
                if (e != null) ErrorWithRetry(e, vm::load) else CircularProgressIndicator()
            }
            return@Scaffold
        }
        val post = rememberLivePost(d.post)
        val replies = remember(repliesState.items, deleted) { repliesState.items.filterNot { it.post.id in deleted } }
        PullToRefreshBox(isRefreshing = repliesState.refreshing, onRefresh = vm::load, modifier = Modifier.padding(padding).fillMaxSize()) {
            LazyColumn(Modifier.fillMaxSize(), state = listState) {
                items(d.ancestors.filterNot { it.id in deleted }, key = { "a" + it.id }) { PostCard(it, threadLine = true, showReplyingTo = false) }
                item(key = "main") {
                    // Like / repost results carry no contentHtml: keep the loaded body.
                    if (post.isStory) StoryPost(post, post.contentHtml ?: d.post.contentHtml) else MainPost(post)
                }
                item(key = "reply") {
                    Row(
                        Modifier.fillMaxWidth().clickable { nav.compose(post) }.padding(16.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        LocalContainer.current.account.user.collectAsStateWithLifecycle().value?.let { Avatar(it, 32.dp) }
                        Spacer(Modifier.width(12.dp))
                        Text(stringResource(Res.string.compose_reply_placeholder), color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                }
                items(replies, key = { "r" + it.post.id }) {
                    PostCard(it.post, showReplyingTo = false)
                    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                }
                pagedFooter(repliesState, vm.replies::retry) {}
            }
        }
    }
}

@Composable
private fun MainPost(post: com.erkek.app.data.Post) {
    val nav = LocalNavigator.current
    Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Avatar(post.author) { nav.profile(post.author.username) }
            Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f).clickable { nav.profile(post.author.username) }) {
                Text(post.author.displayName(), fontWeight = FontWeight.Bold)
                Text("@${post.author.username}", color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            PostMenu(post)
        }
        if (post.replyToUsername != null) Box(Modifier.padding(top = 8.dp)) { ReplyingTo(post.replyToUsername) }
        RichText(post.body, MaterialTheme.typography.titleLarge, Modifier.padding(vertical = 10.dp))
        Text(
            fullTime(post.createdAt) + " · " + pluralStringResource(Res.plurals.post_views, post.viewCount, compactNumber(post.viewCount)),
            color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium,
        )
        HorizontalDivider(Modifier.padding(top = 10.dp), color = MaterialTheme.colorScheme.outlineVariant)
        PostActions(post)
    }
    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
}

/** A story: title, subtitle, byline with reading time, cover, then the body. */
@Composable
private fun StoryPost(post: com.erkek.app.data.Post, html: String?) {
    val nav = LocalNavigator.current
    Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
    Column(Modifier.widthIn(max = StoryColumnWidth).fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp)) {
        Text(post.title, style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.ExtraBold)
        if (post.subtitle.isNotBlank()) {
            Text(
                post.subtitle, style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(top = 6.dp),
            )
        }
        Row(Modifier.padding(top = 14.dp), verticalAlignment = Alignment.CenterVertically) {
            Avatar(post.author) { nav.profile(post.author.username) }
            Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f).clickable { nav.profile(post.author.username) }) {
                Text(post.author.displayName(), fontWeight = FontWeight.Bold)
                Text(
                    buildString {
                        append(readTime(post)).append(" · ").append(dayHeading(post.createdAt))
                        if (post.updatedAt != null) append(" · ").append(stringResource(Res.string.story_edited))
                    },
                    color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium,
                )
            }
            PostMenu(post)
        }
        if (post.coverUrl.isNotEmpty()) {
            RemoteImage(
                post.coverUrl, Modifier.padding(top = 16.dp).clip(RoundedCornerShape(4.dp)),
                androidx.compose.ui.layout.ContentScale.Crop, fitWidth = true, maxHeight = CoverMaxHeight,
            )
        }
        if (html != null) {
            StoryBody(html, Modifier.padding(top = 18.dp))
        } else {
            Text(post.body, style = MaterialTheme.typography.bodyLarge, modifier = Modifier.padding(top = 18.dp))
            Box(Modifier.fillMaxWidth().padding(16.dp), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(Modifier.size(24.dp), strokeWidth = 2.dp)
            }
        }
        Text(
            fullTime(post.createdAt) + " · " + pluralStringResource(Res.plurals.post_views, post.viewCount, compactNumber(post.viewCount)),
            color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium,
            modifier = Modifier.padding(top = 18.dp),
        )
        HorizontalDivider(Modifier.padding(top = 10.dp), color = MaterialTheme.colorScheme.outlineVariant)
        PostActions(post)
    }
    }
    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
}

@Composable
fun ErrorWithRetry(error: UiError, onRetry: () -> Unit) {
    Column(Modifier.padding(32.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(error.text(), color = MaterialTheme.colorScheme.onSurfaceVariant)
        Button(onClick = onRetry) { Text(stringResource(Res.string.action_retry)) }
    }
}

// ---- Explore ----

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ExploreScreen(vm: ExploreViewModel) {
    val query by vm.query.collectAsStateWithLifecycle()
    var input by rememberSaveable(query) { mutableStateOf(query) }
    var tab by rememberTab(query)
    val focus = LocalFocusManager.current
    Scaffold(
        topBar = {
            Column {
                TopAppBar(
                    title = {
                        OutlinedTextField(
                            value = input, onValueChange = { input = it },
                            placeholder = { Text(stringResource(Res.string.explore_search)) },
                            leadingIcon = { Icon(Icons.Filled.Search, null) },
                            trailingIcon = {
                                if (input.isNotEmpty()) IconButton(onClick = { input = ""; vm.clear() }) { Icon(Icons.Filled.Clear, null) }
                            },
                            singleLine = true,
                            shape = RoundedCornerShape(50),
                            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                            keyboardActions = KeyboardActions(onSearch = { focus.clearFocus(); vm.search(input) }),
                            modifier = Modifier.fillMaxWidth().padding(end = 12.dp),
                        )
                    },
                    navigationIcon = { if (query.isNotEmpty()) IconButton(onClick = { input = ""; vm.clear() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, null) } },
                )
                if (query.isNotEmpty()) {
                    SocialTabs(listOf(stringResource(Res.string.explore_top), stringResource(Res.string.explore_people)), tab) { tab = it }
                }
            }
        },
        contentWindowInsets = androidx.compose.foundation.layout.WindowInsets(0),
    ) { padding ->
        val modifier = Modifier.padding(padding)
        when {
            query.isEmpty() -> ExploreHome(vm, modifier)
            tab == 0 -> FeedList(vm.posts, modifier) {
                EmptyState(stringResource(Res.string.explore_no_results, query), stringResource(Res.string.explore_no_results_text))
            }
            else -> {
                val people by vm.people.collectAsStateWithLifecycle()
                LazyColumn(modifier.fillMaxSize()) {
                    val list = people
                    when {
                        list == null -> item { Box(Modifier.fillMaxWidth().padding(24.dp), Alignment.Center) { CircularProgressIndicator() } }
                        list.isEmpty() -> item { EmptyState(stringResource(Res.string.explore_no_people, query)) }
                        else -> items(list, key = { it.id }) { UserRow(it, vm::replacePerson) }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ExploreHome(vm: ExploreViewModel, modifier: Modifier) {
    val nav = LocalNavigator.current
    val trends by vm.trends.collectAsStateWithLifecycle()
    val suggested by vm.suggested.collectAsStateWithLifecycle()
    val error by vm.error.collectAsStateWithLifecycle()
    PullToRefreshBox(isRefreshing = false, onRefresh = vm::loadExplore, modifier = modifier.fillMaxSize()) {
        LazyColumn(Modifier.fillMaxSize()) {
            error?.let { e -> item { ErrorWithRetry(e, vm::loadExplore) } }
            item { SectionTitle(stringResource(Res.string.explore_trending)) }
            val t = trends
            when {
                t == null && error == null -> item { Box(Modifier.fillMaxWidth().padding(24.dp), Alignment.Center) { CircularProgressIndicator() } }
                t.isNullOrEmpty() -> item {
                    Text(stringResource(Res.string.explore_no_trends), color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(16.dp))
                }
                else -> items(t, key = { "t" + it.tag }) { trend ->
                    Column(Modifier.fillMaxWidth().clickable { nav.explore(trend.tag) }.padding(horizontal = 16.dp, vertical = 10.dp)) {
                        Text(trend.tag, fontWeight = FontWeight.Bold)
                        Text(
                            pluralStringResource(Res.plurals.explore_trend_posts, trend.posts, compactNumber(trend.posts)),
                            color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall,
                        )
                    }
                }
            }
            val s = suggested
            if (!s.isNullOrEmpty()) {
                item { HorizontalDivider(Modifier.padding(top = 8.dp)); SectionTitle(stringResource(Res.string.explore_who_to_follow)) }
                items(s, key = { "u" + it.id }) { UserRow(it, vm::replaceSuggested) }
            }
        }
    }
}

@Composable
fun SectionTitle(text: String) {
    Text(text, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold, modifier = Modifier.padding(16.dp))
}

// ---- Notifications ----

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun NotificationsScreen(vm: NotificationsViewModel) {
    var tab by rememberTab()
    Scaffold(
        topBar = {
            Column {
                TopAppBar(title = { Text(stringResource(Res.string.notifications_title), fontWeight = FontWeight.Bold) })
                SocialTabs(listOf(stringResource(Res.string.notifications_all), stringResource(Res.string.notifications_mentions)), tab) { tab = it }
            }
        },
        contentWindowInsets = androidx.compose.foundation.layout.WindowInsets(0),
    ) { padding ->
        val paged = if (tab == 0) vm.all else vm.mentions
        val state by paged.state.collectAsStateWithLifecycle()
        val deleted by LocalContainer.current.posts.deleted.collectAsStateWithLifecycle()
        val listState = rememberLazyListState()
        LoadMoreEffect(listState, paged::loadMore)
        PullToRefreshBox(state.refreshing, onRefresh = { paged.refresh(pull = true) }, modifier = Modifier.padding(padding).fillMaxSize()) {
            LazyColumn(Modifier.fillMaxSize(), state = listState) {
                items(state.items.filterNot { it.post?.id in deleted }, key = { it.id }) { n ->
                    Box(if (n.read) Modifier else Modifier.background(MaterialTheme.colorScheme.primary.copy(alpha = 0.06f))) {
                        NotificationRow(n)
                    }
                    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                }
                pagedFooter(state, paged::retry) {
                    EmptyState(
                        stringResource(Res.string.notifications_empty),
                        stringResource(if (tab == 0) Res.string.notifications_empty_all else Res.string.notifications_empty_mentions),
                    )
                }
            }
        }
    }
}

private val LikeColor = Color(0xFFF91880)
private val RepostColor = Color(0xFF00BA7C)

@Composable
private fun NotificationRow(n: Notification) {
    val nav = LocalNavigator.current
    val post = n.post
    if ((n.kind == "reply" || n.kind == "mention") && post != null) {
        PostCard(post)
        return
    }
    val (icon, tint, verb) = when (n.kind) {
        "like" -> Triple(Icons.Filled.Favorite, LikeColor, Res.string.notifications_liked)
        "repost" -> Triple(SocialIcons.Repost, RepostColor, Res.string.notifications_reposted)
        else -> Triple(Icons.Filled.Person, MaterialTheme.colorScheme.primary, Res.string.notifications_followed)
    }
    Row(
        Modifier.fillMaxWidth().clickable { if (post != null) nav.post(post) else nav.profile(n.actor.username) }
            .padding(horizontal = 16.dp, vertical = 12.dp),
    ) {
        Icon(icon, null, Modifier.padding(start = 12.dp, end = 12.dp).size(28.dp), tint = tint)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Avatar(n.actor, 32.dp) { nav.profile(n.actor.username) }
            Text(
                buildBold(n.actor.displayName(), stringResource(verb)),
                style = MaterialTheme.typography.bodyLarge,
            )
            if (post != null) {
                Text(post.title.ifEmpty { post.body }, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 4, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}

private fun buildBold(name: String, rest: String) = androidx.compose.ui.text.buildAnnotatedString {
    pushStyle(androidx.compose.ui.text.SpanStyle(fontWeight = FontWeight.Bold))
    append(name)
    pop()
    append(" ")
    append(rest)
}

// ---- History ----

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HistoryScreen(vm: HistoryViewModel) {
    val snackbar = LocalSnackbar.current
    val scope = rememberCoroutineScope()
    var confirm by remember { mutableStateOf(false) }
    val state by vm.feed.state.collectAsStateWithLifecycle()
    val onError: (UiError) -> Unit = { e -> scope.launch { snackbar.showSnackbar(e.resolve()) } }
    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(stringResource(Res.string.history_title), fontWeight = FontWeight.Bold) },
                actions = {
                    if (state.items.isNotEmpty()) TextButton(onClick = { confirm = true }) { Text(stringResource(Res.string.history_clear)) }
                },
            )
        },
        contentWindowInsets = androidx.compose.foundation.layout.WindowInsets(0),
    ) { padding ->
        FeedList(vm.feed, Modifier.padding(padding), dayHeaders = true, onRemove = { vm.remove(it, onError) }) {
            EmptyState(stringResource(Res.string.history_empty), stringResource(Res.string.history_empty_text))
        }
    }
    if (confirm) {
        AlertDialog(
            onDismissRequest = { confirm = false },
            title = { Text(stringResource(Res.string.history_clear_title)) },
            text = { Text(stringResource(Res.string.history_clear_text)) },
            confirmButton = {
                TextButton(onClick = { confirm = false; vm.clearAll(onError) }) {
                    Text(stringResource(Res.string.history_clear), color = MaterialTheme.colorScheme.error)
                }
            },
            dismissButton = { TextButton(onClick = { confirm = false }) { Text(stringResource(Res.string.action_cancel)) } },
        )
    }
}
