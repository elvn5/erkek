package com.erkek.app.ui.quests

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.ui.Alignment
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.unit.IntOffset
import kotlin.math.roundToInt
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.erkek.app.data.QuestPath
import com.erkek.app.resources.Res
import com.erkek.app.resources.cd_quest_map
import com.erkek.app.resources.quest_kicker
import org.jetbrains.compose.resources.stringResource
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.random.Random

enum class StopKind { Done, Current, Fog }

/** One stop on the map, in pixels from the top-left of the canvas. */
data class MapStop(val x: Float, val y: Float, val kind: StopKind, val position: Int, val title: String)

/** Unknown stops drawn in the fog after the current quest. Decoration only: they say nothing about real quests. */
const val FOG_STOPS = 2

/** Stops in pixels, and the height of the map that holds them. */
data class QuestMapLayout(val stops: List<MapStop>, val height: Float)

/**
 * Places the stops along a winding road climbing from the bottom: finished quests, the current one, then
 * [FOG_STOPS] stops in the fog at the top. The map is at least [minHeight] tall. On a [narrow] screen the road
 * keeps to the left so the quest window fits on its right.
 */
fun layoutQuestMap(
    path: QuestPath,
    width: Float,
    minHeight: Float,
    top: Float,
    bottom: Float,
    spacing: Float,
    narrow: Boolean,
    narrowCenter: Float,
    narrowAmplitude: Float,
): QuestMapLayout {
    val stops = path.completed.map { MapStop(0f, 0f, StopKind.Done, it.position, it.title) }.toMutableList()
    path.current?.let { stops += MapStop(0f, 0f, StopKind.Current, it.position, it.title) }
    val next = (stops.lastOrNull()?.position ?: 0) + 1
    repeat(FOG_STOPS) { stops += MapStop(0f, 0f, StopKind.Fog, next + it, "") }
    val center = if (narrow) narrowCenter else width / 2
    val amplitude = if (narrow) narrowAmplitude else min(width * 0.2f, spacing)
    val height = max(minHeight, top + bottom + (stops.size - 1) * spacing)
    return QuestMapLayout(
        stops.mapIndexed { i, s -> s.copy(x = center + sin(i * 1.15f + 0.4f) * amplitude, y = height - bottom - i * spacing) },
        height,
    )
}

/** The stop the quest window belongs to: the current quest, or the fog when every quest is done. */
fun List<MapStop>.anchor(): MapStop? = firstOrNull { it.kind == StopKind.Current } ?: firstOrNull { it.kind == StopKind.Fog }

private val Gold = Color(0xFFF5B301)
private val GoldLight = Color(0xFFFFD75E)
private val GoldDark = Color(0xFFC98A00)
private val ConfettiColors = listOf(Gold, Color(0xFFF91880), Color(0xFF00BA7C), Color.White)

private val Top = 40.dp
private val Spacing = 150.dp
private val Bottom = 90.dp
/** Below this width the road keeps to the left and the window always sits on its right. */
private val Narrow = 600.dp
private val NarrowCenter = 66.dp
private val NarrowAmplitude = 16.dp
private val PopoverGap = 50.dp

private class Palette(
    val bg: Color,
    val surface: Color,
    val road: Color,
    val border: Color,
    val muted: Color,
    val text: Color,
    val accent: Color,
    val onAccent: Color,
)

private class Burst(val origin: Offset, val start: Float)

/**
 * The quest path drawn on a Canvas like a game map, climbing from the bottom: finished quests are gold medals,
 * the current quest glows with a progress ring, and the road ahead fades into fog at the top. [window] is the
 * quest window, placed beside the current stop. [onAnchor] gets that stop's y in pixels whenever it moves.
 */
@Composable
fun QuestMap(
    path: QuestPath,
    minHeight: Dp,
    modifier: Modifier = Modifier,
    onAnchor: (Float) -> Unit = {},
    window: @Composable () -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    val palette = remember(scheme) {
        Palette(
            bg = scheme.background,
            surface = scheme.surfaceContainerLow,
            road = scheme.surfaceContainerHigh,
            border = scheme.outline,
            muted = scheme.onSurfaceVariant,
            text = scheme.onSurface,
            accent = scheme.primary,
            onAccent = scheme.onPrimary,
        )
    }
    val measurer = rememberTextMeasurer()
    val density = LocalDensity.current

    // Seconds since the map appeared, ticking every frame.
    val time by produceState(0f) {
        val start = withFrameNanos { it }
        while (true) withFrameNanos { value = (it - start) / 1_000_000_000f }
    }
    val current = path.current
    val progress by animateFloatAsState(current?.progress?.toFloat() ?: 0f, tween(600), label = "questProgress")
    val doneKickers = path.completed.map { stringResource(Res.string.quest_kicker, it.position) }
    val description = stringResource(Res.string.cd_quest_map, path.completed.size)

    BoxWithConstraints(modifier.fillMaxWidth()) {
        val narrow = maxWidth < Narrow
        val width = with(density) { maxWidth.toPx() }
        val layout = remember(path, width, minHeight) {
            with(density) {
                layoutQuestMap(
                    path, width, minHeight.toPx(), Top.toPx(), Bottom.toPx(), Spacing.toPx(),
                    narrow, NarrowCenter.toPx(), NarrowAmplitude.toPx(),
                )
            }
        }
        val stops = layout.stops
        val height = with(density) { layout.height.toDp() }
        val stars = remember(width, layout.height) {
            val rnd = Random(7)
            List(((width * layout.height) / with(density) { 90.dp.toPx() * 90.dp.toPx() }).toInt()) {
                Triple(Offset(rnd.nextFloat() * width, rnd.nextFloat() * layout.height), 0.6f + rnd.nextFloat() * 1.4f, rnd.nextFloat() * 6.28f)
            }
        }

        // Celebrate a finished quest where it now stands: the stop right after the previously finished ones.
        var seenCompleted by remember { mutableIntStateOf(-1) }
        var burst by remember { mutableStateOf<Burst?>(null) }
        LaunchedEffect(path.completed.size) {
            if (seenCompleted >= 0 && path.completed.size > seenCompleted) {
                stops.getOrNull(seenCompleted)?.let { burst = Burst(Offset(it.x, it.y), time) }
            }
            seenCompleted = path.completed.size
        }
        val anchor = stops.anchor()
        LaunchedEffect(anchor?.y) { anchor?.let { onAnchor(it.y) } }

        Canvas(Modifier.fillMaxWidth().height(height).semantics { contentDescription = description }) {
            drawRect(palette.bg)
            stars.forEach { (at, r, phase) ->
                drawCircle(palette.muted, r * density.density, at, alpha = 0.12f + 0.12f * sin(time * 1.3f + phase))
            }
            stops.firstOrNull { it.kind == StopKind.Current }?.let { s ->
                val r = 150.dp.toPx()
                drawCircle(
                    Brush.radialGradient(listOf(palette.accent.copy(alpha = 0.22f), Color.Transparent), Offset(s.x, s.y), r),
                    r,
                    Offset(s.x, s.y),
                )
            }
            drawRoad(stops, palette, time)
            var done = 0
            stops.forEach { s ->
                when (s.kind) {
                    StopKind.Done -> drawDone(s, palette, measurer, doneKickers.getOrElse(done++) { "" })
                    StopKind.Current -> drawCurrent(s, palette, measurer, progress / (current?.target ?: 1), time)
                    StopKind.Fog -> Unit
                }
            }
            drawFog(stops, palette, time)
            stops.filter { it.kind == StopKind.Fog }.forEachIndexed { i, s -> drawUnknown(s, palette, measurer, i) }
            burst?.let { drawConfetti(it, time, palette.accent) }
        }

        // The quest window beside its stop, on the side with room, with a small pointer towards the stop.
        if (anchor != null) {
            val right = narrow || anchor.x < width / 2
            val gap = with(density) { PopoverGap.toPx() }
            val room = with(density) { (if (right) width - anchor.x - gap else anchor.x - gap).toDp() - 16.dp }
            val windowWidth = room.coerceIn(200.dp, 340.dp)
            var windowHeight by remember { mutableIntStateOf(0) }
            val left = if (right) anchor.x + gap else anchor.x - gap - with(density) { windowWidth.toPx() }
            Box(
                Modifier
                    .offset { IntOffset(left.roundToInt(), (anchor.y - windowHeight / 2f).roundToInt()) }
                    .width(windowWidth)
                    .onSizeChanged { windowHeight = it.height },
            ) {
                Box(
                    Modifier
                        .align(if (right) Alignment.CenterStart else Alignment.CenterEnd)
                        .offset(x = if (right) (-7).dp else 7.dp)
                        .size(14.dp)
                        .rotate(45f)
                        .background(MaterialTheme.colorScheme.outline),
                )
                window()
            }
        }
    }
}

// ---- drawing ----

private fun roadPath(stops: List<MapStop>, from: Int, to: Int): Path = Path().apply {
    moveTo(stops[from].x, stops[from].y)
    for (i in from + 1..to) {
        val a = stops[i - 1]
        val b = stops[i]
        val dy = (b.y - a.y) / 2
        cubicTo(a.x, a.y + dy, b.x, b.y - dy, b.x, b.y)
    }
}

private fun DrawScope.drawRoad(stops: List<MapStop>, p: Palette, time: Float) {
    val last = stops.lastIndex
    // A short lead-in from the bottom edge to the first stop.
    val leadIn = Path().apply {
        moveTo(stops[0].x, size.height + 20.dp.toPx())
        lineTo(stops[0].x, stops[0].y)
    }
    drawPath(leadIn, p.border, style = Stroke(26.dp.toPx()))
    drawPath(leadIn, p.road, style = Stroke(20.dp.toPx()))
    val whole = roadPath(stops, 0, last)
    drawPath(whole, p.border, style = Stroke(26.dp.toPx(), cap = StrokeCap.Round))
    drawPath(whole, p.road, style = Stroke(20.dp.toPx(), cap = StrokeCap.Round))

    // Travelled part in gold, up to the current quest (or the last finished one).
    val reached = stops.indexOfFirst { it.kind != StopKind.Done }
    val upto = if (stops.getOrNull(reached)?.kind == StopKind.Current) reached else reached - 1
    if (upto > 0) drawPath(roadPath(stops, 0, upto), Gold, style = Stroke(6.dp.toPx(), cap = StrokeCap.Round))

    // Road ahead: marching dots.
    if (upto < last) {
        drawPath(
            roadPath(stops, max(upto, 0), last),
            p.muted,
            style = Stroke(
                5.dp.toPx(),
                cap = StrokeCap.Round,
                pathEffect = PathEffect.dashPathEffect(floatArrayOf(1.dp.toPx(), 15.dp.toPx()), time * 18.dp.toPx()),
            ),
        )
    }
}

private fun DrawScope.drawDone(s: MapStop, p: Palette, measurer: TextMeasurer, kicker: String) {
    val r = 24.dp.toPx()
    val c = Offset(s.x, s.y)
    drawCircle(Color.Black.copy(alpha = 0.25f), r, c + Offset(0f, 3.dp.toPx()))
    drawCircle(Brush.verticalGradient(listOf(GoldLight, GoldDark), s.y - r, s.y + r), r, c)
    drawCircle(Color(0xFFFFF3C4), r - 5.dp.toPx(), c, style = Stroke(2.dp.toPx()))
    val check = Path().apply {
        moveTo(s.x - 8.dp.toPx(), s.y + 1.dp.toPx())
        lineTo(s.x - 2.5f.dp.toPx(), s.y + 6.5f.dp.toPx())
        lineTo(s.x + 9.dp.toPx(), s.y - 6.dp.toPx())
    }
    drawPath(check, Color.White, style = Stroke(4.dp.toPx(), cap = StrokeCap.Round))
    caption(s, r + 12.dp.toPx(), kicker, s.title, p.muted, p.muted, measurer)
}

private fun DrawScope.drawCurrent(s: MapStop, p: Palette, measurer: TextMeasurer, share: Float, time: Float) {
    val r = 30.dp.toPx()
    val c = Offset(s.x, s.y)
    val pulse = (time * 0.8f) % 1f

    drawCircle(p.accent, r + 12.dp.toPx() + pulse * 24.dp.toPx(), c, alpha = 1 - pulse, style = Stroke(3.dp.toPx()))

    val ringR = r + 9.dp.toPx()
    val ring = Stroke(7.dp.toPx(), cap = StrokeCap.Round)
    drawCircle(p.border, ringR, c, style = ring)
    if (share > 0f) {
        drawArc(Gold, -90f, 360f * share.coerceAtMost(1f), false, c - Offset(ringR, ringR), Size(ringR * 2, ringR * 2), style = ring)
    }

    drawCircle(p.accent.copy(alpha = 0.35f), r + 4.dp.toPx(), c)
    drawCircle(p.accent, r, c)
    val number = measurer.measure(s.position.toString(), TextStyle(color = p.onAccent, fontSize = 22.sp, fontWeight = FontWeight.ExtraBold))
    drawText(number, topLeft = c - Offset(number.size.width / 2f, number.size.height / 2f))

    // A little bobbing flag above the stop.
    val bob = sin(time * 3f) * 3.dp.toPx()
    val fy = s.y - ringR - 12.dp.toPx() + bob
    drawLine(p.text, Offset(s.x, fy + 10.dp.toPx()), Offset(s.x, fy - 14.dp.toPx()), 2.dp.toPx())
    drawPath(
        Path().apply {
            moveTo(s.x, fy - 14.dp.toPx())
            lineTo(s.x + 15.dp.toPx(), fy - 9.dp.toPx())
            lineTo(s.x, fy - 4.dp.toPx())
            close()
        },
        Gold,
    )
}

private fun DrawScope.drawUnknown(s: MapStop, p: Palette, measurer: TextMeasurer, index: Int) {
    val alpha = if (index == 0) 0.55f else 0.25f
    val r = 22.dp.toPx()
    val c = Offset(s.x, s.y)
    drawCircle(p.surface, r, c, alpha = alpha)
    drawCircle(
        p.muted,
        r,
        c,
        alpha = alpha,
        style = Stroke(2.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 5.dp.toPx()))),
    )
    if (index != 0) return
    val q = measurer.measure("?", TextStyle(color = p.muted.copy(alpha = alpha), fontSize = 18.sp, fontWeight = FontWeight.Bold))
    drawText(q, topLeft = c - Offset(q.size.width / 2f, q.size.height / 2f))
    // A padlock badge under the first unknown stop, clear of the quest window beside it.
    val ly = s.y + 32.dp.toPx()
    val shackle = 5.dp.toPx()
    drawArc(
        p.muted,
        180f,
        180f,
        false,
        Offset(s.x - shackle, ly - 4.dp.toPx() - shackle),
        Size(shackle * 2, shackle * 2),
        alpha = alpha,
        style = Stroke(2.dp.toPx()),
    )
    drawRect(p.muted, Offset(s.x - 7.dp.toPx(), ly - 4.dp.toPx()), Size(14.dp.toPx(), 10.dp.toPx()), alpha = alpha)
}

/** Fog thickens from just past the current quest up to the top edge, with slow drifting puffs. */
private fun DrawScope.drawFog(stops: List<MapStop>, p: Palette, time: Float) {
    val first = stops.firstOrNull { it.kind == StopKind.Fog } ?: return
    val bottom = first.y + Spacing.toPx() * 0.55f
    drawRect(
        Brush.verticalGradient(0f to p.bg, 0.65f to p.bg, 1f to Color.Transparent, startY = 0f, endY = bottom),
        Offset.Zero,
        Size(size.width, bottom),
        alpha = 0.85f,
    )
    val span = size.width + 240.dp.toPx()
    for (i in 0 until 6) {
        val drift = time * (8 + i * 2) * density
        val x = ((i * 173 * density + drift) % span) - 120.dp.toPx()
        val y = bottom - 50.dp.toPx() - (i * 97 * density) % max(bottom - 40.dp.toPx(), 1f)
        val r = (80 + (i % 3) * 26).dp.toPx()
        drawCircle(Brush.radialGradient(listOf(p.surface, Color.Transparent), Offset(x, y), r), r, Offset(x, y), alpha = 0.6f)
    }
}

/** Kicker and title beside a stop, on the side with more room, cut with an ellipsis to fit. */
private fun DrawScope.caption(
    s: MapStop,
    gap: Float,
    kicker: String,
    title: String,
    kickerColor: Color,
    titleColor: Color,
    measurer: TextMeasurer,
) {
    val right = s.x < size.width / 2
    val x = if (right) s.x + gap else s.x - gap
    val room = (if (right) size.width - x else x) - 12.dp.toPx()
    if (room <= 0f) return
    val constraints = Constraints(maxWidth = room.toInt())
    val k = measurer.measure(
        kicker.uppercase(),
        TextStyle(color = kickerColor, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 0.5.sp),
        overflow = TextOverflow.Ellipsis,
        maxLines = 1,
        constraints = constraints,
    )
    val t = measurer.measure(
        title,
        TextStyle(color = titleColor, fontSize = 15.sp, fontWeight = FontWeight.Bold),
        overflow = TextOverflow.Ellipsis,
        maxLines = 1,
        constraints = constraints,
    )
    drawText(k, topLeft = Offset(if (right) x else x - k.size.width, s.y - k.size.height - 1.dp.toPx()))
    drawText(t, topLeft = Offset(if (right) x else x - t.size.width, s.y + 1.dp.toPx()))
}

/** Confetti computed from the burst's age, so nothing needs to be stored per frame. */
private fun DrawScope.drawConfetti(burst: Burst, time: Float, accent: Color) {
    val frames = (time - burst.start) * 60f
    val life = 1f - frames * 0.012f
    if (life <= 0f) return
    val rnd = Random(42)
    val colors = ConfettiColors + accent
    repeat(90) { i ->
        val angle = rnd.nextFloat() * 2 * PI.toFloat()
        val speed = (2f + rnd.nextFloat() * 6f) * density / 1.5f
        val spin = (rnd.nextFloat() - 0.5f) * 0.3f
        val x = burst.origin.x + cos(angle) * speed * frames
        val y = burst.origin.y + (sin(angle) * speed - 3f * density / 1.5f) * frames + 0.075f * density / 1.5f * frames * frames
        rotate(degrees = (rnd.nextFloat() * 180f + spin * frames * 57.3f), pivot = Offset(x, y)) {
            drawRect(
                colors[i % colors.size],
                Offset(x - 4.dp.toPx(), y - 2.dp.toPx()),
                Size(8.dp.toPx(), 4.dp.toPx()),
                alpha = life.coerceIn(0f, 1f),
            )
        }
    }
}
