package com.erkek.app.data

import com.russhwolf.settings.Settings
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/** Languages the app is translated into, in the order the flags are shown. */
enum class Language(val tag: String, val label: String) {
    Russian("ru", "Русский"),
    English("en", "English"),
    Turkish("tr", "Türkçe"),
    Kyrgyz("ky", "Кыргызча"),
    ;

    companion object {
        /** The language of a tag like "ru" or "ru-KG", or null when the app has no such translation. */
        fun of(tag: String?): Language? = entries.find { it.tag == tag?.substringBefore('-')?.lowercase() }
    }
}

/** Theme and language chosen in the app, kept on the device. Until then both follow the system. */
class AppPreferences(
    private val settings: Settings,
    systemLanguage: String?,
    /** Hands the choice to the platform, which resolves string resources in its own current language. */
    private val onLanguageChosen: (Language) -> Unit = {},
    private val onThemeChosen: (dark: Boolean) -> Unit = {},
) {
    private val _language = MutableStateFlow(
        Language.of(settings.getStringOrNull(KEY_LANGUAGE)) ?: Language.of(systemLanguage) ?: Language.English,
    )
    val language: StateFlow<Language> = _language.asStateFlow()

    private val _darkTheme = MutableStateFlow(settings.getBooleanOrNull(KEY_DARK))
    /** Null follows the system theme. */
    val darkTheme: StateFlow<Boolean?> = _darkTheme.asStateFlow()

    fun setLanguage(value: Language) {
        settings.putString(KEY_LANGUAGE, value.tag)
        // First the platform, then the state that makes the UI read its strings again.
        onLanguageChosen(value)
        _language.value = value
    }

    /**
     * Follows the language the system has for this app: it can be changed in the system settings too.
     * [keepChoice] is for systems without a per-app language, where the choice made in the app stands.
     */
    fun syncLanguage(tag: String?, keepChoice: Boolean = false) {
        if (keepChoice && settings.getStringOrNull(KEY_LANGUAGE) != null) return
        settings.remove(KEY_LANGUAGE)
        _language.value = Language.of(tag) ?: Language.English
    }

    fun setDarkTheme(value: Boolean) {
        settings.putBoolean(KEY_DARK, value)
        onThemeChosen(value)
        _darkTheme.value = value
    }

    private companion object {
        const val KEY_LANGUAGE = "ui.language"
        const val KEY_DARK = "ui.darkTheme"
    }
}
