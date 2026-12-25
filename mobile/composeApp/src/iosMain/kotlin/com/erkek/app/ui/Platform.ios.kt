package com.erkek.app.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import platform.UIKit.UIApplication
import platform.UIKit.UIUserInterfaceStyle
import platform.UIKit.UIWindow

@Composable
actual fun SystemAppearance(chosen: Boolean?, dark: Boolean) {
    LaunchedEffect(chosen) {
        val style = when (chosen) {
            null -> UIUserInterfaceStyle.UIUserInterfaceStyleUnspecified
            true -> UIUserInterfaceStyle.UIUserInterfaceStyleDark
            false -> UIUserInterfaceStyle.UIUserInterfaceStyleLight
        }
        UIApplication.sharedApplication.windows.forEach { (it as? UIWindow)?.overrideUserInterfaceStyle = style }
    }
}
