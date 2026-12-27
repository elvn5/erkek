package com.erkek.app.ui.social

import com.erkek.app.ui.ScreenTitle
import com.erkek.app.ui.Tone
import com.erkek.app.ui.titleBarHeight
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Badge
import androidx.compose.material3.Button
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
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import com.erkek.app.data.Community
import com.erkek.app.data.Friend
import com.erkek.app.data.Friends
import com.erkek.app.data.Message
import com.erkek.app.data.Named
import com.erkek.app.data.Person
import com.erkek.app.resources.Res
import com.erkek.app.resources.action_cancel
import com.erkek.app.resources.cd_more
import com.erkek.app.resources.chat_block
import com.erkek.app.resources.chat_block_confirm
import com.erkek.app.resources.chat_closed
import com.erkek.app.resources.chat_empty
import com.erkek.app.resources.chat_open_profile
import com.erkek.app.resources.chat_placeholder
import com.erkek.app.resources.chat_read
import com.erkek.app.resources.chat_send
import com.erkek.app.resources.chat_unfriend
import com.erkek.app.resources.chat_unfriend_confirm
import com.erkek.app.resources.community_accept
import com.erkek.app.resources.community_add
import com.erkek.app.resources.community_blocked
import com.erkek.app.resources.community_chats
import com.erkek.app.resources.community_decline
import com.erkek.app.resources.community_empty_people
import com.erkek.app.resources.community_empty_people_text
import com.erkek.app.resources.community_friends
import com.erkek.app.resources.community_go_to_quests
import com.erkek.app.resources.community_incoming
import com.erkek.app.resources.community_locked
import com.erkek.app.resources.community_locked_text
import com.erkek.app.resources.community_message
import com.erkek.app.resources.community_no_friends
import com.erkek.app.resources.community_no_friends_text
import com.erkek.app.resources.community_not_found
import com.erkek.app.resources.community_outgoing
import com.erkek.app.resources.community_people
import com.erkek.app.resources.community_say_hello
import com.erkek.app.resources.community_search
import com.erkek.app.resources.community_take_back
import com.erkek.app.resources.community_title
import com.erkek.app.resources.community_unblock
import com.erkek.app.resources.community_you
import com.erkek.app.resources.report_subject_user
import com.erkek.app.resources.report_user
import com.erkek.app.ui.UiError
import com.erkek.app.ui.quests.GoldProgress
import com.erkek.app.ui.resolve
import com.erkek.app.ui.text
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.jetbrains.compose.resources.StringResource
import org.jetbrains.compose.resources.stringResource

/** Shows an error in the snackbar. */
@Composable
private fun rememberOnError(): (UiError) -> Unit {
    val snackbar = LocalSnackbar.current
    val scope = rememberCoroutineScope()
    return remember(snackbar, scope) { { e -> scope.launch { snackbar.showSnackbar(e.resolve()) } } }
}

/** Chats with friends and the people to befriend. Closed until three quests are finished. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CommunityScreen(vm: CommunityViewModel) {
    val container = LocalContainer.current
    val state by container.community.state.collectAsStateWithLifecycle()
    var tab by rememberTab()
    // Also on the way back from a chat or a quest.
    LifecycleStartEffect(vm) {
        vm.load()
        onStopOrDispose {}
    }
    // A new message or request, seen by the poll of the whole app.
    LaunchedEffect(state) { if (state?.unlocked == true) vm.loadFriends() }
    Scaffold(
        topBar = {
            Column {
                TopAppBar(
                    expandedHeight = titleBarHeight,
                    title = { ScreenTitle(stringResource(Res.string.community_title), Tone.Community) },
                    navigationIcon = { BackButton() },
                )
                if (state?.unlocked == true) {
                    SocialTabs(listOf(stringResource(Res.string.community_chats), stringResource(Res.string.community_people)), tab) { tab = it }
                }
            }
        },
        contentWindowInsets = WindowInsets(0),
    ) { padding ->
        val modifier = Modifier.padding(padding).fillMaxSize()
        val c = state
        val friends = vm.friends
        val error = vm.error
        when {
            c != null && !c.unlocked -> Locked(stringResource(Res.string.community_locked), stringResource(Res.string.community_locked_text), modifier) {
                GoldProgress(c.questsCompleted, c.questsRequired, Modifier.widthIn(max = 320.dp).padding(vertical = 8.dp))
            }
            c != null && tab == 1 -> PeopleTab(vm, modifier)
            c != null && friends != null -> ChatsTab(vm, friends, modifier) { tab = 1 }
            else -> Box(modifier, contentAlignment = Alignment.Center) {
                if (error != null) ErrorWithRetry(error, vm::load) else CircularProgressIndicator()
            }
        }
    }
}

/** What stands in place of a section that a quest has yet to open, with [progress] towards it. */
@Composable
internal fun Locked(title: String, text: String, modifier: Modifier, progress: @Composable () -> Unit = {}) {
    val nav = LocalNavigator.current
    Column(
        modifier.verticalScroll(rememberScrollState()).padding(32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterVertically),
    ) {
        Icon(Icons.Filled.Lock, null, Modifier.size(40.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(
            title,
            style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.ExtraBold, textAlign = TextAlign.Center,
        )
        Text(text, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center)
        progress()
        Button(onClick = nav::quests) { Text(stringResource(Res.string.community_go_to_quests)) }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ChatsTab(vm: CommunityViewModel, friends: Friends, modifier: Modifier, onFindPeople: () -> Unit) {
    val onError = rememberOnError()
    PullToRefreshBox(isRefreshing = false, onRefresh = vm::load, modifier = modifier) {
        LazyColumn(Modifier.fillMaxSize()) {
            section(Res.string.community_incoming, friends.incoming) { u ->
                PersonRow(u) {
                    TextButton(onClick = { vm.unfriend(u, onError) }, enabled = !vm.busy) { Text(stringResource(Res.string.community_decline)) }
                    Button(onClick = { vm.befriend(u, onError) }, enabled = !vm.busy) { Text(stringResource(Res.string.community_accept)) }
                }
            }
            if (friends.friends.isEmpty()) {
                item {
                    EmptyState(stringResource(Res.string.community_no_friends), stringResource(Res.string.community_no_friends_text))
                    Button(onClick = onFindPeople, modifier = Modifier.padding(horizontal = 32.dp)) { Text(stringResource(Res.string.community_people)) }
                }
            }
            // Under a heading only when the requests above have one.
            if (friends.incoming.isEmpty()) items(friends.friends, key = { it.id }) { ChatRow(it) }
            else section(Res.string.community_friends, friends.friends) { ChatRow(it) }
            section(Res.string.community_outgoing, friends.outgoing) { u ->
                PersonRow(u) {
                    OutlinedButton(onClick = { vm.unfriend(u, onError) }, enabled = !vm.busy) { Text(stringResource(Res.string.community_take_back)) }
                }
            }
        }
    }
}

private fun <T : Named> LazyListScope.section(
    title: StringResource,
    people: List<T>,
    row: @Composable (T) -> Unit,
) {
    if (people.isEmpty()) return
    item(key = title.key) {
        Text(
            stringResource(title), fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.labelLarge, modifier = Modifier.padding(start = 16.dp, top = 16.dp, bottom = 4.dp),
        )
    }
    items(people, key = { title.key + it.username }) { row(it) }
}

@Composable
private fun PersonRow(user: Named, bio: String = "", actions: @Composable RowScope.() -> Unit) {
    val nav = LocalNavigator.current
    Row(
        Modifier.fillMaxWidth().clickable { nav.profile(user.username) }.padding(horizontal = 16.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Avatar(user)
        Column(Modifier.weight(1f)) {
            Text(user.displayName(), fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text("@${user.username}", color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (bio.isNotBlank()) Text(bio, style = MaterialTheme.typography.bodyMedium, maxLines = 3, overflow = TextOverflow.Ellipsis)
        }
        actions()
    }
}

@Composable
private fun ChatRow(friend: Friend) {
    val nav = LocalNavigator.current
    val last = friend.lastMessage
    val unread = friend.unread > 0
    Row(
        Modifier.fillMaxWidth().clickable { nav.chat(friend.username) }.padding(horizontal = 16.dp, vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Avatar(friend)
        Column(Modifier.weight(1f)) {
            Text(friend.displayName(), fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(
                when {
                    last == null -> stringResource(Res.string.community_say_hello)
                    last.mine -> stringResource(Res.string.community_you, last.body)
                    else -> last.body
                },
                color = if (unread) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
                fontWeight = if (unread) FontWeight.Bold else FontWeight.Normal,
                maxLines = 1, overflow = TextOverflow.Ellipsis,
            )
        }
        Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(4.dp)) {
            if (last != null) {
                Text(relativeTime(last.createdAt), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            if (unread) Badge { Text(if (friend.unread > 99) "99+" else friend.unread.toString()) }
        }
    }
}

@Composable
private fun PeopleTab(vm: CommunityViewModel, modifier: Modifier) {
    val nav = LocalNavigator.current
    val onError = rememberOnError()
    val people by vm.people.state.collectAsStateWithLifecycle()
    val listState = rememberLazyListState()
    LoadMoreEffect(listState, vm.people::loadMore)
    LazyColumn(modifier.imePadding(), state = listState) {
        item(key = "search") {
            OutlinedTextField(
                value = vm.query,
                onValueChange = vm::search,
                placeholder = { Text(stringResource(Res.string.community_search)) },
                leadingIcon = { Icon(Icons.Filled.Search, null) },
                singleLine = true,
                shape = RoundedCornerShape(50),
                modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp),
            )
        }
        items(people.items, key = { it.id }) { p -> PersonRow(p, p.bio) { FriendshipButton(p, vm, onError) { nav.chat(p.username) } } }
        pagedFooter(people, vm.people::retry) {
            if (vm.query.isBlank()) EmptyState(stringResource(Res.string.community_empty_people), stringResource(Res.string.community_empty_people_text))
            else EmptyState(stringResource(Res.string.community_not_found))
        }
        section(Res.string.community_blocked, vm.blocked) { u ->
            PersonRow(u) {
                OutlinedButton(onClick = { vm.unblock(u, onError) }, enabled = !vm.busy) { Text(stringResource(Res.string.community_unblock)) }
            }
        }
    }
}

@Composable
private fun FriendshipButton(person: Person, vm: CommunityViewModel, onError: (UiError) -> Unit, onMessage: () -> Unit) {
    when (person.friendship) {
        "friends" -> OutlinedButton(onClick = onMessage) { Text(stringResource(Res.string.community_message)) }
        "outgoing" -> OutlinedButton(onClick = { vm.unfriend(person, onError) }, enabled = !vm.busy) { Text(stringResource(Res.string.community_take_back)) }
        else -> Button(onClick = { vm.befriend(person, onError) }, enabled = !vm.busy) {
            Text(stringResource(if (person.friendship == "incoming") Res.string.community_accept else Res.string.community_add))
        }
    }
}

// ---- a chat ----

private const val POLL_MS = 3_000L

/** A chat with a friend. New messages are fetched every few seconds while the screen is visible. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ChatScreen(vm: ChatViewModel) {
    val onError = rememberOnError()
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    LaunchedEffect(vm, lifecycle) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (!vm.closed) {
                vm.poll()
                delay(POLL_MS)
            }
        }
    }
    Scaffold(
        topBar = {
            TopAppBar(
                expandedHeight = titleBarHeight,
                title = { ScreenTitle("@${vm.username}", Tone.Community) },
                navigationIcon = { BackButton() },
                actions = { if (!vm.closed) ChatMenu(vm, onError) },
            )
        },
        contentWindowInsets = WindowInsets(0),
    ) { padding ->
        if (vm.closed) {
            Box(Modifier.padding(padding)) { EmptyState(stringResource(Res.string.chat_closed)) }
            return@Scaffold
        }
        Column(Modifier.padding(padding).consumeWindowInsets(padding).navigationBarsPadding().imePadding().fillMaxSize()) {
            Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                val chat = vm.chat
                val error = vm.error
                when {
                    chat != null -> Messages(chat, vm::loadEarlier)
                    error != null -> Text(error.text(), color = MaterialTheme.colorScheme.onSurfaceVariant)
                    else -> CircularProgressIndicator()
                }
            }
            Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp), verticalAlignment = Alignment.Bottom) {
                OutlinedTextField(
                    value = vm.draft,
                    onValueChange = { vm.draft = it },
                    placeholder = { Text(stringResource(Res.string.chat_placeholder)) },
                    maxLines = 5,
                    shape = RoundedCornerShape(24.dp),
                    modifier = Modifier.weight(1f),
                )
                IconButton(onClick = { vm.send(onError) }, enabled = vm.canSend, modifier = Modifier.padding(start = 4.dp, bottom = 4.dp)) {
                    Icon(
                        Icons.AutoMirrored.Filled.Send, stringResource(Res.string.chat_send),
                        tint = if (vm.canSend) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
    }
}

@Composable
private fun Messages(chat: Chat, onEarlier: () -> Unit) {
    if (chat.messages.isEmpty()) {
        Text(stringResource(Res.string.chat_empty), color = MaterialTheme.colorScheme.onSurfaceVariant)
        return
    }
    val listState = rememberLazyListState()
    val newest = chat.messages.first()
    // Follow new messages, but leave whoever reads the earlier ones in peace.
    LaunchedEffect(newest.id) { if (newest.mine || listState.firstVisibleItemIndex <= 1) listState.animateScrollToItem(0) }
    LoadMoreEffect(listState, onEarlier)
    // Only the last message that was read says so.
    val lastRead = chat.messages.firstOrNull { it.mine && it.read }?.id
    LazyColumn(Modifier.fillMaxSize().padding(horizontal = 12.dp), state = listState, reverseLayout = true) {
        items(chat.messages, key = { it.id }) { Bubble(it, it.id == lastRead) }
    }
}

@Composable
private fun Bubble(message: Message, showRead: Boolean) {
    val colors = MaterialTheme.colorScheme
    Column(Modifier.fillMaxWidth().padding(vertical = 4.dp), horizontalAlignment = if (message.mine) Alignment.End else Alignment.Start) {
        Text(
            message.body,
            color = if (message.mine) colors.onPrimary else colors.onSurface,
            modifier = Modifier.widthIn(max = 300.dp)
                .background(if (message.mine) colors.primary else colors.surfaceContainer, RoundedCornerShape(18.dp))
                .padding(horizontal = 14.dp, vertical = 8.dp),
        )
        val time = fullTime(message.createdAt)
        Text(
            if (showRead) "$time · ${stringResource(Res.string.chat_read)}" else time,
            style = MaterialTheme.typography.labelSmall, color = colors.onSurfaceVariant,
            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
        )
    }
}

@Composable
private fun ChatMenu(vm: ChatViewModel, onError: (UiError) -> Unit) {
    val nav = LocalNavigator.current
    val container = LocalContainer.current
    val report = rememberReporter()
    val subject = stringResource(Res.string.report_subject_user, vm.username)
    var open by remember { mutableStateOf(false) }
    var confirm by remember { mutableStateOf<Leave?>(null) }
    Box {
        IconButton(onClick = { open = true }) { Icon(Icons.Filled.MoreVert, stringResource(Res.string.cd_more)) }
        DropdownMenu(open, onDismissRequest = { open = false }) {
            DropdownMenuItem(text = { Text(stringResource(Res.string.chat_open_profile)) }, onClick = { open = false; nav.profile(vm.username) })
            DropdownMenuItem(
                text = { Text(stringResource(Res.string.report_user, vm.username)) },
                onClick = { open = false; report(subject, profileUrl(container, vm.username)) },
            )
            DropdownMenuItem(text = { Text(stringResource(Res.string.chat_unfriend)) }, onClick = { open = false; confirm = Leave.Unfriend })
            DropdownMenuItem(
                text = { Text(stringResource(Res.string.chat_block), color = MaterialTheme.colorScheme.error) },
                onClick = { open = false; confirm = Leave.Block },
            )
        }
    }
    confirm?.let { how ->
        val block = how == Leave.Block
        AlertDialog(
            onDismissRequest = { confirm = null },
            text = { Text(stringResource(if (block) Res.string.chat_block_confirm else Res.string.chat_unfriend_confirm, vm.username)) },
            confirmButton = {
                TextButton(onClick = {
                    confirm = null
                    if (block) vm.block(nav::back, onError) else vm.unfriend(nav::back, onError)
                }) { Text(stringResource(if (block) Res.string.chat_block else Res.string.chat_unfriend), color = MaterialTheme.colorScheme.error) }
            },
            dismissButton = { TextButton(onClick = { confirm = null }) { Text(stringResource(Res.string.action_cancel)) } },
        )
    }
}

private enum class Leave { Unfriend, Block }
