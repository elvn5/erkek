package com.erkek.app.ui.social

import com.erkek.app.data.Named
import kotlinx.datetime.LocalDate
import kotlinx.datetime.LocalDateTime
import kotlinx.datetime.TimeZone
import kotlinx.datetime.toLocalDateTime
import kotlin.time.Clock
import kotlin.time.ExperimentalTime
import kotlin.time.Instant

// Ports of web/projects/web/src/app/core/format.ts; the wording is chosen by the composables.

/** Timeline age of a post: now, 42s, 5m, 3h, or a date. */
sealed interface Age {
    data object Now : Age
    data class Seconds(val n: Int) : Age
    data class Minutes(val n: Int) : Age
    data class Hours(val n: Int) : Age
    data class Date(val day: Int, val month: Int, val year: Int, val thisYear: Boolean) : Age
}

@OptIn(ExperimentalTime::class)
fun age(iso: String, now: Instant = Clock.System.now(), zone: TimeZone = TimeZone.currentSystemDefault()): Age? {
    val t = runCatching { Instant.parse(iso) }.getOrNull() ?: return null
    val s = (now - t).inWholeSeconds.coerceAtLeast(0)
    return when {
        s < 5 -> Age.Now
        s < 60 -> Age.Seconds(s.toInt())
        s < 3600 -> Age.Minutes((s / 60).toInt())
        s < 86400 -> Age.Hours((s / 3600).toInt())
        else -> {
            val d = t.toLocalDateTime(zone)
            Age.Date(d.day, d.month.ordinal + 1, d.year, d.year == now.toLocalDateTime(zone).year)
        }
    }
}

@OptIn(ExperimentalTime::class)
fun localDateTime(iso: String, zone: TimeZone = TimeZone.currentSystemDefault()): LocalDateTime? =
    runCatching { Instant.parse(iso).toLocalDateTime(zone) }.getOrNull()

/** Date of a story, relative to today. */
sealed interface Day {
    data object Today : Day
    data object Yesterday : Day
    data class Other(val date: LocalDate, val thisYear: Boolean) : Day
}

@OptIn(ExperimentalTime::class)
fun day(iso: String, now: Instant = Clock.System.now(), zone: TimeZone = TimeZone.currentSystemDefault()): Day? {
    val d = localDateTime(iso, zone)?.date ?: return null
    val today = now.toLocalDateTime(zone).date
    val diff = (today.toEpochDays() - d.toEpochDays()).toLong()
    return when (diff) {
        0L -> Day.Today
        1L -> Day.Yesterday
        else -> Day.Other(d, d.year == today.year)
    }
}

/** 999, 1.2K, 34K, 1.5M. */
fun compactNumber(n: Int): String {
    if (n < 1000) return n.toString()
    val (v, unit) = if (n < 1_000_000) n / 1000.0 to "K" else n / 1_000_000.0 to "M"
    return if (v < 10) {
        val tenths = (v * 10).toInt()
        if (tenths % 10 == 0) "${tenths / 10}$unit" else "${tenths / 10}.${tenths % 10}$unit"
    } else {
        "${v.toInt()}$unit"
    }
}

fun Named.displayName(): String = name.trim().ifEmpty { username }

/** A piece of post text: plain, @mention, #hashtag or link. */
sealed interface Segment {
    val text: String

    data class Text(override val text: String) : Segment
    data class Mention(override val text: String, val username: String) : Segment
    data class Tag(override val text: String) : Segment
    data class Url(override val text: String, val href: String) : Segment
}

private val TOKEN = Regex("""(https?://\S+)|(^|[^\w@])@(\w{3,15})|(^|[^\w#])#([\p{L}\p{N}_]+)""")
private val TRAILING_PUNCTUATION = Regex("""[.,!?)]+$""")
private val SCHEME = Regex("""^https?://(www\.)?""")

/** Splits post text into plain text, @mentions, #hashtags and links. */
fun segments(body: String): List<Segment> {
    val out = mutableListOf<Segment>()
    var last = 0
    fun push(text: String) {
        if (text.isNotEmpty()) out += Segment.Text(text)
    }
    for (m in TOKEN.findAll(body)) {
        val at = m.range.first
        val g = m.groupValues
        when {
            g[1].isNotEmpty() -> {
                val href = g[1].replace(TRAILING_PUNCTUATION, "")
                push(body.substring(last, at))
                out += Segment.Url(href.replace(SCHEME, ""), href)
                last = at + href.length
            }
            g[3].isNotEmpty() -> {
                val start = at + g[2].length
                push(body.substring(last, start))
                out += Segment.Mention("@" + g[3], g[3])
                last = start + 1 + g[3].length
            }
            g[5].isNotEmpty() -> {
                val start = at + g[4].length
                push(body.substring(last, start))
                out += Segment.Tag("#" + g[5])
                last = start + 1 + g[5].length
            }
        }
    }
    push(body.substring(last))
    return out
}

private val AVATAR_COLORS = longArrayOf(0xFF1D9BF0, 0xFF7856FF, 0xFFF91880, 0xFFFF7A00, 0xFF00BA7C, 0xFFE0245E, 0xFF17BF63, 0xFF794BC4)

/** Stable avatar background (ARGB) for a user without a picture; same as the web. */
fun avatarColor(seed: String): Long {
    var h = 0u
    for (ch in seed) h = h * 31u + ch.code.toUInt()
    return AVATAR_COLORS[(h % AVATAR_COLORS.size.toUInt()).toInt()]
}

/** "https://www.example.com/path" -> "example.com/path". */
fun websiteLabel(url: String): String = url.replace(SCHEME, "").trimEnd('/')

/** Usernames: 3–15 letters, digits or underscores. */
fun String.isValidUsername(): Boolean = Regex("^[A-Za-z0-9_]{3,15}$").matches(this)
