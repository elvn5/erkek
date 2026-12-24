package com.erkek.app.ui

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.unit.dp

/** The Erkek mark, the same path as on the web (web/projects/shared/src/logo.ts). Draw it with Icon, which tints it. */
val ErkekLogo: ImageVector by lazy {
    ImageVector.Builder("ErkekLogo", 32.dp, 32.dp, 32f, 32f)
        .addPath(
            pathData = addPathNodes(
                "M7.78,11.78L17.5,5.74L21.14,10.66L13.06,26.26L8.18,23.5z" +
                    "M7.78,11.78L2.02,7.94L2.3,15.7M17.5,5.74L17.1,7.78M21.14,10.66L29.98,8.1L25.26,17.58L22.22,20.5",
            ),
            stroke = SolidColor(Color.Black),
            strokeLineWidth = 1.4f,
            strokeLineCap = StrokeCap.Round,
            strokeLineJoin = StrokeJoin.Round,
        )
        .build()
}
