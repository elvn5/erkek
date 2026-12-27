package com.erkek.app.ui.training

import com.erkek.app.ui.Tone
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTransformGestures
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
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.systemBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedIconButton
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.DpRect
import androidx.compose.ui.unit.coerceIn
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.height
import androidx.compose.ui.unit.min
import androidx.compose.ui.unit.sp
import androidx.compose.ui.unit.width
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.erkek.app.data.AppContainer
import com.erkek.app.data.Level
import com.erkek.app.resources.Res
import com.erkek.app.resources.action_save
import com.erkek.app.resources.body_3d
import com.erkek.app.resources.body_title
import com.erkek.app.resources.body_turn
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
import com.erkek.app.resources.training_why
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
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.uuid.ExperimentalUuidApi
import kotlin.uuid.Uuid

private val Work = Color(0xFFF4212E)
/** The card about the exercise is blue whatever the accent colour is. */
private val WhyBlue = Color(0xFF1D5FD1)

/** The repetitions in what was typed: its digits, up to [max]; 0 without any. */
fun typedReps(text: String, max: Int): Int =
    text.filter { it in '0'..'9' }.ifEmpty { "0" }.let { it.toIntOrNull() ?: max }.coerceAtMost(max)

/**
 * Doing a set at the pace of the animation; then the user enters how many repetitions he did and saves them. Only the
 * seconds of a position to hold are counted for him, and he corrects them if needed.
 */
class BodyTrainingViewModel(private val container: AppContainer, val training: Training) : ViewModel() {
    enum class Step { Idle, Set, Review }

    var step by mutableStateOf(Step.Idle)
        private set
    /** Repetitions he entered, or seconds; negative while he gets into position. */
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
        if (step == Step.Set && hold) reps = min(training.max, floor(seconds).toInt())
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

    fun type(text: String) {
        reps = typedReps(text, training.max)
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

/** "Body training", opened from the level page: an exercise on the whole screen, with the controls over it. */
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
        // On a phone on its side the controls stand next to the scene.
        val beside = maxHeight < 520.dp && maxWidth > maxHeight
        // A wide screen has room for the card next to the scene; elsewhere it leaves during a set.
        val wide = !beside && maxWidth >= 840.dp
        val showWhy = wide || vm.step == BodyTrainingViewModel.Step.Idle
        var whyHeight by remember { mutableStateOf(0.dp) }
        val density = LocalDensity.current
        ExerciseCanvas(
            vm, beside,
            left = left, top = top + HEADER + if (showWhy && !wide && !beside) whyHeight + 16.dp else 0.dp,
            right = right + if (beside) PANEL_WIDTH else if (wide) WHY_WIDTH + 24.dp else 0.dp,
            // Next to the controls the scene stays where it is, under the keyboard: there is no room above it.
            bottom = if (beside) WindowInsets.systemBars.asPaddingValues().calculateBottomPadding() + 8.dp else bottom + PANEL_HEIGHT,
        )
        Row(
            Modifier.fillMaxWidth().padding(start = left + 4.dp, top = top, end = right + 8.dp).height(HEADER),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            BackButton()
            Column(Modifier.weight(1f).padding(start = 4.dp)) {
                Text(
                    stringResource(vm.training.title), color = Tone.Body.color, fontSize = 24.sp, lineHeight = 26.sp, fontWeight = FontWeight.ExtraBold,
                    maxLines = 2, overflow = TextOverflow.Ellipsis,
                )
                Text(
                    stringResource(Res.string.body_title),
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            TextButton(onClick = { showHow = true }) { Text(stringResource(Res.string.pushup_how), fontWeight = FontWeight.Bold) }
        }
        if (showWhy) {
            WhyCard(
                vm.training, titled = !beside,
                Modifier
                    .align(if (beside || wide) Alignment.TopEnd else Alignment.TopCenter)
                    .padding(start = left + 16.dp, top = top + HEADER + 8.dp, end = right + 16.dp)
                    .then(
                        when {
                            beside -> Modifier.width(PANEL_WIDTH - 32.dp).heightIn(max = (maxHeight - top - HEADER - 8.dp - bottom - PANEL_HEIGHT).coerceAtLeast(0.dp))
                            wide -> Modifier.width(WHY_WIDTH)
                            else -> Modifier.widthIn(max = 588.dp).fillMaxWidth().heightIn(max = 180.dp)
                        },
                    )
                    .onSizeChanged { whyHeight = with(density) { it.height.toDp() } },
            )
        }
        Column(
            Modifier
                .align(if (beside) Alignment.BottomEnd else Alignment.BottomCenter)
                .padding(end = right + if (wide) WHY_WIDTH + 24.dp else 0.dp, bottom = bottom + 16.dp)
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
private val WHY_WIDTH = 304.dp

/** What the exercise is good for and which muscles it builds; without the title where there is little room. */
@Composable
private fun WhyCard(training: Training, titled: Boolean, modifier: Modifier) = Column(
    modifier.clip(RoundedCornerShape(16.dp)).background(WhyBlue).verticalScroll(rememberScrollState()).padding(14.dp),
    verticalArrangement = Arrangement.spacedBy(6.dp),
) {
    if (titled) Text(stringResource(Res.string.training_why), color = Color.White, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold)
    Text(stringResource(training.why), color = Color.White, style = MaterialTheme.typography.bodyMedium)
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        // The dot has the colour of the working muscles on the canvas.
        Box(Modifier.size(12.dp).background(Work, CircleShape).border(2.dp, Color.White, CircleShape))
        Text(stringResource(training.muscles), color = Color.White, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Bold)
    }
}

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
                if (hold) Reps(vm.training.amount(vm.reps), aloud = false)
            }
            Button(onClick = vm::finish, modifier = main) { Text(stringResource(Res.string.pushup_finish), fontWeight = FontWeight.Bold) }
        }
        BodyTrainingViewModel.Step.Review -> {
            Text(stringResource(if (hold) Res.string.plank_how_long else Res.string.pushup_how_many), style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold)
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                Correct("−", stringResource(if (hold) Res.string.plank_less else Res.string.pushup_less), enabled = vm.reps > 0 && !vm.saving) { vm.correct(-1) }
                if (hold) Reps(vm.training.amount(vm.reps)) else RepsField(vm, Modifier.weight(1f, fill = false))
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
private fun RepsField(vm: BodyTrainingViewModel, modifier: Modifier) {
    val focus = remember { FocusRequester() }
    LaunchedEffect(focus) { focus.requestFocus() }
    val label = stringResource(Res.string.pushup_how_many)
    // A long number has to fit next to the scene too.
    val size = if (vm.reps > 999) 24.sp else if (vm.reps > 99) 32.sp else 40.sp
    val style = LocalTextStyle.current.copy(fontSize = size, lineHeight = 44.sp, fontWeight = FontWeight.ExtraBold, textAlign = TextAlign.Center)
    OutlinedTextField(
        if (vm.reps == 0) "" else vm.reps.toString(), vm::type,
        placeholder = { Text("0", Modifier.fillMaxWidth(), style = style) },
        textStyle = style,
        readOnly = vm.saving,
        singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number, imeAction = ImeAction.Done),
        modifier = modifier.width(170.dp).focusRequester(focus).semantics { contentDescription = label },
    )
}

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
 * A man doing the exercise in 3D on the whole screen: a finger turns him, two come closer. The small views show him from
 * the side, the front and above, and bring the camera there. The working muscles redden with the effort. All of it stays
 * clear of the given edges.
 */
@Composable
private fun ExerciseCanvas(vm: BodyTrainingViewModel, beside: Boolean, left: Dp, top: Dp, right: Dp, bottom: Dp) {
    val exercise = vm.training.exercise
    val model by produceState<ManModel?>(null, exercise) { value = ManModel(exercise, Res.readBytes("files/${exercise.model}")) }
    val orbit = remember(exercise) { Orbit() }
    LaunchedEffect(orbit) {
        var last = withFrameNanos { it }
        while (true) withFrameNanos {
            orbit.step(min(0.1f, (it - last) / 1_000_000_000f))
            last = it
        }
    }
    val scheme = MaterialTheme.colorScheme
    val background = scheme.surfaceContainerLow
    val mat = scheme.primary.copy(alpha = 0.16f).compositeOver(background)
    val description = stringResource(vm.training.animation)
    BoxWithConstraints(Modifier.fillMaxSize().background(background)) {
        val stage = DpRect(left, top, maxWidth - right, maxHeight - bottom)
        val tiles = tiles(stage, beside)
        val scene = if (beside) stage.copy(left = tiles.last().right + TILE_GAP) else stage.copy(bottom = tiles.first().top - TILE_GAP)
        Canvas(
            Modifier.fillMaxSize()
                .pointerInput(orbit) {
                    detectTransformGestures { _, pan, zoom, _ ->
                        if (zoom != 1f) orbit.zoom(zoom) else orbit.turn(-pan.x / density * 0.008f, pan.y / density * 0.008f)
                    }
                }
                .semantics { contentDescription = description },
        ) {
            val man = model ?: return@Canvas
            if (scene.width <= 40.dp || scene.height <= 60.dp) return@Canvas
            val depth = momentAt(vm.seconds, exercise.hold).depth
            man.pose(depth, scheme.primary)
            fun ground(camera: Camera) = drawMat(exercise.mat, camera, mat, lerp(mat, scheme.primary, 0.45f))

            clip(scene) {
                val camera = Camera(exercise, orbit.shot, inside(scene, sides = 12.dp, above = 8.dp, below = 28.dp))
                val body = exercise.frames(depth)[1]
                val line = { exercise.line?.let { drawLine(it, body, camera, scheme.primary) } }
                // Behind his back: he hides the line from the front, and it hides him from behind and above.
                val lineFirst = (body.y dot camera.near) < 0
                val surface = ground(camera)
                clipPath(surface) { man.drawShadow(this, camera, lerp(mat, Color.Black, 0.22f)) }
                if (lineFirst) line()
                man.draw(this, camera)
                if (!lineFirst) line()
            }
            val cameras = View.entries.mapIndexed { i, view -> Camera(exercise, view.shot, inside(tiles[i], sides = 6.dp, above = 24.dp, below = 6.dp)) }
            cameras.forEach { ground(it) }
            man.drawTiles(this, cameras)
        }

        View.entries.forEachIndexed { i, view ->
            val at = tiles[i]
            Box(
                Modifier.offset(at.left, at.top).size(at.width, at.height)
                    .clip(RoundedCornerShape(10.dp))
                    .border(1.dp, scheme.outlineVariant, RoundedCornerShape(10.dp))
                    .clickable(role = Role.Button) { orbit.show(view) }
                    .padding(horizontal = 8.dp, vertical = 4.dp),
            ) {
                Text(
                    stringResource(
                        when (view) {
                            View.Side -> Res.string.pushup_side
                            View.Front -> Res.string.pushup_front
                            View.Top -> Res.string.pushup_top
                        },
                    ),
                    style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold, color = scheme.onSurfaceVariant, maxLines = 1,
                )
            }
        }
        if (orbit.free) {
            Text(
                stringResource(Res.string.body_turn),
                Modifier.offset(scene.left, scene.bottom - 22.dp).width(scene.width),
                style = MaterialTheme.typography.bodySmall, color = scheme.onSurfaceVariant, textAlign = TextAlign.Center,
            )
        } else {
            val back = stringResource(Res.string.body_3d)
            OutlinedIconButton(
                onClick = { orbit.show(null) },
                modifier = Modifier.offset(scene.right - 60.dp, scene.top).size(48.dp).semantics { contentDescription = back },
            ) { Text("3D", fontWeight = FontWeight.Bold) }
        }
    }
}

private val TILE_GAP = 8.dp

/** The places of the small views: a row under the scene, or a column to its left on a phone on its side. */
private fun tiles(stage: DpRect, beside: Boolean): List<DpRect> = List(View.entries.size) { i ->
    if (beside) {
        val height = (stage.height - TILE_GAP * 2) / 3
        val top = stage.top + (height + TILE_GAP) * i
        DpRect(stage.left + 16.dp, top, stage.left + 130.dp, top + height)
    } else {
        val all = min(stage.width - 32.dp, 620.dp)
        val width = (all - TILE_GAP * 2) / 3
        val left = stage.left + (stage.width - all) / 2 + (width + TILE_GAP) * i
        DpRect(left, stage.bottom - (stage.height * 0.2f).coerceIn(84.dp, 130.dp), left + width, stage.bottom)
    }
}

private fun DrawScope.inside(area: DpRect, sides: Dp, above: Dp, below: Dp) =
    Rect((area.left + sides).toPx(), (area.top + above).toPx(), (area.right - sides).toPx(), (area.bottom - below).toPx())

private inline fun DrawScope.clip(area: DpRect, draw: DrawScope.() -> Unit) =
    clipRect(area.left.toPx(), area.top.toPx(), area.right.toPx(), area.bottom.toPx()) { draw() }

/** The slab he exercises on; returns the outline of its surface. */
private fun DrawScope.drawMat(mat: Mat, camera: Camera, color: Color, edge: Color): Path {
    fun outline(y: Float) = Path().apply {
        val radius = 5f
        for (i in 0 until 4 * 7) {
            val quarter = i / 7
            val a = (quarter + i % 7 / 6f) * PI.toFloat() / 2
            val x = (if (quarter == 0 || quarter == 3) mat.front - radius else mat.back + radius) + radius * cos(a)
            val z = (if (quarter < 2) mat.side - radius else radius - mat.side) + radius * sin(a)
            val p = camera.project(Vec(x, y, z))
            if (i == 0) moveTo(p.x, p.y) else lineTo(p.x, p.y)
        }
        close()
    }
    // Seen from above, the lower outline shows only where the edge of the slab does.
    drawPath(outline(-2.5f), edge)
    return outline(-0.3f).also { drawPath(it, color) }
}

/** The line that stays straight, in dashes that get smaller with the distance. */
private fun DrawScope.drawLine(line: StraightLine, body: Frame, camera: Camera, color: Color) {
    fun at(along: Float) = camera.project(body.o + body.x * along + body.y * line.behind)
    val width = max(1.5.dp.toPx(), camera.focal / camera.distance)
    var from = line.from
    while (from < line.to) {
        drawLine(color, at(from), at(min(line.to, from + 5)), width, StrokeCap.Round)
        from += 9
    }
}
