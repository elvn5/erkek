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
import com.erkek.app.resources.plank_how_long
import com.erkek.app.resources.plank_in
import com.erkek.app.resources.plank_less
import com.erkek.app.resources.plank_more
import com.erkek.app.resources.plank_out
import com.erkek.app.resources.plank_ready
import com.erkek.app.resources.pushup_close
import com.erkek.app.resources.pushup_discard
import com.erkek.app.resources.pushup_down
import com.erkek.app.resources.pushup_finish
import com.erkek.app.resources.pushup_front
import com.erkek.app.resources.pushup_how
import com.erkek.app.resources.pushup_how_many
import com.erkek.app.resources.pushup_less
import com.erkek.app.resources.pushup_more
import com.erkek.app.resources.pushup_new_level
import com.erkek.app.resources.pushup_saved
import com.erkek.app.resources.pushup_side
import com.erkek.app.resources.pushup_start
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
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.uuid.ExperimentalUuidApi
import kotlin.uuid.Uuid

private val Work = Color(0xFFF4212E)

/** Doing a set at the pace of the animation, which counts its repetitions or seconds; then the number is corrected if needed and saved. */
class BodyTrainingViewModel(private val container: AppContainer, val training: Training) : ViewModel() {
    enum class Step { Idle, Set, Review }

    var step by mutableStateOf(Step.Idle)
        private set
    /** Repetitions or seconds; negative while he gets into position. */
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
    private val hold = training.exercise.hold

    init {
        viewModelScope.launch { runCatching { container.api.level() }.onSuccess { level = it } }
    }

    /** Moves the animation on. In the background there are no frames: the exercise waits. */
    fun tick(elapsed: Float) {
        seconds += min(0.5f, elapsed)
        if (step == Step.Set) reps = min(training.max, if (hold) floor(seconds).toInt() else repsDone(seconds))
    }

    @OptIn(ExperimentalUuidApi::class)
    fun start() {
        setId = Uuid.random().toString()
        reps = if (hold) -GET_READY else 0
        seconds = reps.toFloat()
        step = Step.Set
    }

    fun finish() {
        // Stopped before the time began: there is nothing to save.
        step = if (reps < 0) Step.Idle else Step.Review
    }

    fun discard() {
        step = Step.Idle
    }

    fun correct(direction: Int) {
        reps = (reps + direction * if (hold) 5 else 1).coerceIn(0, training.max)
    }

    /** [onSaved] gets the new level when the set raised it. */
    fun save(onSaved: (newLevel: Int?) -> Unit, onError: (UiError) -> Unit) {
        if (saving) return
        val before = level?.level
        saving = true
        viewModelScope.launch {
            runCatching { container.api.addSet(training.set, setId, reps) }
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

/** "Body training", opened from the level page: an exercise on the whole screen, with the counter over it. */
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
    if (showHow) HowDialog(vm.training) { showHow = false }

    val bars = WindowInsets.safeDrawing.asPaddingValues()
    val direction = LocalLayoutDirection.current
    val top = bars.calculateTopPadding()
    val bottom = bars.calculateBottomPadding()
    val left = bars.calculateLeftPadding(direction)
    val right = bars.calculateRightPadding(direction)
    BoxWithConstraints(Modifier.fillMaxSize()) {
        // On a phone on its side the controls stand next to the views.
        val beside = maxHeight < 520.dp && maxWidth > maxHeight
        ExerciseCanvas(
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
                Text(stringResource(vm.training.title), style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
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
    val hold = vm.training.exercise.hold
    val main = Modifier.fillMaxWidth().height(50.dp)
    when (vm.step) {
        BodyTrainingViewModel.Step.Idle -> {
            Prompt(vm)
            vm.level?.let { level ->
                val towards = vm.training.towardsNext(level)
                val target = vm.training.target(level)
                GoldProgress(towards, target, show = vm.training::amount)
                Text(
                    stringResource(vm.training.left, level.level + 1, vm.training.amount(target - towards)),
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = TextAlign.Center,
                )
            }
            Button(onClick = vm::start, modifier = main) { Text(stringResource(Res.string.pushup_start), fontWeight = FontWeight.Bold) }
        }
        BodyTrainingViewModel.Step.Set -> {
            if (vm.reps < 0) {
                Text(stringResource(Res.string.plank_ready), style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold)
                Reps((-vm.reps).toString())
            } else {
                Prompt(vm)
                // A clock read aloud every second would only be in the way.
                Reps(vm.training.amount(vm.reps), aloud = !hold)
            }
            Button(onClick = vm::finish, modifier = main) { Text(stringResource(Res.string.pushup_finish), fontWeight = FontWeight.Bold) }
        }
        BodyTrainingViewModel.Step.Review -> {
            Text(stringResource(if (hold) Res.string.plank_how_long else Res.string.pushup_how_many), style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold)
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                Correct("−", stringResource(if (hold) Res.string.plank_less else Res.string.pushup_less), enabled = vm.reps > 0 && !vm.saving) { vm.correct(-1) }
                Reps(vm.training.amount(vm.reps))
                Correct("+", stringResource(if (hold) Res.string.plank_more else Res.string.pushup_more), enabled = vm.reps < vm.training.max && !vm.saving) { vm.correct(1) }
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
    val hold = vm.training.exercise.hold
    val goingDown by remember(vm) { derivedStateOf { momentAt(vm.seconds, hold).goingDown } }
    Text(
        when {
            hold -> stringResource(if (goingDown) Res.string.plank_in else Res.string.plank_out)
            goingDown -> "↓ " + stringResource(Res.string.pushup_down)
            else -> "↑ " + stringResource(Res.string.pushup_up)
        },
        style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold,
    )
}

@Composable
private fun Reps(count: String, aloud: Boolean = true) = Text(
    count,
    fontSize = 60.sp, lineHeight = 60.sp, fontWeight = FontWeight.ExtraBold, textAlign = TextAlign.Center,
    modifier = Modifier.widthIn(min = 110.dp).semantics { if (aloud) liveRegion = LiveRegionMode.Polite },
)

@Composable
private fun Correct(sign: String, label: String, enabled: Boolean, onClick: () -> Unit) =
    OutlinedIconButton(onClick = onClick, enabled = enabled, modifier = Modifier.size(48.dp).semantics { contentDescription = label }) {
        Text(sign, fontSize = 24.sp)
    }

@Composable
private fun HowDialog(training: Training, onClose: () -> Unit) {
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
                    Text(stringResource(training.muscles), color = muted)
                }
                training.steps.forEachIndexed { i, step ->
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("${i + 1}.", color = muted)
                        Text(stringResource(step), color = MaterialTheme.colorScheme.onSurface)
                    }
                }
                Text(stringResource(training.pace), color = muted)
            }
        },
    )
}

/**
 * A man doing the exercise on the whole screen, seen from the side, the front and above; the views stay clear of the
 * given edges. The working muscles redden as he goes down.
 */
@Composable
private fun ExerciseCanvas(vm: BodyTrainingViewModel, left: Dp, top: Dp, right: Dp, bottom: Dp) {
    val exercise = vm.training.exercise
    val model by produceState<ManModel?>(null, exercise) { value = ManModel(exercise, Res.readBytes("files/${exercise.model}")) }
    val scheme = MaterialTheme.colorScheme
    val background = scheme.surfaceContainerLow
    val mat = scheme.primary.copy(alpha = 0.16f).compositeOver(background)
    val description = stringResource(vm.training.animation)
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
        val views = arrange(exercise.boxes, area)
        val scale = views.scale
        val length = exercise.mat.front - exercise.mat.back
        val width = 2 * exercise.mat.side
        val depth = momentAt(vm.seconds, exercise.hold).depth

        views.corners.forEach { (view, corner) ->
            val box = exercise.boxes.getValue(view)
            fun at(x: Float, y: Float) = Offset(corner.x + (x - box.left) * scale, corner.y + (box.top - y) * scale)
            // The mat: its edge, or the whole of it from above.
            when (view) {
                Projection.Top -> drawRoundRect(mat, at(exercise.mat.back, exercise.mat.side), Size(length, width) * scale, CornerRadius(5 * scale))
                Projection.Side -> drawRoundRect(scheme.primary, at(exercise.mat.back, 0f), Size(length, 2.2f) * scale, CornerRadius(1.1f * scale), alpha = 0.45f)
                Projection.Front -> drawRoundRect(scheme.primary, at(-exercise.mat.side, 0f), Size(width, 2.2f) * scale, CornerRadius(1.1f * scale), alpha = 0.45f)
            }
            if (view == Projection.Side) {
                // The line that stays straight.
                val body = exercise.frames(depth)[1]
                fun above(along: Float) = (body.o + body.x * along + body.y * exercise.line.behind).let { at(it.x, it.y) }
                drawLine(
                    scheme.primary, above(exercise.line.from), above(exercise.line.to), max(1.5.dp.toPx(), 0.8f * scale), StrokeCap.Round,
                    PathEffect.dashPathEffect(floatArrayOf(5 * scale, 4 * scale)),
                )
            }
            drawText(measurer, labels.getValue(view), corner + Offset(12.dp.toPx(), 0f), labelStyle)
        }
        model?.draw(this, views, depth, accent = scheme.primary, shadow = lerp(mat, Color.Black, 0.22f))
    }
}
