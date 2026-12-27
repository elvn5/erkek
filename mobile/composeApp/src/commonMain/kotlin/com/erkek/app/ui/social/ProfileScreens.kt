package com.erkek.app.ui.social

import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.compose.foundation.layout.widthIn
import com.erkek.app.ui.ScreenTitle
import com.erkek.app.ui.Tone
import com.erkek.app.ui.titleBarHeight
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.erkek.app.data.Profile
import com.erkek.app.data.ProfilePatch
import com.erkek.app.resources.Res
import com.erkek.app.resources.action_cancel
import com.erkek.app.resources.action_save
import com.erkek.app.resources.cd_more
import com.erkek.app.resources.field_bio
import com.erkek.app.resources.field_location
import com.erkek.app.resources.field_name
import com.erkek.app.resources.field_website
import com.erkek.app.resources.follows_empty_followers
import com.erkek.app.resources.follows_empty_following
import com.erkek.app.resources.follows_tab_followers
import com.erkek.app.resources.follows_tab_following
import com.erkek.app.resources.profile_edit
import com.erkek.app.resources.profile_empty_likes
import com.erkek.app.resources.profile_empty_posts
import com.erkek.app.resources.profile_empty_posts_me
import com.erkek.app.resources.profile_empty_replies
import com.erkek.app.resources.profile_followers
import com.erkek.app.resources.profile_following
import com.erkek.app.resources.profile_joined
import com.erkek.app.resources.profile_posts_count
import com.erkek.app.resources.profile_tab_likes
import com.erkek.app.resources.profile_tab_posts
import com.erkek.app.resources.profile_tab_replies
import com.erkek.app.resources.profile_updated
import com.erkek.app.resources.report_subject_user
import com.erkek.app.resources.report_user
import com.erkek.app.ui.ErrorText
import com.erkek.app.ui.UiError
import com.erkek.app.ui.resolve
import kotlinx.coroutines.launch
import org.jetbrains.compose.resources.getString
import org.jetbrains.compose.resources.pluralStringResource
import org.jetbrains.compose.resources.stringResource

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ProfileScreen(vm: ProfileViewModel, isTab: Boolean) {
    val nav = LocalNavigator.current
    val snackbar = LocalSnackbar.current
    val scope = rememberCoroutineScope()
    val profile by vm.profile.collectAsStateWithLifecycle()
    val error by vm.error.collectAsStateWithLifecycle()
    var editing by rememberSaveable { mutableStateOf(false) }
    val p = profile
    Scaffold(
        topBar = {
            TopAppBar(
                expandedHeight = titleBarHeight,
                title = {
                    if (p != null) {
                        ScreenTitle(p.displayName(), Tone.Profile, pluralStringResource(Res.plurals.profile_posts_count, p.postsCount, compactNumber(p.postsCount)))
                    }
                },
                navigationIcon = { if (!isTab) BackButton() },
                actions = {
                    if (p?.isMe == true) {
                        AccountMenu()
                    } else if (p != null) {
                        ProfileMenu(p.username)
                    }
                },
            )
        },
        floatingActionButton = { if (p?.isMe == true) ComposeFab() },
        contentWindowInsets = WindowInsets(0),
    ) { padding ->
        if (p == null) {
            Box(Modifier.padding(padding).fillMaxSize(), contentAlignment = Alignment.Center) {
                val e = error
                if (e != null) ErrorWithRetry(e, vm::load) else CircularProgressIndicator()
            }
            return@Scaffold
        }
        var tab by rememberTab(p.isMe)
        val tabs = if (p.isMe) ProfileTab.entries else listOf(ProfileTab.Posts, ProfileTab.Replies)
        val current = tabs[tab.coerceIn(tabs.indices)]
        val listState = rememberLazyListState()
        FeedList(
            vm.feed(current), Modifier.padding(padding), listState,
            header = {
                item(key = "header") {
                    ProfileHeader(p, vm.followBusy, onEdit = { editing = true }) {
                        vm.toggleFollow { e -> scope.launch { snackbar.showSnackbar(e.resolve()) } }
                    }
                }
                item(key = "tabs") {
                    SocialTabs(
                        tabs.map {
                            stringResource(
                                when (it) {
                                    ProfileTab.Posts -> Res.string.profile_tab_posts
                                    ProfileTab.Replies -> Res.string.profile_tab_replies
                                    ProfileTab.Likes -> Res.string.profile_tab_likes
                                },
                            )
                        },
                        tab,
                    ) { tab = it }
                }
            },
        ) {
            EmptyState(
                when (current) {
                    ProfileTab.Posts -> if (p.isMe) stringResource(Res.string.profile_empty_posts_me) else stringResource(Res.string.profile_empty_posts, "@${p.username}")
                    ProfileTab.Replies -> stringResource(Res.string.profile_empty_replies, "@${p.username}")
                    ProfileTab.Likes -> stringResource(Res.string.profile_empty_likes)
                },
            )
        }
    }
    if (editing && p != null) {
        EditProfileDialog(p, onDismiss = { editing = false }) { patch ->
            val e = vm.save(patch)
            if (e == null) {
                editing = false
                scope.launch { snackbar.showSnackbar(getString(Res.string.profile_updated)) }
            }
            e
        }
    }
}

@Composable
private fun ProfileHeader(p: Profile, followBusy: Boolean, onEdit: () -> Unit, onFollow: () -> Unit) {
    val nav = LocalNavigator.current
    val uri = LocalUriHandler.current
    Column {
        Box(Modifier.fillMaxWidth().height(110.dp).background(MaterialTheme.colorScheme.surfaceContainer))
        Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp), verticalAlignment = Alignment.Bottom) {
            Box(Modifier.offset(y = (-36).dp).clip(CircleShape).background(MaterialTheme.colorScheme.surface).padding(4.dp)) {
                Avatar(p, 76.dp)
            }
            Spacer(Modifier.weight(1f))
            Box(Modifier.padding(top = 10.dp)) {
                if (p.isMe) OutlinedButton(onClick = onEdit) { Text(stringResource(Res.string.profile_edit)) }
                else FollowButton(p.following, followBusy, onFollow)
            }
        }
        Column(Modifier.padding(horizontal = 16.dp).offset(y = (-24).dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(p.displayName(), style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold)
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("@${p.username}", color = MaterialTheme.colorScheme.onSurfaceVariant)
                if (p.followsYou) FollowsYouBadge(Modifier.padding(start = 6.dp))
            }
            // Only your own: how far others are with the quests stays private.
            if (p.isMe) OwnLevel()
            if (p.bio.isNotBlank()) RichText(p.bio)
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                if (p.location.isNotBlank()) Meta(Icons.Filled.LocationOn, p.location)
                if (p.website.isNotBlank()) {
                    Row(Modifier.clickable { uri.openUri(p.website) }, verticalAlignment = Alignment.CenterVertically) {
                        Icon(SocialIcons.Link, null, Modifier.size(16.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                        Spacer(Modifier.width(4.dp))
                        Text(websiteLabel(p.website), color = MaterialTheme.colorScheme.primary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
            }
            if (p.createdAt.isNotEmpty()) Meta(Icons.Filled.DateRange, stringResource(Res.string.profile_joined, monthYear(p.createdAt)))
            Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                Count(p.followingCount, stringResource(Res.string.profile_following)) { nav.follows(p.username, followers = false) }
                Count(p.followersCount, pluralStringResource(Res.plurals.profile_followers, p.followersCount)) { nav.follows(p.username, followers = true) }
            }
        }
    }
}

@Composable
private fun OwnLevel() {
    val container = LocalContainer.current
    val level by container.level.state.collectAsStateWithLifecycle()
    // Also on the way back from the quests.
    LifecycleStartEffect(container) {
        container.background { container.level.refresh() }
        onStopOrDispose {}
    }
    level?.let { MemberLevel(it, Modifier.widthIn(max = 320.dp).padding(vertical = 4.dp)) }
}

@Composable
private fun Meta(icon: ImageVector, text: String) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Icon(icon, null, Modifier.size(16.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
        Spacer(Modifier.width(4.dp))
        Text(text, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
    }
}

@Composable
private fun Count(n: Int, label: String, onClick: () -> Unit) {
    Row(Modifier.clickable(onClick = onClick)) {
        Text(compactNumber(n), fontWeight = FontWeight.Bold)
        Spacer(Modifier.width(4.dp))
        Text(label, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
private fun EditProfileDialog(p: Profile, onDismiss: () -> Unit, onSave: suspend (ProfilePatch) -> UiError?) {
    val scope = rememberCoroutineScope()
    var name by rememberSaveable { mutableStateOf(p.name) }
    var bio by rememberSaveable { mutableStateOf(p.bio) }
    var location by rememberSaveable { mutableStateOf(p.location) }
    var website by rememberSaveable { mutableStateOf(p.website) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<UiError?>(null) }
    AlertDialog(
        onDismissRequest = { if (!busy) onDismiss() },
        title = { Text(stringResource(Res.string.profile_edit)) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Field(name, { name = it.take(50) }, stringResource(Res.string.field_name), 50)
                Field(bio, { bio = it.take(160) }, stringResource(Res.string.field_bio), 160, singleLine = false)
                Field(location, { location = it.take(30) }, stringResource(Res.string.field_location), 30)
                Field(website, { website = it.take(100) }, stringResource(Res.string.field_website), 100)
                ErrorText(error)
            }
        },
        confirmButton = {
            TextButton(enabled = !busy, onClick = {
                busy = true
                scope.launch {
                    error = onSave(ProfilePatch(name = name.trim(), bio = bio.trim(), location = location.trim(), website = website.trim()))
                    busy = false
                }
            }) { Text(stringResource(Res.string.action_save)) }
        },
        dismissButton = { TextButton(onClick = onDismiss, enabled = !busy) { Text(stringResource(Res.string.action_cancel)) } },
    )
}

@Composable
private fun Field(value: String, onChange: (String) -> Unit, label: String, max: Int, singleLine: Boolean = true) {
    OutlinedTextField(
        value, onChange, label = { Text(label) }, singleLine = singleLine, minLines = if (singleLine) 1 else 3,
        supportingText = { Text("${value.length} / $max") },
        modifier = Modifier.fillMaxWidth(),
    )
}

// ---- followers / following ----

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FollowsScreen(vm: FollowsViewModel, username: String, startWithFollowers: Boolean) {
    val profile by vm.profile.collectAsStateWithLifecycle()
    var tab by rememberTab(initial = if (startWithFollowers) 0 else 1)
    Scaffold(
        topBar = {
            Column {
                TopAppBar(
                    expandedHeight = titleBarHeight,
                    title = { ScreenTitle(profile?.displayName() ?: username, Tone.Profile, "@$username") },
                    navigationIcon = { BackButton() },
                )
                SocialTabs(
                    listOf(stringResource(Res.string.follows_tab_followers), stringResource(Res.string.follows_tab_following)), tab,
                ) { tab = it }
            }
        },
        contentWindowInsets = WindowInsets(0),
    ) { padding ->
        val paged = if (tab == 0) vm.followers else vm.following
        val state by paged.state.collectAsStateWithLifecycle()
        val listState = rememberLazyListState()
        LoadMoreEffect(listState, paged::loadMore)
        PullToRefreshBox(state.refreshing, onRefresh = { paged.refresh(pull = true) }, modifier = Modifier.padding(padding).fillMaxSize()) {
            LazyColumn(Modifier.fillMaxSize(), state = listState) {
                items(state.items, key = { it.id }) { UserRow(it, vm::replace) }
                pagedFooter(state, paged::retry) {
                    EmptyState(stringResource(if (tab == 0) Res.string.follows_empty_followers else Res.string.follows_empty_following, "@$username"))
                }
            }
        }
    }
}

/** "⋮" on someone else's profile: report the account. */
@Composable
private fun ProfileMenu(username: String) {
    val container = LocalContainer.current
    val report = rememberReporter()
    val subject = stringResource(Res.string.report_subject_user, username)
    var open by remember { mutableStateOf(false) }
    Box {
        IconButton(onClick = { open = true }) { Icon(Icons.Filled.MoreVert, stringResource(Res.string.cd_more)) }
        DropdownMenu(open, onDismissRequest = { open = false }) {
            DropdownMenuItem(
                text = { Text(stringResource(Res.string.report_user, username)) },
                onClick = { open = false; report(subject, profileUrl(container, username)) },
            )
        }
    }
}
