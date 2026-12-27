package com.erkek.app.ui.quests

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.windowInsetsBottomHeight
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.IconButton
import com.erkek.app.resources.action_back
import kotlin.math.roundToInt
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.erkek.app.data.AppContainer
import com.erkek.app.data.CurrentQuest
import com.erkek.app.data.QuestPath
import com.erkek.app.resources.Res
import com.erkek.app.resources.action_retry
import com.erkek.app.resources.community_open
import com.erkek.app.resources.community_opened
import com.erkek.app.resources.quest_complete
import com.erkek.app.resources.quest_complete_next
import com.erkek.app.resources.quest_kicker
import com.erkek.app.resources.quest_measure
import com.erkek.app.resources.quest_section
import com.erkek.app.resources.quest_step
import com.erkek.app.resources.quest_train
import androidx.lifecycle.compose.LifecycleStartEffect
import com.erkek.app.resources.quests_done_text
import com.erkek.app.resources.quests_done_title
import com.erkek.app.resources.quests_subtitle
import com.erkek.app.resources.quests_title
import com.erkek.app.ui.CenteredMessage
import com.erkek.app.ui.UiError
import com.erkek.app.ui.resolve
import com.erkek.app.ui.text
import com.erkek.app.ui.toUiError
import com.erkek.app.ui.social.LocalNavigator
import com.erkek.app.ui.social.LocalSnackbar
import kotlinx.coroutines.launch
import org.jetbrains.compose.resources.getString
import org.jetbrains.compose.resources.stringResource

class QuestsViewModel(private val container: AppContainer) : ViewModel() {
    var path by mutableStateOf<QuestPath?>(null)
        private set
    var error by mutableStateOf<UiError?>(null)
        private set
    var busy by mutableStateOf(false)
        private set

    fun load() {
        error = null
        viewModelScope.launch {
            runCatching { container.api.quests() }
                .onSuccess { path = it }
                .onFailure { error = it.toUiError() }
        }
    }

    /** Counts one action; [onCompleted] runs when that finished the quest. */
    fun step(onCompleted: (QuestPath) -> Unit, onError: (UiError) -> Unit) {
        if (busy) return
        val before = path?.completed?.size ?: 0
        busy = true
        viewModelScope.launch {
            runCatching { container.api.advanceQuest() }
                .onSuccess {
                    path = it
                    if (it.completed.size > before) onCompleted(it)
                }
                .onFailure { onError(it.toUiError()) }
            busy = false
        }
    }
}

/** Finished quests that open the community; the API decides, this only tells when to say so. */
private const val COMMUNITY_QUESTS = 3

internal val QuestGold = Color(0xFFF5B301)

/** The quest path: the current quest's card on top, the map below with the road ahead in fog. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun QuestsScreen(vm: QuestsViewModel, onBack: () -> Unit, onTrain: () -> Unit) {
    // Also on the way back from the training, which counts towards the quest.
    LifecycleStartEffect(vm) {
        vm.load()
        onStopOrDispose {}
    }
    val snackbar = LocalSnackbar.current
    val scope = rememberCoroutineScope()
    Scaffold(
        topBar = {
            TopAppBar(
                navigationIcon = {
                    IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, stringResource(Res.string.action_back)) }
                },
                title = {
                    Column {
                        Text(stringResource(Res.string.quests_title), fontWeight = FontWeight.Bold)
                        Text(
                            stringResource(Res.string.quests_subtitle),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                },
            )
        },
        contentWindowInsets = WindowInsets(0),
    ) { padding ->
        val path = vm.path
        val error = vm.error
        when {
            path != null -> QuestsContent(
                path,
                busy = vm.busy,
                modifier = Modifier.padding(padding),
                onTrain = onTrain,
                onStep = {
                    vm.step(
                        onCompleted = { p ->
                            scope.launch {
                                val text = when {
                                    p.completed.size == COMMUNITY_QUESTS -> Res.string.community_opened
                                    p.current != null -> Res.string.quest_complete_next
                                    else -> Res.string.quest_complete
                                }
                                snackbar.showSnackbar(getString(text))
                            }
                        },
                        onError = { e -> scope.launch { snackbar.showSnackbar(e.resolve()) } },
                    )
                },
            )
            error != null -> Box(Modifier.padding(padding)) {
                CenteredMessage(error.text()) { TextButton(onClick = vm::load) { Text(stringResource(Res.string.action_retry)) } }
            }
            else -> Box(Modifier.fillMaxSize().padding(padding), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
        }
    }
}

@Composable
private fun QuestsContent(path: QuestPath, busy: Boolean, modifier: Modifier, onTrain: () -> Unit, onStep: () -> Unit) {
    val scroll = rememberScrollState()
    val scope = rememberCoroutineScope()
    var viewport by remember { mutableIntStateOf(0) }
    var firstAnchor by remember { mutableStateOf(true) }
    val density = LocalDensity.current

    BoxWithConstraints(modifier.fillMaxSize().onSizeChanged { viewport = it.height }) {
        val minHeight = maxHeight
        Column(Modifier.fillMaxSize().verticalScroll(scroll)) {
            QuestMap(
                path,
                minHeight = minHeight,
                // Keep the current stop in the middle of the screen: at once on open, smoothly after a step.
                onAnchor = { y ->
                    val target = (y - viewport / 2f).roundToInt().coerceAtLeast(0)
                    scope.launch {
                        if (firstAnchor) {
                            firstAnchor = false
                            scroll.scrollTo(target)
                        } else {
                            scroll.animateScrollTo(target)
                        }
                    }
                },
            ) {
                val current = path.current
                val community = path.completed.size >= COMMUNITY_QUESTS
                if (current != null) QuestCard(current, busy, community, onTrain, onStep) else DoneCard(community)
            }
            Spacer(Modifier.windowInsetsBottomHeight(WindowInsets.navigationBars))
        }
    }
}

@Composable
internal fun CardFrame(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    val shape = RoundedCornerShape(16.dp)
    Column(
        modifier
            .fillMaxWidth()
            .background(MaterialTheme.colorScheme.surfaceContainerLow, shape)
            .border(1.dp, MaterialTheme.colorScheme.outline, shape)
            .padding(16.dp),
    ) { content() }
}

@Composable
private fun QuestCard(quest: CurrentQuest, busy: Boolean, community: Boolean, onTrain: () -> Unit, onStep: () -> Unit) = CardFrame {
    Text(
        stringResource(Res.string.quest_kicker, quest.position).uppercase(),
        color = MaterialTheme.colorScheme.primary,
        fontSize = 12.sp,
        fontWeight = FontWeight.Bold,
        letterSpacing = 0.5.sp,
    )
    Text(quest.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold, modifier = Modifier.padding(top = 4.dp))
    if (quest.description.isNotBlank()) {
        Text(
            quest.description,
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.padding(top = 8.dp),
        )
    }
    if (quest.card == "bmi") BmiCard(Modifier.padding(top = 12.dp))
    QuestProgress(quest, Modifier.padding(top = 14.dp))
    val nav = LocalNavigator.current
    val guide = Guide.of(quest.section)
    val measured = quest.bmiAbove != null
    // The section to open for the quest, unless this version does not know it.
    val open: (() -> Unit)? = if (quest.section == "business") nav::business else guide?.let { { nav.guide(it) } }
    if (open != null && !measured) {
        TextButton(onClick = open, modifier = Modifier.padding(top = 8.dp)) {
            Text(stringResource(Res.string.quest_section), fontWeight = FontWeight.Bold)
        }
    }
    val byHand = !quest.training && !measured
    Button(
        onClick = when {
            measured -> ({ nav.guide(guide ?: Guide.Nutrition) })
            quest.training -> onTrain
            else -> onStep
        },
        enabled = !busy,
        modifier = Modifier.padding(top = if (open == null || measured) 14.dp else 0.dp),
        colors = ButtonDefaults.buttonColors(
            containerColor = MaterialTheme.colorScheme.onSurface,
            contentColor = MaterialTheme.colorScheme.surface,
        ),
    ) {
        if (byHand) {
            Icon(Icons.Filled.Add, null, Modifier.size(18.dp))
            Spacer(Modifier.width(8.dp))
        }
        val text = when {
            measured -> Res.string.quest_measure
            quest.training -> Res.string.quest_train
            else -> Res.string.quest_step
        }
        Text(stringResource(text), fontWeight = FontWeight.Bold)
    }
    if (community) CommunityLink()
}

/** The bar with "2 / 5" of a quest. */
@Composable
internal fun QuestProgress(quest: CurrentQuest, modifier: Modifier = Modifier) = GoldProgress(quest.progress, quest.target, modifier)

@Composable
internal fun GoldProgress(value: Int, target: Int, modifier: Modifier = Modifier, show: (Int) -> String = Int::toString) {
    Row(modifier, verticalAlignment = Alignment.CenterVertically) {
        LinearProgressIndicator(
            progress = { (value.toFloat() / target).coerceIn(0f, 1f) },
            modifier = Modifier.weight(1f).height(10.dp),
            color = QuestGold,
            trackColor = MaterialTheme.colorScheme.outline,
            strokeCap = StrokeCap.Round,
            gapSize = 0.dp,
            drawStopIndicator = {},
        )
        Spacer(Modifier.width(12.dp))
        Text("${show(value)} / ${show(target)}", fontWeight = FontWeight.Bold)
    }
}

@Composable
private fun DoneCard(community: Boolean) = CardFrame {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(stringResource(Res.string.quests_done_title), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold)
        Text(
            stringResource(Res.string.quests_done_text),
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (community) CommunityLink()
    }
}

@Composable
private fun CommunityLink() {
    val nav = LocalNavigator.current
    TextButton(onClick = nav::community) { Text(stringResource(Res.string.community_open), fontWeight = FontWeight.Bold) }
}
