package com.erkek.app.ui.training

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedIconButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.erkek.app.data.AppContainer
import com.erkek.app.data.Level
import com.erkek.app.resources.Res
import com.erkek.app.resources.action_save
import com.erkek.app.resources.body_title
import com.erkek.app.resources.cd_pushup
import com.erkek.app.resources.pushup_close
import com.erkek.app.resources.pushup_discard
import com.erkek.app.resources.pushup_down
import com.erkek.app.resources.pushup_finish
import com.erkek.app.resources.pushup_front
import com.erkek.app.resources.pushup_how
import com.erkek.app.resources.pushup_how_many
import com.erkek.app.resources.pushup_left
import com.erkek.app.resources.pushup_less
import com.erkek.app.resources.pushup_more
import com.erkek.app.resources.pushup_muscles
import com.erkek.app.resources.pushup_new_level
import com.erkek.app.resources.pushup_pace
import com.erkek.app.resources.pushup_saved
import com.erkek.app.resources.pushup_side
import com.erkek.app.resources.pushup_start
import com.erkek.app.resources.pushup_step_down
import com.erkek.app.resources.pushup_step_hands
import com.erkek.app.resources.pushup_step_line
import com.erkek.app.resources.pushup_step_up
import com.erkek.app.resources.pushup_title
import com.erkek.app.resources.pushup_top
import com.erkek.app.resources.pushup_up
import com.erkek.app.ui.KeepScreenOn
import com.erkek.app.ui.UiError
import com.erkek.app.ui.quests.GoldProgress
import com.erkek.app.ui.resolve
import com.erkek.app.ui.social.BackButton
import com.erkek.app.ui.social.LocalSnackbar
import com.erkek.app.ui.toUiError
import kotlinx.coroutines.launch
import org.jetbrains.compose.resources.getString
import org.jetbrains.compose.resources.stringResource
import kotlin.math.max
import kotlin.math.min
import kotlin.uuid.ExperimentalUuidApi
import kotlin.uuid.Uuid

private val Work = Color(0xFFF4212E)
private const val MAX_IN_SET = 1000

/** Doing a set at the pace of the animation, which counts it; then the number is corrected if needed and saved. */
class BodyTrainingViewModel(private val container: AppContainer) : ViewModel() {
    enum class Step { Idle, Set, Review }

    var step by mutableStateOf(Step.Idle)
        private set
    var reps by mutableIntStateOf(0)
        private set
    /** Time of the animation. */
    var seconds by mutableFloatStateOf(0f)
        private set
    /** Null until it is loaded; without it only the progress bar is missing. */
    var level by mutableStateOf<Level?>(null)
        private set
    var saving by mutableStateOf(false)
        private set

    /** Identifies the set, so that saving it again after a lost answer does not count it twice. */
    private var setId = ""

    init {
        viewModelScope.launch { runCatching { container.api.level() }.onSuccess { level = it } }
    }

    /** Moves the animation on. In the background there are no frames: the exercise waits. */
    fun tick(elapsed: Float) {
        seconds += min(0.5f, elapsed)
        if (step == Step.Set) reps = min(MAX_IN_SET, pushUpsDone(seconds))
    }

    @OptIn(ExperimentalUuidApi::class)
    fun start() {
        setId = Uuid.random().toString()
        reps = 0
        seconds = 0f
        step = Step.Set
    }

    fun finish() {
        step = Step.Review
    }

    fun discard() {
        step = Step.Idle
    }

    fun correct(by: Int) {
        reps = (reps + by).coerceIn(0, MAX_IN_SET)
    }

    /** [onSaved] gets the new level when the set raised it. */
    fun save(onSaved: (newLevel: Int?) -> Unit, onError: (UiError) -> Unit) {
        if (saving) return
        val before = level?.level
        saving = true
        viewModelScope.launch {
            runCatching { container.api.addPushUps(setId, reps) }
                .onSuccess {
                    level = it
                    step = Step.Idle
                    onSaved(it.level.takeIf { now -> before != null && now > before })
                }
                .onFailure { onError(it.toUiError()) }
            saving = false
        }
    }
}

/** "Body training", opened from the level page: the push-up on the whole screen, with the counter over it. */
@Composable
fun BodyTrainingScreen(vm: BodyTrainingViewModel) {
    LaunchedEffect(vm) {
        var last = withFrameNanos { it }
        while (true) withFrameNanos {
            vm.tick((it - last) / 1_000_000_000f)
            last = it
        }
    }
    if (vm.step == BodyTrainingViewModel.Step.Set) KeepScreenOn()
    var showHow by remember { mutableStateOf(false) }
    if (showHow) HowDialog { showHow = false }

    val bars = WindowInsets.safeDrawing.asPaddingValues()
    val direction = LocalLayoutDirection.current
    val top = bars.calculateTopPadding()
    val bottom = bars.calculateBottomPadding()
    val left = bars.calculateLeftPadding(direction)
    val right = bars.calculateRightPadding(direction)
    BoxWithConstraints(Modifier.fillMaxSize()) {
        // On a phone on its side the controls stand next to the views.
        val beside = maxHeight < 520.dp && maxWidth > maxHeight
        PushUpCanvas(
            vm,
            left = left, top = top + HEADER,
            right = right + if (beside) PANEL_WIDTH else 0.dp,
            bottom = bottom + if (beside) 8.dp else PANEL_HEIGHT,
        )
        Row(
            Modifier.fillMaxWidth().padding(start = left + 4.dp, top = top, end = right + 8.dp).height(HEADER),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            BackButton()
            Column(Modifier.weight(1f).padding(start = 4.dp)) {
                Text(stringResource(Res.string.pushup_title), style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                Text(
                    stringResource(Res.string.body_title),
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            TextButton(onClick = { showHow = true }) { Text(stringResource(Res.string.pushup_how), fontWeight = FontWeight.Bold) }
        }
        Column(
            Modifier
                .align(if (beside) Alignment.BottomEnd else Alignment.BottomCenter)
                .padding(end = right, bottom = bottom + 16.dp)
                .widthIn(max = if (beside) PANEL_WIDTH else 420.dp)
                .fillMaxWidth()
                .heightIn(min = PANEL_HEIGHT - 16.dp)
                .padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp, Alignment.Bottom),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) { Controls(vm) }
    }
}

private val HEADER = 64.dp
private val PANEL_HEIGHT = 196.dp
private val PANEL_WIDTH = 260.dp

@Composable
private fun ColumnScope.Controls(vm: BodyTrainingViewModel) {
    val snackbar = LocalSnackbar.current
    val scope = rememberCoroutineScope()
    val main = Modifier.fillMaxWidth().height(50.dp)
    when (vm.step) {
        BodyTrainingViewModel.Step.Idle -> {
            Prompt(vm)
            vm.level?.let { level ->
                GoldProgress(level.towardsNext, level.pushUpsPerLevel)
                Text(
                    stringResource(Res.string.pushup_left, level.level + 1, level.pushUpsPerLevel - level.towardsNext),
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = TextAlign.Center,
                )
            }
            Button(onClick = vm::start, modifier = main) { Text(stringResource(Res.string.pushup_start), fontWeight = FontWeight.Bold) }
        }
        BodyTrainingViewModel.Step.Set -> {
            Prompt(vm)
            Reps(vm.reps)
            Button(onClick = vm::finish, modifier = main) { Text(stringResource(Res.string.pushup_finish), fontWeight = FontWeight.Bold) }
        }
        BodyTrainingViewModel.Step.Review -> {
            Text(stringResource(Res.string.pushup_how_many), style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold)
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                Correct("−", stringResource(Res.string.pushup_less), enabled = vm.reps > 0 && !vm.saving) { vm.correct(-1) }
                Reps(vm.reps)
                Correct("+", stringResource(Res.string.pushup_more), enabled = vm.reps < MAX_IN_SET && !vm.saving) { vm.correct(1) }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedButton(onClick = vm::discard, enabled = !vm.saving, modifier = Modifier.weight(1f).height(50.dp)) {
                    Text(stringResource(Res.string.pushup_discard), maxLines = 1)
                }
                Button(
                    onClick = {
                        vm.save(
                            onSaved = { level ->
                                scope.launch {
                                    snackbar.showSnackbar(
                                        if (level != null) getString(Res.string.pushup_new_level, level) else getString(Res.string.pushup_saved),
                                    )
                                }
                            },
                            onError = { scope.launch { snackbar.showSnackbar(it.resolve()) } },
                        )
                    },
                    enabled = vm.reps > 0 && !vm.saving,
                    modifier = Modifier.weight(1f).height(50.dp),
                ) { Text(stringResource(Res.string.action_save), fontWeight = FontWeight.Bold) }
            }
        }
    }
}

@Composable
private fun Prompt(vm: BodyTrainingViewModel) {
    val goingDown by remember(vm) { derivedStateOf { pushUpAt(vm.seconds).goingDown } }
    Text(
        if (goingDown) "↓ " + stringResource(Res.string.pushup_down) else "↑ " + stringResource(Res.string.pushup_up),
        style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold,
    )
}

@Composable
private fun Reps(count: Int) = Text(
    count.toString(),
    fontSize = 60.sp, lineHeight = 60.sp, fontWeight = FontWeight.ExtraBold, textAlign = TextAlign.Center,
    modifier = Modifier.widthIn(min = 110.dp).semantics { liveRegion = LiveRegionMode.Polite },
)

@Composable
private fun Correct(sign: String, label: String, enabled: Boolean, onClick: () -> Unit) =
    OutlinedIconButton(onClick = onClick, enabled = enabled, modifier = Modifier.size(48.dp).semantics { contentDescription = label }) {
        Text(sign, fontSize = 24.sp)
    }

@Composable
private fun HowDialog(onClose: () -> Unit) {
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    AlertDialog(
        onDismissRequest = onClose,
        confirmButton = { TextButton(onClick = onClose) { Text(stringResource(Res.string.pushup_close)) } },
        title = { Text(stringResource(Res.string.pushup_how)) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                // The dot has the colour of the working muscles on the canvas.
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(12.dp).background(Work, CircleShape))
                    Text(stringResource(Res.string.pushup_muscles), color = muted)
                }
                listOf(
                    Res.string.pushup_step_hands, Res.string.pushup_step_line, Res.string.pushup_step_down, Res.string.pushup_step_up,
                ).forEachIndexed { i, step ->
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("${i + 1}.", color = muted)
                        Text(stringResource(step), color = MaterialTheme.colorScheme.onSurface)
                    }
                }
                Text(stringResource(Res.string.pushup_pace), color = muted)
            }
        },
    )
}

/**
 * A man doing push-ups on the whole screen, seen from the side, the front and above; the views stay clear of the
 * given edges. The working muscles redden as he goes down.
 */
@Composable
private fun PushUpCanvas(vm: BodyTrainingViewModel, left: Dp, top: Dp, right: Dp, bottom: Dp) {
    val model by produceState<PushUpModel?>(null) { value = PushUpModel(Res.readBytes("files/push-up-man.bin")) }
    val scheme = MaterialTheme.colorScheme
    val background = scheme.surfaceContainerLow
    val mat = scheme.primary.copy(alpha = 0.16f).compositeOver(background)
    val description = stringResource(Res.string.cd_pushup)
    val measurer = rememberTextMeasurer()
    val labels = mapOf(
        Projection.Side to stringResource(Res.string.pushup_side),
        Projection.Front to stringResource(Res.string.pushup_front),
        Projection.Top to stringResource(Res.string.pushup_top),
    )
    val labelStyle = MaterialTheme.typography.labelLarge.copy(color = scheme.onSurfaceVariant, fontWeight = FontWeight.Bold)
    Canvas(Modifier.fillMaxSize().background(background).semantics { contentDescription = description }) {
        val area = Rect(left.toPx(), top.toPx(), size.width - right.toPx(), size.height - bottom.toPx())
        if (area.width <= 0 || area.height <= 0) return@Canvas
        val views = arrange(area)
        val scale = views.scale
        val depth = pushUpAt(vm.seconds).depth

        views.corners.forEach { (view, corner) ->
            fun at(x: Float, y: Float) = Offset(corner.x + (x - view.left) * scale, corner.y + (view.top - y) * scale)
            // The mat: its edge, or the whole of it from above.
            when (view) {
                Projection.Top -> drawRoundRect(mat, at(-14f, 42f), Size(194f, 84f) * scale, CornerRadius(5 * scale))
                Projection.Side -> drawRoundRect(scheme.primary, at(-14f, 0f), Size(194f, 2.2f) * scale, CornerRadius(1.1f * scale), alpha = 0.45f)
                Projection.Front -> drawRoundRect(scheme.primary, at(-42f, 0f), Size(84f, 2.2f) * scale, CornerRadius(1.1f * scale), alpha = 0.45f)
            }
            if (view == Projection.Side) {
                // The straight line the body keeps.
                val body = pushUpFrames(depth)[1]
                fun above(along: Float) = (body.o + body.x * along + body.y * 19f).let { at(it.x, it.y) }
                drawLine(
                    scheme.primary, above(2f), above(146f), max(1.5.dp.toPx(), 0.8f * scale), StrokeCap.Round,
                    PathEffect.dashPathEffect(floatArrayOf(5 * scale, 4 * scale)),
                )
            }
            drawText(measurer, labels.getValue(view), corner + Offset(12.dp.toPx(), 0f), labelStyle)
        }
        model?.draw(this, views, depth, accent = scheme.primary, shadow = lerp(mat, Color.Black, 0.22f))
    }
}
