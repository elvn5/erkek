package com.erkek.app

import java.io.File
import javax.xml.parsers.DocumentBuilderFactory
import kotlin.test.Test
import kotlin.test.assertEquals

/** Compose falls back to English silently, so a missing translation would only be noticed on screen. */
class TranslationsTest {
    private data class Entry(val kind: String, val items: Int, val placeholders: Set<String>)

    private fun entries(dir: String): Map<String, Entry> {
        val file = File("src/commonMain/composeResources/$dir/strings.xml")
        val nodes = DocumentBuilderFactory.newInstance().newDocumentBuilder().parse(file).documentElement.childNodes
        return (0 until nodes.length).map(nodes::item).filterIsInstance<org.w3c.dom.Element>().associate { e ->
            // Plural forms differ between languages; the length of an array must not.
            val items = if (e.tagName == "string-array") e.getElementsByTagName("item").length else 0
            e.getAttribute("name") to Entry(e.tagName, items, Regex("%\\d\\$[sd]").findAll(e.textContent).map { it.value }.toSet())
        }
    }

    @Test
    fun everyLanguageHasEveryString() {
        val english = entries("values")
        for (dir in listOf("values-ru", "values-tr", "values-ky")) assertEquals(english, entries(dir), dir)
    }
}
