package com.erkek.app

import androidx.compose.ui.window.ComposeUIViewController
import com.erkek.app.data.ApiClient
import com.erkek.app.data.AppContainer
import com.erkek.app.data.AppPreferences
import com.erkek.app.data.SettingsTokenStore
import com.russhwolf.settings.Settings
import platform.Foundation.NSLocale
import platform.Foundation.NSUserDefaults
import platform.Foundation.preferredLanguages
import platform.UIKit.UIViewController

// The iOS simulator shares the host's network, so localhost reaches the dev API.
private val container by lazy {
    val url = AppBuildConfig.API_BASE_URL.ifEmpty { "http://localhost:8080" }
    AppContainer(ApiClient(url, SettingsTokenStore(), userAgent = "erkek-mobile/1.0 (iOS)"), preferences())
}

/**
 * iOS keeps an app's language in AppleLanguages, and its Settings app writes there too, so that is the only
 * place the language is read from. The string resources look there as well, on every read.
 */
private fun preferences(): AppPreferences {
    val language = NSLocale.preferredLanguages.firstOrNull() as? String
    return AppPreferences(
        Settings(),
        language,
        onLanguageChosen = { NSUserDefaults.standardUserDefaults.setObject(listOf(it.tag), "AppleLanguages") },
    ).apply { syncLanguage(language) }
}

@Suppress("FunctionName", "unused") // called from Swift
fun MainViewController(): UIViewController = ComposeUIViewController { App(container) }
