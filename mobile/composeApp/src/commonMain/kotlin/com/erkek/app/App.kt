package com.erkek.app

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavDestination
import androidx.navigation.NavDestination.Companion.hasRoute
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavHostController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.toRoute
import com.erkek.app.data.AppContainer
import com.erkek.app.data.Post
import com.erkek.app.resources.Res
import com.erkek.app.resources.notifications_unread
import com.erkek.app.resources.tab_explore
import com.erkek.app.resources.tab_home
import com.erkek.app.resources.tab_notifications
import com.erkek.app.resources.tab_profile
import com.erkek.app.resources.tab_quests
import com.erkek.app.ui.ErkekTheme
import com.erkek.app.ui.LocalLanguage
import com.erkek.app.ui.SystemAppearance
import com.erkek.app.ui.auth.AuthViewModel
import com.erkek.app.ui.auth.ForgotPasswordScreen
import com.erkek.app.ui.auth.LoginScreen
import com.erkek.app.ui.auth.RegisterScreen
import com.erkek.app.ui.isDark
import com.erkek.app.ui.training.BodyTrainingScreen
import com.erkek.app.ui.training.BodyTrainingViewModel
import com.erkek.app.ui.training.Training
import com.erkek.app.ui.business.BusinessScreen
import com.erkek.app.ui.business.BusinessViewModel
import com.erkek.app.ui.quests.Guide
import com.erkek.app.ui.quests.GuideScreen
import com.erkek.app.ui.quests.GuideViewModel
import com.erkek.app.ui.quests.LevelScreen
import com.erkek.app.ui.quests.LevelViewModel
import com.erkek.app.ui.quests.QuestsScreen
import com.erkek.app.ui.quests.QuestsViewModel
import com.erkek.app.ui.settings.SettingsScreen
import com.erkek.app.ui.settings.SettingsViewModel
import com.erkek.app.ui.social.ChatScreen
import com.erkek.app.ui.social.ChatViewModel
import com.erkek.app.ui.social.CommunityScreen
import com.erkek.app.ui.social.CommunityViewModel
import com.erkek.app.ui.social.ComposeScreen
import com.erkek.app.ui.social.ComposeViewModel
import com.erkek.app.ui.story.WriteScreen
import com.erkek.app.ui.story.WriteViewModel
import com.erkek.app.ui.social.ExploreScreen
import com.erkek.app.ui.social.ExploreViewModel
import com.erkek.app.ui.social.FollowsScreen
import com.erkek.app.ui.social.FollowsViewModel
import com.erkek.app.ui.social.HomeScreen
import com.erkek.app.ui.social.HomeViewModel
import com.erkek.app.ui.social.LocalContainer
import com.erkek.app.ui.social.LocalNavigator
import com.erkek.app.ui.social.LocalSnackbar
import com.erkek.app.ui.social.Navigator
import com.erkek.app.ui.social.NotificationsScreen
import com.erkek.app.ui.social.NotificationsViewModel
import com.erkek.app.ui.social.PostDetailScreen
import com.erkek.app.ui.social.PostDetailViewModel
import com.erkek.app.ui.social.ProfileScreen
import com.erkek.app.ui.social.ProfileViewModel
import com.erkek.app.ui.social.SocialIcons
import kotlinx.coroutines.delay
import kotlinx.serialization.Serializable
import org.jetbrains.compose.resources.stringResource

@Serializable private data object LoginRoute
@Serializable private data object RegisterRoute
@Serializable private data class ForgotPasswordRoute(val email: String = "")
@Serializable private data object HomeRoute
@Serializable private data class ExploreRoute(val q: String = "")
@Serializable private data object NotificationsRoute
@Serializable private data object QuestsRoute
@Serializable private data object LevelRoute
@Serializable private data object BusinessRoute
@Serializable private data class GuideRoute(val guide: String)
@Serializable private data class BodyTrainingRoute(val training: String)
@Serializable private data object MyProfileRoute
@Serializable private data class ProfileRoute(val username: String)
@Serializable private data class PostRoute(val id: String)
@Serializable private data class ComposeRoute(val replyToId: String? = null)
@Serializable private data class WriteRoute(val id: String? = null)
@Serializable private data class FollowsRoute(val username: String, val followers: Boolean)
@Serializable private data object SettingsRoute
@Serializable private data object CommunityRoute
@Serializable private data class ChatRoute(val username: String)

/**
 * Root composable. Signed-out and signed-in users get separate navigation graphs, so signing out
 * (or the server revoking the session) drops the whole signed-in back stack.
 */
@Composable
fun App(container: AppContainer, appVersion: String = "") {
    val language by container.preferences.language.collectAsStateWithLifecycle()
    val chosenTheme by container.preferences.darkTheme.collectAsStateWithLifecycle()
    val dark = container.preferences.isDark()
    SystemAppearance(chosenTheme, dark)
    CompositionLocalProvider(LocalLanguage provides language, LocalContainer provides container) {
        ErkekTheme(dark) {
            Surface(Modifier.fillMaxSize()) {
                val signedIn by container.api.signedIn.collectAsStateWithLifecycle()
                LaunchedEffect(signedIn) { if (!signedIn) container.clearUserData() }
                if (signedIn) MainGraph(container, appVersion) else AuthGraph(container)
            }
        }
    }
}

@Composable
private fun AuthGraph(container: AppContainer) {
    val nav = rememberNavController()
    NavHost(nav, startDestination = LoginRoute) {
        composable<LoginRoute> {
            LoginScreen(
                viewModel { AuthViewModel(container.api) },
                onRegister = { nav.navigate(RegisterRoute) { launchSingleTop = true } },
                onForgotPassword = { nav.navigate(ForgotPasswordRoute(it)) },
            )
        }
        composable<RegisterRoute> {
            RegisterScreen(viewModel { AuthViewModel(container.api) }, onLogin = { nav.popBackStack() })
        }
        composable<ForgotPasswordRoute> { entry ->
            ForgotPasswordScreen(
                viewModel { AuthViewModel(container.api) },
                initialEmail = entry.toRoute<ForgotPasswordRoute>().email,
                onBack = { nav.popBackStack() },
            )
        }
    }
}

@Composable
private fun MainGraph(container: AppContainer, appVersion: String) {
    val nav = rememberNavController()
    val snackbar = remember { SnackbarHostState() }
    val me by container.account.user.collectAsStateWithLifecycle()

    // The account is needed everywhere (own posts, own profile).
    LaunchedEffect(Unit) { runCatching { container.account.refresh() } }
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    // Connected while the app is on screen; signing out leaves this graph and so disconnects.
    LaunchedEffect(lifecycle) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) { container.notifications.stayLive() }
    }
    LaunchedEffect(lifecycle) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (true) {
                runCatching { container.community.refresh() }
                delay(30_000)
            }
        }
    }

    val navigator = remember(nav) {
        object : Navigator {
            override fun post(post: Post) {
                container.posts.remember(listOf(post))
                nav.navigate(PostRoute(post.id))
            }
            override fun profile(username: String) {
                if (username.equals(container.account.user.value?.username, ignoreCase = true)) switchTab(nav, MyProfileRoute)
                else nav.navigate(ProfileRoute(username))
            }
            override fun explore(query: String) = nav.navigate(ExploreRoute(query))
            override fun compose(replyTo: Post?) {
                replyTo?.let { container.posts.remember(listOf(it)) }
                nav.navigate(ComposeRoute(replyTo?.id))
            }
            override fun write(story: Post?) = nav.navigate(WriteRoute(story?.id))
            override fun follows(username: String, followers: Boolean) = nav.navigate(FollowsRoute(username, followers))
            override fun settings() = nav.navigate(SettingsRoute) { launchSingleTop = true }
            override fun level() = nav.navigate(LevelRoute) { launchSingleTop = true }
            override fun bodyTraining(training: Training) = nav.navigate(BodyTrainingRoute(training.name)) { launchSingleTop = true }
            override fun quests() = nav.navigate(QuestsRoute) { launchSingleTop = true }
            override fun guide(guide: Guide) = nav.navigate(GuideRoute(guide.name)) { launchSingleTop = true }
            override fun business() = nav.navigate(BusinessRoute) { launchSingleTop = true }
            override fun community() = nav.navigate(CommunityRoute) { launchSingleTop = true }
            override fun chat(username: String) = nav.navigate(ChatRoute(username)) { launchSingleTop = true }
            override fun back() {
                nav.popBackStack()
            }
        }
    }

    CompositionLocalProvider(LocalNavigator provides navigator, LocalSnackbar provides snackbar) {
        Scaffold(
            bottomBar = { BottomBar(nav, container) },
            snackbarHost = {
                // Without the bottom bar, keep snackbars above the system navigation bar.
                val entry by nav.currentBackStackEntryAsState()
                SnackbarHost(snackbar, if (entry?.destination.isFullScreen()) Modifier.navigationBarsPadding() else Modifier)
            },
            // Each screen's top bar handles the status bar itself.
            contentWindowInsets = WindowInsets(0),
        ) { padding ->
            NavHost(nav, startDestination = HomeRoute, modifier = Modifier.padding(padding).consumeWindowInsets(padding)) {
                composable<HomeRoute> { HomeScreen(viewModel { HomeViewModel(container) }) }
                composable<ExploreRoute> { entry ->
                    val q = entry.toRoute<ExploreRoute>().q
                    ExploreScreen(viewModel { ExploreViewModel(container, q) })
                }
                composable<NotificationsRoute> { NotificationsScreen(viewModel { NotificationsViewModel(container) }) }
                composable<QuestsRoute> { 
                    QuestsScreen(
                        viewModel { QuestsViewModel(container) },
                        onBack = { nav.popBackStack() },
                        // Back to the level page if the quest was opened from there.
                        onTrain = { if (!nav.popBackStack<LevelRoute>(inclusive = false)) nav.navigate(LevelRoute) },
                    )
                }
                composable<LevelRoute> { LevelScreen(viewModel { LevelViewModel(container) }) }
                composable<BusinessRoute> { BusinessScreen(viewModel { BusinessViewModel(container) }) }
                composable<GuideRoute> { entry ->
                    val guide = Guide.valueOf(entry.toRoute<GuideRoute>().guide)
                    GuideScreen(guide, viewModel { GuideViewModel(container, guide) })
                }
                composable<BodyTrainingRoute> { entry ->
                    val training = Training.valueOf(entry.toRoute<BodyTrainingRoute>().training)
                    BodyTrainingScreen(viewModel { BodyTrainingViewModel(container, training) })
                }
                composable<MyProfileRoute> {
                    val username = me?.username
                    if (username == null) {
                        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                    } else {
                        ProfileScreen(viewModel(key = "me") { ProfileViewModel(container, username) }, isTab = true)
                    }
                }
                composable<ProfileRoute> { entry ->
                    val username = entry.toRoute<ProfileRoute>().username
                    ProfileScreen(viewModel { ProfileViewModel(container, username) }, isTab = false)
                }
                composable<PostRoute> { entry ->
                    val id = entry.toRoute<PostRoute>().id
                    PostDetailScreen(viewModel { PostDetailViewModel(container, id) })
                }
                composable<ComposeRoute> { entry ->
                    val replyToId = entry.toRoute<ComposeRoute>().replyToId
                    ComposeScreen(viewModel { ComposeViewModel(container, replyToId) })
                }
                composable<WriteRoute> { entry ->
                    val id = entry.toRoute<WriteRoute>().id
                    WriteScreen(viewModel { WriteViewModel(container, id) })
                }
                composable<FollowsRoute> { entry ->
                    val route = entry.toRoute<FollowsRoute>()
                    FollowsScreen(viewModel { FollowsViewModel(container, route.username) }, route.username, route.followers)
                }
                composable<CommunityRoute> { CommunityScreen(viewModel { CommunityViewModel(container) }) }
                composable<ChatRoute> { entry ->
                    val username = entry.toRoute<ChatRoute>().username
                    ChatScreen(viewModel { ChatViewModel(container, username) })
                }
                composable<SettingsRoute> { SettingsScreen(viewModel { SettingsViewModel(container) }, appVersion) }
            }
        }
    }
}

/** Writing a post or story, a chat, the quest path and the body training take the whole screen, without the bottom bar. */
private fun NavDestination?.isFullScreen(): Boolean =
    this?.hasRoute(ComposeRoute::class) == true || this?.hasRoute(WriteRoute::class) == true ||
        this?.hasRoute(ChatRoute::class) == true ||
        this?.hasRoute(QuestsRoute::class) == true || this?.hasRoute(BodyTrainingRoute::class) == true

private fun switchTab(nav: NavHostController, route: Any) {
    nav.navigate(route) {
        popUpTo(nav.graph.findStartDestination().id) { saveState = true }
        launchSingleTop = true
        restoreState = true
    }
}

@Composable
private fun BottomBar(nav: NavHostController, container: AppContainer) {
    val entry by nav.currentBackStackEntryAsState()
    val destination = entry?.destination
    if (destination.isFullScreen()) return
    val unread by container.notifications.unread.collectAsStateWithLifecycle()
    // The community is in the menu of your profile.
    val community by container.community.state.collectAsStateWithLifecycle()
    NavigationBar {
        listOf(
            Triple(HomeRoute, Icons.Filled.Home, Res.string.tab_home),
            Triple(ExploreRoute(), Icons.Filled.Search, Res.string.tab_explore),
            Triple(NotificationsRoute, Icons.Filled.Notifications, Res.string.tab_notifications),
            Triple(QuestsRoute, SocialIcons.Map, Res.string.tab_quests),
            Triple(MyProfileRoute, Icons.Filled.Person, Res.string.tab_profile),
        ).forEach { (route, icon, label) ->
            NavigationBarItem(
                selected = destination?.hasRoute(route::class) == true,
                onClick = { switchTab(nav, route) },
                icon = {
                    val waiting = if (route == MyProfileRoute) community?.waiting ?: 0 else 0
                    if (route == NotificationsRoute && unread > 0) {
                        val description = stringResource(Res.string.notifications_unread)
                        BadgedBox(badge = { Badge(Modifier.size(9.dp).semantics { contentDescription = description }) }) { Icon(icon, null) }
                    } else if (waiting > 0) {
                        BadgedBox(badge = { Badge { Text(if (waiting > 99) "99+" else waiting.toString()) } }) { Icon(icon, null) }
                    } else {
                        Icon(icon, null)
                    }
                },
                label = { Text(stringResource(label), maxLines = 1) },
                alwaysShowLabel = false,
            )
        }
    }
}
