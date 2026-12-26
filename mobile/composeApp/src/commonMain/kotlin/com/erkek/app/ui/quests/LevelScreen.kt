package com.erkek.app.ui.quests

import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.lifecycle.viewModelScope
import com.erkek.app.data.AppContainer
import com.erkek.app.data.CompletedQuest
import com.erkek.app.data.Level
import com.erkek.app.data.QuestPath
import com.erkek.app.resources.Res
import com.erkek.app.resources.action_retry
import com.erkek.app.resources.body_title
import com.erkek.app.resources.level_actions_done
import com.erkek.app.resources.level_completed_quests
import com.erkek.app.resources.level_go_to_quest
import com.erkek.app.resources.level_label
import com.erkek.app.resources.level_none_completed
import com.erkek.app.resources.level_quests_completed
import com.erkek.app.resources.level_subtitle
import com.erkek.app.resources.level_title
import com.erkek.app.resources.level_until
import com.erkek.app.resources.quests_done_text
import com.erkek.app.resources.quests_done_title
import com.erkek.app.ui.CenteredMessage
import com.erkek.app.ui.UiError
import com.erkek.app.ui.social.BackButton
import com.erkek.app.ui.social.LocalNavigator
import com.erkek.app.ui.social.SocialIcons
import com.erkek.app.ui.social.dayHeading
import com.erkek.app.ui.text
import com.erkek.app.ui.toUiError
import com.erkek.app.ui.training.Training
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import org.jetbrains.compose.resources.stringResource

class LevelViewModel(private val container: AppContainer) : ViewModel() {
    data class Data(val path: QuestPath, val level: Level)

    var data by mutableStateOf<Data?>(null)
        private set
    var error by mutableStateOf<UiError?>(null)
        private set

    fun load() {
        error = null
        viewModelScope.launch {
            runCatching {
                coroutineScope {
                    val level = async { container.api.level() }
                    Data(container.api.quests(), level.await())
                }
            }
                .onSuccess { data = it }
                .onFailure { error = it.toUiError() }
        }
    }
}

/** "Body level-up": the member's level, which grows with finished quests and exercises, and what it is made of. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LevelScreen(vm: LevelViewModel) {
    // Also on the way back from the quest or the training, where the progress may have changed.
    LifecycleStartEffect(vm) {
        vm.load()
        onStopOrDispose {}
    }
    Scaffold(
        topBar = {
            TopAppBar(
                navigationIcon = { BackButton() },
                title = {
                    Column {
                        Text(stringResource(Res.string.level_title), fontWeight = FontWeight.Bold)
                        Text(
                            stringResource(Res.string.level_subtitle),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                },
            )
        },
        contentWindowInsets = WindowInsets(0),
    ) { padding ->
        val data = vm.data
        val error = vm.error
        Box(Modifier.fillMaxSize().padding(padding), contentAlignment = Alignment.Center) {
            when {
                data != null -> LevelContent(data.path, data.level)
                error != null -> CenteredMessage(error.text()) {
                    TextButton(onClick = vm::load) { Text(stringResource(Res.string.action_retry)) }
                }
                else -> CircularProgressIndicator()
            }
        }
    }
}

@Composable
private fun LevelContent(path: QuestPath, level: Level) {
    LazyColumn(Modifier.fillMaxSize().padding(horizontal = 16.dp)) {
        item { Box(Modifier.padding(top = 16.dp)) { LevelCard(path, level) } }
        item {
            Row(Modifier.padding(vertical = 12.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Stat(stringResource(Res.string.level_quests_completed), level.questsCompleted.toString(), Modifier.weight(1f))
                Stat(stringResource(Res.string.level_actions_done), path.actions.toString(), Modifier.weight(1f))
            }
        }
        // Three in a row, then two and two.
        items(listOf(Training.entries.take(3)) + Training.entries.drop(3).chunked(2)) { row ->
            Row(Modifier.padding(bottom = 12.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                row.forEach { Stat(stringResource(it.plural), it.amount(it.done(level)), Modifier.weight(1f)) }
            }
        }
        item {
            Text(
                stringResource(Res.string.body_title),
                style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold,
                modifier = Modifier.padding(top = 12.dp, bottom = 12.dp),
            )
        }
        items(Training.entries) { TrainingCard(it, level) }
        item {
            Text(
                stringResource(Res.string.level_completed_quests),
                style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold,
                modifier = Modifier.padding(top = 16.dp),
            )
        }
        if (path.completed.isEmpty()) {
            item {
                Text(
                    stringResource(Res.string.level_none_completed),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(vertical = 8.dp),
                )
            }
        }
        items(path.completed.asReversed(), key = { it.position }) { CompletedRow(it) }
    }
}

@Composable
private fun LevelCard(path: QuestPath, level: Level) = CardFrame {
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    Column(
        Modifier.align(Alignment.CenterHorizontally).size(120.dp).border(4.dp, QuestGold, CircleShape),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Text(stringResource(Res.string.level_label), style = MaterialTheme.typography.bodySmall, color = muted)
        Text(level.level.toString(), style = MaterialTheme.typography.displaySmall, fontWeight = FontWeight.Bold)
    }
    val quest = path.current
    if (quest != null) {
        Text(
            stringResource(Res.string.level_until, level.level + 1),
            style = MaterialTheme.typography.bodyMedium, color = muted, modifier = Modifier.padding(top = 16.dp),
        )
        Text(quest.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold, modifier = Modifier.padding(top = 4.dp))
        QuestProgress(quest, Modifier.padding(top = 12.dp))
        val nav = LocalNavigator.current
        Button(onClick = nav::quests, modifier = Modifier.padding(top = 14.dp)) {
            Text(stringResource(Res.string.level_go_to_quest), fontWeight = FontWeight.Bold)
        }
    } else {
        Text(
            stringResource(Res.string.quests_done_title),
            style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold, modifier = Modifier.padding(top = 16.dp),
        )
        Text(stringResource(Res.string.quests_done_text), color = muted, modifier = Modifier.padding(top = 8.dp))
    }
}

@Composable
private fun Stat(label: String, value: String, modifier: Modifier) = CardFrame(modifier) {
    Text(label, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    Text(value, maxLines = 1, style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.ExtraBold)
}

/** Opens an exercise of the body training. */
@Composable
private fun TrainingCard(training: Training, level: Level) {
    val nav = LocalNavigator.current
    CardFrame(Modifier.padding(bottom = 12.dp).clip(RoundedCornerShape(16.dp)).clickable(role = Role.Button, onClick = { nav.bodyTraining(training) })) {
        Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(SocialIcons.Dumbbell, null, Modifier.size(32.dp), tint = QuestGold)
            Column(Modifier.weight(1f)) {
                Text(stringResource(training.title), fontWeight = FontWeight.Bold)
                Text(
                    stringResource(training.perLevel, training.target(level) / if (training.exercise.hold) 60 else 1),
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                GoldProgress(training.towardsNext(level), training.target(level), Modifier.padding(top = 8.dp), training::amount)
            }
            Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun CompletedRow(quest: CompletedQuest) {
    Row(
        Modifier.fillMaxWidth().padding(vertical = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(Icons.Filled.CheckCircle, null, tint = QuestGold)
        Text(quest.title, Modifier.weight(1f))
        Text(dayHeading(quest.completedAt), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
}
