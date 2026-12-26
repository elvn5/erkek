package com.erkek.app.data

import com.erkek.app.ui.training.Training
import com.russhwolf.settings.MapSettings
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class AppPreferencesTest {
    private val settings = MapSettings()

    @Test
    fun followsTheSystemUntilTheUserChooses() {
        assertEquals(Language.Kyrgyz, AppPreferences(settings, "ky-KG").language.value)
        assertEquals(Language.Turkish, AppPreferences(settings, "tr").language.value)
        assertEquals(Language.English, AppPreferences(settings, "de-DE").language.value)
        assertEquals(Language.English, AppPreferences(settings, null).language.value)
        assertNull(AppPreferences(settings, "ru").darkTheme.value)
    }

    @Test
    fun choicesReachThePlatformAndSurviveARestart() {
        val languages = mutableListOf<Language>()
        val themes = mutableListOf<Boolean>()
        val preferences = AppPreferences(settings, "en", languages::add, themes::add)
        preferences.setLanguage(Language.Turkish)
        preferences.setDarkTheme(false)
        assertEquals(listOf(Language.Turkish), languages)
        assertEquals(listOf(false), themes)

        val restarted = AppPreferences(settings, "ru")
        assertEquals(Language.Turkish, restarted.language.value)
        assertEquals(false, restarted.darkTheme.value)
    }

    @Test
    fun takesOverTheLanguageFromTheSystemSettings() {
        val preferences = AppPreferences(settings, "en")
        preferences.setLanguage(Language.Turkish)
        preferences.syncLanguage("ru", keepChoice = true)
        assertEquals(Language.Turkish, preferences.language.value)
        preferences.syncLanguage("ky")
        assertEquals(Language.Kyrgyz, preferences.language.value)
        assertEquals(Language.Russian, AppPreferences(settings, "ru").language.value)
    }

    @Test
    fun eatenProductsAreForgottenTheNextDay() {
        val preferences = AppPreferences(settings, "en")
        assertEquals(emptySet(), preferences.eatenProducts("2026-01-01"))
        preferences.setEatenProducts("2026-01-01", setOf(0, 13))
        assertEquals(setOf(0, 13), AppPreferences(settings, "en").eatenProducts("2026-01-01"))
        assertEquals(emptySet(), preferences.eatenProducts("2026-01-02"))
        preferences.setEatenProducts("2026-01-01", emptySet())
        assertEquals(emptySet(), preferences.eatenProducts("2026-01-01"))
    }

    @Test
    fun actionsAddUpAndExercisesLeadToTheNextLevel() {
        assertEquals(0, QuestPath().actions)
        val path = QuestPath(
            completed = listOf(CompletedQuest(1, "a", target = 10), CompletedQuest(2, "b", target = 3)),
            current = CurrentQuest(3, "c", target = 5, progress = 2),
        )
        assertEquals(15, path.actions)
        assertEquals(13, path.copy(current = null).actions)
        val level = Level(5, questsCompleted = 1, pushUps = 237, pushUpsPerLevel = 100, squats = 140, squatsPerLevel = 100, plankSeconds = 380, pikePushUps = 60)
        assertEquals(37, Training.PushUps.towardsNext(level))
        assertEquals(40, Training.Squats.towardsNext(level))
        assertEquals(80, Training.Planks.towardsNext(level))
        assertEquals(10, Training.PikePushUps.towardsNext(level))
        assertEquals(listOf("0:05", "1:20", "62:00"), listOf(5, 80, 3720).map(Training.Planks::amount))
        assertEquals("80", Training.Squats.amount(80))
    }
}
