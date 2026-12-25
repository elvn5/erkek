package com.erkek.app.ui.training

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import kotlin.math.max
import kotlin.math.min

/** The projections of an exercise; their places on the screen are a port of exercise-views.ts of the website. */
enum class Projection { Side, Front, Top }

/** All three views in one [scale], pixels in a centimetre, with the [corners] of the views in pixels. */
class Arrangement(val scale: Float, val corners: Map<Projection, Offset>)

private const val GAP = 8f

/** Rows of views: one under another, as on a technical drawing, or side by side. */
private val Layouts = listOf(
    listOf(listOf(Projection.Side), listOf(Projection.Front), listOf(Projection.Top)),
    listOf(listOf(Projection.Side, Projection.Front), listOf(Projection.Top)),
    listOf(listOf(Projection.Side, Projection.Front, Projection.Top)),
)

/** Puts the views into [area] as large as they fit. */
fun arrange(boxes: Map<Projection, ViewBox>, area: Rect): Arrangement {
    fun box(view: Projection) = boxes.getValue(view)
    fun width(row: List<Projection>) = row.sumOf { box(it).width + GAP.toDouble() }.toFloat() - GAP
    fun height(row: List<Projection>) = row.maxOf { box(it).height }
    fun total(rows: List<List<Projection>>) = rows.sumOf { height(it) + GAP.toDouble() }.toFloat() - GAP
    fun scale(rows: List<List<Projection>>) = max(0f, min(area.width / rows.maxOf { width(it) }, area.height / total(rows)))
    // All in one row leaves much of a wide screen empty, so it has to be clearly larger.
    val rows = Layouts.maxBy { scale(it) * if (it.size == 1) 0.8f else 1f }
    val scale = scale(rows)
    val corners = mutableMapOf<Projection, Offset>()
    var y = area.top + (area.height - total(rows) * scale) / 2
    rows.forEach { row ->
        // On the technical drawing the view from above stands right under the one from the side.
        val align = if (rows.size == 2) rows.maxOf { width(it) } else width(row)
        var x = area.left + (area.width - align * scale) / 2
        row.forEach {
            // Beside higher views, in the middle of the row.
            corners[it] = Offset(x, y + (height(row) - box(it).height) / 2 * scale)
            x += (box(it).width + GAP) * scale
        }
        y += (height(row) + GAP) * scale
    }
    return Arrangement(scale, corners)
}
