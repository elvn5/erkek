package com.erkek.app.ui.story

import androidx.compose.runtime.Composable

/** An image ready to upload: a type the API accepts, at most [MAX_UPLOAD_BYTES]. */
class PickedImage(val bytes: ByteArray, val mimeType: String)

/** The API's upload limit. */
const val MAX_UPLOAD_BYTES = 5 * 1024 * 1024

/** Longest side of a photo the app re-encodes (HEIC, oversized files). */
const val MAX_IMAGE_SIDE = 2048

/**
 * Remembers a launcher for the system photo picker. [onPicked] gets the image, converted to JPEG
 * when the original is a type the API does not take or too large, or null when it could not be
 * read. Nothing is called when the user cancels.
 */
@Composable
expect fun rememberImagePicker(onPicked: (PickedImage?) -> Unit): () -> Unit

/** The image type from the file's first bytes, for the types the API accepts; null otherwise. */
fun sniffImageType(bytes: ByteArray): String? {
    fun at(i: Int) = if (i < bytes.size) bytes[i].toInt() and 0xFF else -1
    fun ascii(i: Int, s: String) = s.indices.all { at(i + it) == s[it].code }
    return when {
        at(0) == 0xFF && at(1) == 0xD8 && at(2) == 0xFF -> "image/jpeg"
        at(0) == 0x89 && ascii(1, "PNG") -> "image/png"
        ascii(0, "GIF8") -> "image/gif"
        ascii(0, "RIFF") && ascii(8, "WEBP") -> "image/webp"
        else -> null
    }
}

/** The original bytes when the API accepts them as they are. */
fun acceptedAsIs(bytes: ByteArray): PickedImage? =
    sniffImageType(bytes)?.takeIf { bytes.size <= MAX_UPLOAD_BYTES }?.let { PickedImage(bytes, it) }
