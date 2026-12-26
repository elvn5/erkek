package com.erkek.app.ui.training

import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.nativeCanvas
import org.jetbrains.skia.BlendMode
import org.jetbrains.skia.Paint
import org.jetbrains.skia.VertexMode

private val White = Paint().apply { color = -1 }

actual fun DrawScope.drawTriangles(points: FloatArray, colors: IntArray, indices: ShortArray, count: Int, layer: Int) {
    drawContext.canvas.nativeCanvas
        .drawVertices(VertexMode.TRIANGLES, points, colors, null, indices.copyOf(count), BlendMode.MODULATE, White)
}
