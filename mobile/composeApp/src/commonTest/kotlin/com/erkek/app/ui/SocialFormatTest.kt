package com.erkek.app.ui

import com.erkek.app.ui.social.Age
import com.erkek.app.ui.social.Segment
import com.erkek.app.ui.social.age
import com.erkek.app.ui.social.codePointLength
import com.erkek.app.ui.social.compactNumber
import com.erkek.app.ui.social.isValidUsername
import com.erkek.app.ui.social.segments
import com.erkek.app.ui.social.websiteLabel
import kotlinx.datetime.TimeZone
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue
import kotlin.time.ExperimentalTime
import kotlin.time.Instant

class SocialFormatTest {
    @Test
    fun compactNumbers() {
        assertEquals("999", compactNumber(999))
        assertEquals("1.2K", compactNumber(1_250))
        assertEquals("1K", compactNumber(1_000))
        assertEquals("34K", compactNumber(34_900))
        assertEquals("1.5M", compactNumber(1_500_000))
    }

    @Test
    fun splitsMentionsTagsAndLinks() {
        assertEquals(
            listOf(
                Segment.Text("hi "), Segment.Mention("@bob", "bob"), Segment.Text(" see "),
                Segment.Url("example.com/a", "https://www.example.com/a"), Segment.Text(". "), Segment.Tag("#кот"),
            ),
            segments("hi @bob see https://www.example.com/a. #кот"),
        )
        // An email is not a mention.
        assertEquals(listOf(Segment.Text("mail a@bob.com")), segments("mail a@bob.com"))
    }

    @OptIn(ExperimentalTime::class)
    @Test
    fun ages() {
        val now = Instant.parse("2026-12-12T12:00:00Z")
        assertEquals(Age.Now, age("2026-12-12T11:59:58Z", now, TimeZone.UTC))
        assertEquals(Age.Minutes(5), age("2026-12-12T11:55:00Z", now, TimeZone.UTC))
        assertEquals(Age.Hours(3), age("2026-12-12T09:00:00Z", now, TimeZone.UTC))
        assertEquals(Age.Date(5, 12, 2026, thisYear = true), age("2026-12-05T09:00:00Z", now, TimeZone.UTC))
        assertEquals(Age.Date(5, 12, 2025, thisYear = false), age("2025-12-05T09:00:00Z", now, TimeZone.UTC))
    }

    @Test
    fun misc() {
        assertEquals(2, "a😀".codePointLength())
        assertTrue("alice_1".isValidUsername())
        assertFalse("al".isValidUsername())
        assertEquals("example.com/x", websiteLabel("https://www.example.com/x/"))
    }
}
