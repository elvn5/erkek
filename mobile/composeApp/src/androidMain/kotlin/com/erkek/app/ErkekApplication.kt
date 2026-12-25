package com.erkek.app

import android.app.Application
import android.app.LocaleManager
import android.app.UiModeManager
import android.content.res.Resources
import android.os.Build
import android.os.LocaleList
import com.erkek.app.data.ApiClient
import com.erkek.app.data.AppContainer
import com.erkek.app.data.AppPreferences
import com.erkek.app.data.KeystoreTokenStore
import com.erkek.app.data.Language
import com.russhwolf.settings.SharedPreferencesSettings
import java.util.Locale

class ErkekApplication : Application() {
    val container: AppContainer by lazy {
        val userAgent = "erkek-mobile/${BuildConfig.VERSION_NAME} (Android ${Build.VERSION.RELEASE}; ${Build.MANUFACTURER} ${Build.MODEL})"
        val preferences = AppPreferences(
            SharedPreferencesSettings(getSharedPreferences("preferences", MODE_PRIVATE)),
            systemLanguage(),
            onLanguageChosen = ::useLanguage,
            onThemeChosen = ::useTheme,
        )
        AppContainer(ApiClient(BuildConfig.API_BASE_URL, KeystoreTokenStore(this), userAgent = userAgent), preferences)
    }

    /**
     * Brings the app and the system to one language. Called whenever the system may have reset the process
     * to its own: when the activity starts and when the configuration changes.
     */
    fun syncLanguage() {
        val preferences = container.preferences
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            // The app's language in the system settings; empty follows the system.
            val chosen = getSystemService(LocaleManager::class.java).applicationLocales
            preferences.syncLanguage(if (chosen.isEmpty) systemLanguage() else chosen[0].toLanguageTag())
        } else {
            preferences.syncLanguage(systemLanguage(), keepChoice = true)
        }
        setDefaultLocale(preferences.language.value)
    }

    private fun useLanguage(language: Language) {
        setDefaultLocale(language)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            getSystemService(LocaleManager::class.java).applicationLocales = LocaleList.forLanguageTags(language.tag)
        }
    }

    /** Tells the system too, so that the splash screen of the next start has the chosen theme. */
    private fun useTheme(dark: Boolean) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            getSystemService(UiModeManager::class.java)
                .setApplicationNightMode(if (dark) UiModeManager.MODE_NIGHT_YES else UiModeManager.MODE_NIGHT_NO)
        }
    }

    /** String resources are resolved in the default locale of the process. */
    private fun setDefaultLocale(language: Language) {
        if (Locale.getDefault().language != language.tag) Locale.setDefault(Locale.forLanguageTag(language.tag))
    }

    private fun systemLanguage(): String = Resources.getSystem().configuration.locales[0].toLanguageTag()
}
