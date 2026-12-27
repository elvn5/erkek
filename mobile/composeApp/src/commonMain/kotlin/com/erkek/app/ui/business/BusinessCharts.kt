package com.erkek.app.ui.business

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.erkek.app.data.Niche
import com.erkek.app.resources.Res
import com.erkek.app.resources.business_bets
import com.erkek.app.resources.business_break_even
import com.erkek.app.resources.business_costs
import com.erkek.app.resources.business_leads
import com.erkek.app.resources.business_needed
import com.erkek.app.resources.business_no_bet
import com.erkek.app.resources.business_profit
import com.erkek.app.resources.business_revenue
import com.erkek.app.resources.business_sales
import com.erkek.app.resources.business_sales_month
import com.erkek.app.resources.business_sales_month_n
import com.erkek.app.ui.quests.QuestGold
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.random.Random
import org.jetbrains.compose.resources.stringResource

/** Money that comes in, goes out, and what is left: told apart by colour-blind eyes on both themes. */
internal val Income = Color(0xFF0CA678)
internal val Outcome = Color(0xFFE8590C)
internal val ProfitLine = Color(0xFF2A78D6)
private val GoldLight = Color(0xFFFFD75E)
private val GoldDark = Color(0xFFC98A00)
private val GoldInk = Color(0xFF3D2B00)

/** Draws text by the point it is aligned to: [align] 0 starts there, 0.5 is centred, 1 ends there. */
private class Pen(val scope: DrawScope, val measurer: TextMeasurer, val colors: ColorScheme) {
    fun measure(text: String, size: Int = 11, bold: Boolean = false, width: Float = Float.POSITIVE_INFINITY): TextLayoutResult = measurer.measure(
        text, TextStyle(fontSize = size.sp, fontWeight = if (bold) FontWeight.Bold else FontWeight.Normal),
        overflow = TextOverflow.Ellipsis, maxLines = 1, softWrap = false,
        constraints = if (width.isFinite()) Constraints(maxWidth = max(width, 1f).toInt()) else Constraints(),
    )

    fun put(layout: TextLayoutResult, x: Float, y: Float, align: Float = 0f, color: Color = colors.onSurfaceVariant) =
        scope.drawText(layout, color, Offset(x - layout.size.width * align, y - layout.size.height / 2f))

    fun text(text: String, x: Float, y: Float, align: Float = 0f, size: Int = 11, bold: Boolean = false, color: Color = colors.onSurfaceVariant) =
        put(measure(text, size, bold), x, y, align, color)

    class Line(val label: String, val value: String, val color: Color? = null)

    /** A box of lines beside a point, kept inside the canvas. */
    fun tooltip(x: Float, y: Float, title: String, lines: List<Line>) = with(scope) {
        val head = measure(title, 12, bold = true)
        val rows = lines.map { Triple(measure(it.label, 12), measure(it.value, 12, bold = true), it.color) }
        val gap = 14.dp.toPx()
        val w = max(head.size.width.toFloat(), rows.maxOf { it.first.size.width + it.second.size.width + gap * 2 }) + 24.dp.toPx()
        val row = 19.dp.toPx()
        val h = row * (rows.size + 1) + 14.dp.toPx()
        val left = (if (x + gap + w > size.width) x - gap - w else x + gap).coerceIn(0f, max(size.width - w, 0f))
        val top = (y - h / 2).coerceIn(0f, max(size.height - h, 0f))
        val corner = CornerRadius(10.dp.toPx())
        drawRoundRect(colors.surface, Offset(left, top), Size(w, h), corner)
        drawRoundRect(colors.outline, Offset(left, top), Size(w, h), corner, style = Stroke(1.dp.toPx()))
        val inner = 12.dp.toPx()
        put(head, left + inner, top + 16.dp.toPx(), color = colors.onSurface)
        rows.forEachIndexed { i, (label, value, color) ->
            val ly = top + 16.dp.toPx() + row * (i + 1)
            if (color != null) drawCircle(color, 4.dp.toPx(), Offset(left + inner + 4.dp.toPx(), ly))
            put(label, left + inner + if (color != null) gap else 0f, ly)
            put(value, left + w - inner, ly, align = 1f, color = colors.onSurface)
        }
    }
}

/** Revenue and costs against the sales of a month. Dragging changes the sales; the gap between the lines is the profit. */
@Composable
internal fun BreakEvenChart(plan: Niche, numbers: Numbers, onSales: (Int) -> Unit, modifier: Modifier = Modifier) {
    val colors = MaterialTheme.colorScheme
    val measurer = rememberTextMeasurer()
    var dragging by remember { mutableStateOf(false) }
    val breakEven = plan.forecast().breakEven
    // The right edge stands still under the finger.
    var scale by remember { mutableDoubleStateOf(10.0) }
    val wanted = remember(plan.sales, breakEven) {
        val most = maxOf(plan.sales.toDouble(), min(breakEven ?: 0.0, MAX_COUNT), 5.0) * 1.6
        val step = niceStep(most, 5)
        min(ceil(most / step) * step, MAX_COUNT)
    }
    LaunchedEffect(wanted, dragging) { if (!dragging) scale = wanted }

    // What is drawn follows the plan smoothly.
    @Composable
    fun eased(target: Double, at: Boolean = false): Float = animateFloatAsState(target.toFloat(), tween(if (at) 0 else 350)).value
    val price = eased(plan.price)
    val unit = eased(plan.unitCost + plan.customerCost)
    val fixed = eased(plan.fixedCosts)
    val sales = eased(plan.sales.toDouble(), at = dragging)
    val right = eased(scale)
    val pulse by produceState(0f) { while (true) withFrameNanos { value = (it % 2_000_000_000L) / 2_000_000_000f } }

    val change by rememberUpdatedState(onSales)
    val description = stringResource(Res.string.business_needed)
    val revenueText = stringResource(Res.string.business_revenue)
    val costsText = stringResource(Res.string.business_costs)
    val profitText = stringResource(Res.string.business_profit)
    val salesText = stringResource(Res.string.business_sales_month)
    val evenText = breakEven?.let { stringResource(Res.string.business_break_even, numbers.money(it)) }
    val salesTitle = stringResource(Res.string.business_sales_month_n, numbers.count(plan.sales))

    Canvas(
        modifier.fillMaxWidth().height(260.dp).semantics { contentDescription = description }
            .pointerInput(Unit) {
                fun set(x: Float) {
                    val left = ChartLeft.toPx()
                    val share = ((x - left) / (size.width - left - ChartRight.toPx())).coerceIn(0f, 1f)
                    change((share * scale).roundToInt())
                }
                detectHorizontalDragGestures(
                    onDragStart = { dragging = true; set(it.x) },
                    onDragEnd = { dragging = false },
                    onDragCancel = { dragging = false },
                ) { e, _ -> e.consume(); set(e.position.x) }
            },
    ) {
        val pen = Pen(this, measurer, colors)
        val left = ChartLeft.toPx()
        val edge = size.width - ChartRight.toPx()
        val base = size.height - 34.dp.toPx()
        val ceiling = 30.dp.toPx()
        val top = maxOf(price * right, fixed + unit * right, 1f) * 1.05f
        fun x(s: Float) = left + s / right * (edge - left)
        fun y(sum: Float) = base - sum / top * (base - ceiling)
        fun costs(s: Float) = fixed + unit * s

        val stepY = niceStep(top.toDouble(), 6)
        for (i in 0..floor(top / stepY).toInt()) {
            val v = (i * stepY).toFloat()
            drawLine(colors.outlineVariant, Offset(left, y(v)), Offset(edge, y(v)), 1.dp.toPx())
            pen.text(numbers.short(i * stepY), left - 8.dp.toPx(), y(v), align = 1f)
        }
        val stepX = niceStep(right.toDouble(), 4)
        for (i in 0..floor(right / stepX + 1e-3).toInt()) {
            val at = x((i * stepX).toFloat())
            val last = at > edge - 20.dp.toPx()
            pen.text(numbers.short(i * stepX), if (last) size.width else at, base + 16.dp.toPx(), align = if (last) 1f else 0.5f)
        }

        // Between the lines: the loss before they cross, the profit after.
        val cross = if (price > unit) fixed / (price - unit) else Float.POSITIVE_INFINITY
        fun gap(from: Float, to: Float, color: Color) {
            if (to <= from) return
            drawPath(
                Path().apply {
                    moveTo(x(from), y(price * from))
                    lineTo(x(to), y(price * to))
                    lineTo(x(to), y(costs(to)))
                    lineTo(x(from), y(costs(from)))
                    close()
                },
                color.copy(alpha = 0.15f),
            )
        }
        gap(0f, min(cross, right), Outcome)
        gap(min(cross, right), right, Income)
        val line = 2.5.dp.toPx()
        drawLine(Outcome, Offset(x(0f), y(costs(0f))), Offset(x(right), y(costs(right))), line, StrokeCap.Round)
        drawLine(Income, Offset(x(0f), y(0f)), Offset(x(right), y(price * right)), line, StrokeCap.Round)

        var legend = 0f
        val legendY = 10.dp.toPx()
        for ((text, color) in listOf(revenueText to Income, costsText to Outcome)) {
            drawCircle(color, 4.dp.toPx(), Offset(legend + 4.dp.toPx(), legendY))
            val name = pen.measure(text, 12)
            pen.put(name, legend + 12.dp.toPx(), legendY)
            legend += name.size.width + 26.dp.toPx()
        }

        fun dot(at: Offset, color: Color, r: Float) {
            drawCircle(colors.surfaceContainerLow, r + 2.dp.toPx(), at)
            drawCircle(color, r, at)
        }
        if (cross <= right) {
            val at = Offset(x(cross), y(price * cross))
            drawCircle(colors.onSurface.copy(alpha = 0.5f * (1 - pulse)), (5 + pulse * 14).dp.toPx(), at, style = Stroke(1.5.dp.toPx()))
            dot(at, colors.onSurface, 5.dp.toPx())
            evenText?.let { pen.text(it, size.width, legendY, align = 1f, size = 12, bold = true, color = colors.onSurface) }
        }

        // The plan itself, with the handle to drag.
        val px = x(min(sales, right))
        drawLine(
            colors.primary, Offset(px, ceiling), Offset(px, base), 2.dp.toPx(),
            pathEffect = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 4.dp.toPx())),
        )
        dot(Offset(px, y(price * sales)), Income, 6.dp.toPx())
        dot(Offset(px, y(costs(sales))), Outcome, 6.dp.toPx())
        drawRoundRect(colors.primary, Offset(px - 14.dp.toPx(), base - 10.dp.toPx()), Size(28.dp.toPx(), 20.dp.toPx()), CornerRadius(10.dp.toPx()))
        for (d in -1..1) {
            val lx = px + d * 4.dp.toPx()
            drawLine(colors.onPrimary, Offset(lx, base - 4.dp.toPx()), Offset(lx, base + 4.dp.toPx()), 1.5.dp.toPx())
        }
        pen.text(salesText, size.width, size.height - 6.dp.toPx(), align = 1f)
        if (dragging) {
            val f = plan.forecast()
            pen.tooltip(
                px, (y(price * sales) + y(costs(sales))) / 2, salesTitle,
                listOf(
                    Pen.Line(revenueText, numbers.money(f.revenue), Income),
                    Pen.Line(costsText, numbers.money(f.costs), Outcome),
                    Pen.Line(profitText, numbers.money(f.profit)),
                ),
            )
        }
    }
}

private val ChartLeft = 58.dp
private val ChartRight = 12.dp

/** [up] and [down] are drawn from zero, [line] is a point of the line over them. */
internal data class ChartColumn(val label: String, val title: String, val up: Double, val down: Double, val line: Double? = null)

/** What the parts of a column are called in the box with its values. */
internal class ColumnNames(val up: String, val down: String, val line: String)

/** Columns up and down from zero. A tap shows the values and picks the column. Without [names] a column is one value, [total]. */
@Composable
internal fun ColumnsChart(
    columns: List<ChartColumn>,
    numbers: Numbers,
    total: String,
    modifier: Modifier = Modifier,
    names: ColumnNames? = null,
    /** A column to mark, and what its flag says. */
    flag: Pair<Int, String>? = null,
    onPick: (Int) -> Unit = {},
) {
    val colors = MaterialTheme.colorScheme
    val measurer = rememberTextMeasurer()
    var pointed by remember(columns.size) { mutableStateOf<Int?>(null) }
    val pick by rememberUpdatedState(onPick)
    // From the columns as they are drawn to the new ones.
    val shift = remember { Animatable(1f) }
    val drawn = remember { arrayOf(emptyList<ChartColumn>(), emptyList()) }
    fun now(): List<ChartColumn> {
        val (from, to) = drawn
        val t = shift.value
        fun mix(a: Double?, b: Double) = (a ?: 0.0).let { it + (b - it) * t }
        return to.mapIndexed { i, c ->
            val old = from.getOrNull(i)?.takeIf { from.size == to.size }
            c.copy(up = mix(old?.up, c.up), down = mix(old?.down, c.down), line = c.line?.let { mix(old?.line, it) })
        }
    }
    LaunchedEffect(columns) {
        val before = now()
        shift.snapTo(0f)
        drawn[0] = before
        drawn[1] = columns
        shift.animateTo(1f, tween(450))
    }

    Canvas(
        modifier.fillMaxWidth().height(230.dp).semantics { contentDescription = total }.pointerInput(columns.size) {
            fun at(x: Float): Int? {
                val left = ChartLeft.toPx()
                return floor((x - left) / (size.width - left - ChartRight.toPx()) * columns.size).toInt().takeIf { it in columns.indices }
            }
            detectTapGestures { p ->
                val i = at(p.x)
                pointed = if (i == pointed) null else i
                i?.let { pick(it) }
            }
        }.pointerInput(columns.size) {
            detectHorizontalDragGestures { e, _ ->
                e.consume()
                val left = ChartLeft.toPx()
                pointed = floor((e.position.x - left) / (size.width - left - ChartRight.toPx()) * columns.size).toInt().coerceIn(columns.indices)
            }
        },
    ) {
        val shown = now()
        if (shown.isEmpty()) return@Canvas
        val pen = Pen(this, measurer, colors)
        val left = ChartLeft.toPx()
        val edge = size.width - ChartRight.toPx()
        val ceiling = 14.dp.toPx()
        val base = size.height - 26.dp.toPx()
        val high = max(1.0, shown.maxOf { max(it.up, it.line ?: 0.0) })
        val low = min(0.0, shown.minOf { min(-it.down, it.line ?: 0.0) })
        val pad = (high - low) * 0.06
        val top = high + pad
        val bottom = if (low < 0) low - pad else 0.0
        fun y(v: Double) = base - ((v - bottom) / (top - bottom)).toFloat() * (base - ceiling)
        val slot = (edge - left) / shown.size
        fun x(i: Int) = left + slot * (i + 0.5f)

        pointed?.let {
            drawRoundRect(colors.outlineVariant.copy(alpha = 0.7f), Offset(left + slot * it, ceiling), Size(slot, base - ceiling), CornerRadius(6.dp.toPx()))
        }
        val step = niceStep(top - bottom, 6)
        for (i in ceil(bottom / step).toInt()..floor(top / step).toInt()) {
            val v = i * step
            drawLine(if (i == 0) colors.outline else colors.outlineVariant, Offset(left, y(v)), Offset(edge, y(v)), 1.dp.toPx())
            pen.text(numbers.short(v), left - 8.dp.toPx(), y(v), align = 1f)
        }

        val w = (slot - 2.dp.toPx()).coerceIn(2f, 24.dp.toPx())
        fun column(i: Int, v: Double, color: Color) {
            val h = abs(y(v) - y(0.0))
            if (h < 0.5f) return
            val r = CornerRadius(minOf(4.dp.toPx(), w / 2, h))
            val none = CornerRadius.Zero
            val rect = Rect(Offset(x(i) - w / 2, min(y(v), y(0.0))), Size(w, h))
            val shape = if (v > 0) RoundRect(rect, r, r, none, none) else RoundRect(rect, none, none, r, r)
            drawPath(Path().apply { addRoundRect(shape) }, color)
        }
        shown.forEachIndexed { i, c ->
            column(i, c.up, Income)
            column(i, -c.down, Outcome)
        }
        if (names != null) {
            val path = Path()
            shown.forEachIndexed { i, c -> y(c.line ?: 0.0).let { if (i == 0) path.moveTo(x(i), it) else path.lineTo(x(i), it) } }
            // An edge of the surface keeps the line apart from the columns.
            drawPath(path, colors.surfaceContainerLow, style = Stroke(6.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
            drawPath(path, ProfitLine, style = Stroke(2.5.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
        }

        val labels = shown.map { pen.measure(it.label) }
        val every = ceil((labels.maxOf { it.size.width } + 8.dp.toPx()) / slot).toInt()
        labels.forEachIndexed { i, label ->
            if ((labels.size - 1 - i) % every == 0) pen.put(label, min(x(i), size.width - label.size.width / 2f), size.height - 9.dp.toPx(), align = 0.5f)
        }

        flag?.takeIf { it.first in shown.indices }?.let { (at, text) ->
            val label = pen.measure(text, 12, bold = true)
            val fw = label.size.width + 20.dp.toPx()
            val fh = 24.dp.toPx()
            val fl = (x(at) - fw / 2).coerceIn(left, max(edge - fw, left))
            drawLine(colors.onSurface, Offset(x(at), fh), Offset(x(at), y(0.0)), 1.5.dp.toPx())
            drawRoundRect(colors.onSurface, Offset(fl, 0f), Size(fw, fh), CornerRadius(fh / 2))
            pen.put(label, fl + fw / 2, fh / 2, align = 0.5f, color = colors.surface)
        }

        pointed?.let { i ->
            val c = columns.getOrNull(i) ?: return@let
            val lines = if (names == null) {
                listOf(Pen.Line(total, numbers.money(c.up - c.down), if (c.up > 0) Income else Outcome))
            } else {
                listOf(
                    Pen.Line(names.up, numbers.money(c.up), Income),
                    Pen.Line(names.down, numbers.money(c.down), Outcome),
                    Pen.Line(names.line, numbers.money(c.line ?: 0.0), ProfitLine),
                )
            }
            pen.tooltip(x(i), size.height / 2, c.title, lines)
        }
    }
}

private class Bubble(var niche: Niche, var x: Float, var y: Float) {
    var vx = 0f
    var vy = 0f
    var r = 0f
    /** The share of the start that the stake covers, as drawn. */
    var covered = 0f
    var profitable = false
}

private class Coin(var x: Float, var y: Float, var vy: Float, var spin: Float, val to: String) {
    var vx = 0f
}

/** The coins and their physics, in pixels of a field [width] by [height]. */
private class Field(val density: Float) {
    var width = 0f
    var height = 0f
    var bubbles = emptyList<Bubble>()
    var coins = emptyList<Coin>()
    var held: Bubble? = null
    private var time = 0f
    private var known = false

    fun sync(niches: List<Niche>) {
        if (width == 0f || niches == bubbles.map { it.niche }) return
        val before = bubbles.associateBy { it.niche.id }
        bubbles = niches.mapIndexed { i, niche ->
            val old = before[niche.id]
            if (known && niche.stake > (old?.niche?.stake ?: 0.0)) rain(niche.id)
            // A new one drops in from above; the first ones lie around the middle.
            val bubble = old ?: Bubble(
                niche, width / 2 + cos(i * 2.4f) * 90 * density,
                if (known) -40 * density else height / 2 + sin(i * 2.4f) * 70 * density,
            )
            bubble.also { it.niche = niche; it.profitable = niche.forecast().profit > 0 }
        }
        known = true
    }

    private fun rain(to: String) {
        coins = coins + List(16) {
            Coin(Random.nextFloat() * width, -(10 + Random.nextFloat() * 160) * density, (60 + Random.nextFloat() * 80) * density, Random.nextFloat() * 6, to)
        }
    }

    fun step(dt: Float) {
        time += dt
        measure(dt)
        for (b in bubbles) {
            if (b === held) continue
            b.vx += ((width / 2 - b.x) * 1.6f + sin(time * 0.9f + b.r) * 7 * density) * dt
            b.vy += ((height / 2 - b.y) * 2.6f + cos(time * 0.7f + b.r) * 7 * density) * dt
            val slow = exp(-dt * 1.8f)
            b.vx *= slow
            b.vy *= slow
            b.x += b.vx * dt
            b.y += b.vy * dt
        }
        for (i in bubbles.indices) for (j in i + 1..bubbles.lastIndex) collide(bubbles[i], bubbles[j])
        for (b in bubbles) {
            val m = b.r + 6 * density
            val x = b.x.coerceIn(min(m, width / 2), max(width - m, width / 2))
            val y = min(b.y, height - m)
            if (x != b.x) b.vx *= -0.5f
            if (y != b.y) b.vy *= -0.5f
            b.x = x
            // The top is open for those that drop in.
            b.y = if (y < m && b.vy < 0) m else y
        }
        coins = coins.filter { c ->
            val b = bubbles.find { it.niche.id == c.to } ?: return@filter false
            c.vx = (c.vx + (b.x - c.x) * 9 * dt) * exp(-dt * 2)
            c.vy += (380 * density + (b.y - c.y) * 3) * dt
            c.x += c.vx * dt
            c.y += c.vy * dt
            c.spin += dt * 9
            c.y < height && hypot(b.x - c.x, b.y - c.y) > b.r * 0.7f
        }
    }

    /** Areas follow the stakes, and all of them together fill a part of the field. */
    private fun measure(dt: Float) {
        val all = bubbles.sumOf { it.niche.stake }
        val least = 24 * density
        val most = min(width, height) * 0.36f
        val empty = bubbles.count { it.niche.stake == 0.0 }
        val room = max(width * height * 0.36f - empty * PI.toFloat() * least * least, 0f)
        val follow = 1 - exp(-dt * 11)
        for (b in bubbles) {
            val share = if (all > 0) (b.niche.stake / all).toFloat() else 0f
            b.r += (sqrt(room * share / PI.toFloat()).coerceIn(least, max(most, least)) - b.r) * follow
            val covered = if (b.niche.startup > 0) min(b.niche.stake / b.niche.startup, 1.0).toFloat() else if (b.niche.stake > 0) 1f else 0f
            b.covered += (covered - b.covered) * follow
        }
    }

    private fun collide(a: Bubble, b: Bubble) {
        val dx = if (b.x == a.x) 0.01f else b.x - a.x
        val dy = b.y - a.y
        val distance = hypot(dx, dy)
        val overlap = a.r + b.r + 8 * density - distance
        if (overlap <= 0) return
        val nx = dx / distance
        val ny = dy / distance
        val share = b.r * b.r / max(a.r * a.r + b.r * b.r, 1f)
        a.x -= nx * overlap * share
        a.y -= ny * overlap * share
        b.x += nx * overlap * (1 - share)
        b.y += ny * overlap * (1 - share)
        val hit = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny
        if (hit >= 0) return
        a.vx += nx * hit * share * 1.5f
        a.vy += ny * hit * share * 1.5f
        b.vx -= nx * hit * (1 - share) * 1.5f
        b.vy -= ny * hit * (1 - share) * 1.5f
    }
}

/**
 * The niches as coins that push each other about: the bigger the stake, the bigger the coin, and a niche without a stake
 * is empty. The ring shows how much of the start is covered, green for a plan with a profit and orange without. A tap picks
 * a niche, dragging throws it, and a raised stake rains coins into it.
 */
@Composable
internal fun BetField(niches: List<Niche>, selected: String?, numbers: Numbers, onPick: (String) -> Unit, modifier: Modifier = Modifier) {
    val colors = MaterialTheme.colorScheme
    val measurer = rememberTextMeasurer()
    val density = LocalDensity.current.density
    val field = remember(density) { Field(density) }
    val pick by rememberUpdatedState(onPick)
    val all by rememberUpdatedState(niches)
    var frame by remember { mutableLongStateOf(0L) }
    LaunchedEffect(field) {
        var last = withFrameNanos { it }
        while (true) withFrameNanos {
            field.sync(all)
            field.step(((it - last) / 1e9f).coerceIn(0f, 0.05f))
            last = it
            frame = it
        }
    }
    val description = stringResource(Res.string.business_bets)
    val noBet = stringResource(Res.string.business_no_bet)
    Canvas(
        modifier.fillMaxWidth().height(300.dp).clipToBounds().semantics { contentDescription = description }.pointerInput(field) {
            awaitEachGesture {
                val down = awaitFirstDown()
                val at = down.position
                val bubble = field.bubbles.find { hypot(it.x - at.x, it.y - at.y) <= it.r + 4.dp.toPx() } ?: return@awaitEachGesture
                // Taken from the page, which would scroll.
                down.consume()
                var far = false
                try {
                    while (true) {
                        val change = awaitPointerEvent().changes.find { it.id == down.id } ?: break
                        if (!change.pressed) {
                            if (!far) pick(bubble.niche.id)
                            break
                        }
                        val p = change.position
                        if (hypot(p.x - at.x, p.y - at.y) > viewConfiguration.touchSlop) far = true
                        if (far && change.positionChanged()) {
                            field.held = bubble
                            // Thrown with the speed of the hand.
                            bubble.vx = (p.x - bubble.x) * 12
                            bubble.vy = (p.y - bubble.y) * 12
                            bubble.x = p.x
                            bubble.y = p.y
                        }
                        change.consume()
                    }
                } finally {
                    field.held = null
                }
            }
        },
    ) {
        // Read, so that every step is drawn.
        frame
        field.width = size.width
        field.height = size.height
        val pen = Pen(this, measurer, colors)
        drawRect(Brush.radialGradient(listOf(colors.onSurface.copy(alpha = 0.09f), Color.Transparent), center, size.width * 0.6f))
        for (b in field.bubbles) {
            val at = Offset(b.x, b.y)
            val inner = max(b.r - 5.dp.toPx(), 1f)
            val bet = b.niche.stake > 0
            if (b.niche.id == selected) drawCircle(colors.primary.copy(alpha = 0.35f), b.r + 7.dp.toPx(), at)
            if (bet) {
                val light = Offset(b.x - b.r * 0.35f, b.y - b.r * 0.4f)
                drawCircle(Brush.radialGradient(0f to GoldLight, 0.55f to QuestGold, 1f to GoldDark, center = light, radius = max(b.r * 1.5f, 1f)), inner, at)
            } else {
                drawCircle(colors.surfaceContainerLow, inner, at)
            }
            val ring = 4.dp.toPx()
            val dashes = PathEffect.dashPathEffect(floatArrayOf(5.dp.toPx(), 5.dp.toPx())).takeUnless { bet }
            drawCircle(colors.outline, b.r, at, style = Stroke(ring, pathEffect = dashes))
            if (b.covered > 0.004f) {
                drawArc(
                    if (b.profitable) Income else Outcome, -90f, 360 * b.covered, false,
                    Offset(b.x - b.r, b.y - b.r), Size(b.r * 2, b.r * 2), style = Stroke(ring, cap = StrokeCap.Round),
                )
            }
            if (b.r < 18.dp.toPx()) continue
            val ink = if (bet) GoldInk else colors.onSurface
            val text = (b.r / density / 3.6f).toInt().coerceIn(10, 16)
            val name = pen.measure(b.niche.name, text, bold = true, width = inner * 1.7f)
            val sum = pen.measure(if (bet) numbers.short(b.niche.stake) else noBet, max(10, text - 1))
            // The words may not fit into an empty one; its dashes say the same.
            val both = bet || sum.size.width <= inner * 1.9f
            pen.put(name, b.x, b.y - if (both) name.size.height * 0.45f else 0f, align = 0.5f, color = ink)
            if (both) pen.put(sum, b.x, b.y + sum.size.height * 0.55f, align = 0.5f, color = ink)
        }
        for (c in field.coins) {
            val w = (1 + 6 * abs(cos(c.spin))).dp.toPx()
            val h = 7.dp.toPx()
            drawOval(QuestGold, Offset(c.x - w, c.y - h), Size(w * 2, h * 2))
            drawOval(GoldDark, Offset(c.x - w, c.y - h), Size(w * 2, h * 2), style = Stroke(1.5.dp.toPx()))
        }
    }
}

/** [lane] is from -1 at the top to 1 at the bottom. */
private class Drop(var at: Float, val lane: Float, val buys: Boolean)

/** The people who asked flow in on the left; as large a share of them as bought gets through to the right. */
@Composable
internal fun FunnelChart(leads: Int, sales: Int, numbers: Numbers, modifier: Modifier = Modifier) {
    val colors = MaterialTheme.colorScheme
    val measurer = rememberTextMeasurer()
    // Some buy without having asked, so there may be more sales.
    val share = if (leads > 0) min(sales.toFloat() / leads, 1f) else 0f
    val shown by animateFloatAsState(share, tween(500))
    val chance by rememberUpdatedState(share)
    val drops = remember { mutableListOf<Drop>() }
    var frame by remember { mutableLongStateOf(0L) }
    val flowing = leads > 0
    LaunchedEffect(flowing) {
        drops.clear()
        if (!flowing) return@LaunchedEffect
        var last = withFrameNanos { it }
        var due = 0f
        while (true) withFrameNanos { now ->
            val dt = ((now - last) / 1e9f).coerceIn(0f, 0.05f)
            last = now
            due -= dt
            if (due <= 0) {
                due = 0.08f
                drops += Drop(0f, Random.nextFloat() * 1.8f - 0.9f, Random.nextFloat() < chance)
            }
            drops.forEach { it.at += dt * 0.28f }
            drops.removeAll { it.at > if (it.buys) 1f else 0.52f }
            frame = now
        }
    }
    val leadsText = "${stringResource(Res.string.business_leads)}: ${numbers.count(leads)}"
    val salesText = "${stringResource(Res.string.business_sales)}: ${numbers.count(sales)}"
    Canvas(modifier.fillMaxWidth().height(140.dp).semantics { contentDescription = "$leadsText. $salesText." }) {
        frame
        val pen = Pen(this, measurer, colors)
        val mid = 84.dp.toPx()
        val half = 44.dp.toPx()
        // The way out is as wide as the share of those who buy, but never closed to the eye.
        val out = max(half * shown, 3.dp.toPx())
        fun wall(at: Float): Float {
            val s = ((at - 0.3f) / 0.4f).coerceIn(0f, 1f)
            return half + (out - half) * s * s * (3 - 2 * s)
        }
        val path = Path().apply {
            moveTo(0f, mid - wall(0f))
            for (i in 1..40) lineTo(size.width * i / 40, mid - wall(i / 40f))
            for (i in 40 downTo 0) lineTo(size.width * i / 40, mid + wall(i / 40f))
            close()
        }
        drawPath(path, Income.copy(alpha = 0.14f))
        for (d in drops) {
            // Those who do not buy turn away at the narrowing.
            val lost = if (d.buys) 0f else ((d.at - 0.36f) / 0.16f).coerceIn(0f, 1f)
            val y = mid + d.lane * if (d.buys) wall(d.at) else half + lost * 12.dp.toPx()
            drawCircle((if (lost > 0) Outcome else Income).copy(alpha = min(1f, d.at * 12) * (1 - lost)), 3.dp.toPx(), Offset(d.at * size.width, y))
        }
        val line = 12.dp.toPx()
        pen.text(leadsText, 0f, line, size = 13, bold = true, color = colors.onSurface)
        if (leads > 0) pen.text(numbers.percent(sales.toDouble() / leads), size.width / 2, line, align = 0.5f, size = 13)
        pen.text(salesText, size.width, line, align = 1f, size = 13, bold = true, color = colors.onSurface)
    }
}
