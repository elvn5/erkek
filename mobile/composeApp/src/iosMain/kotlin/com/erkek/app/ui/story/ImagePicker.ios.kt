@file:OptIn(kotlinx.cinterop.ExperimentalForeignApi::class, kotlinx.cinterop.BetaInteropApi::class)

package com.erkek.app.ui.story

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import kotlinx.cinterop.addressOf
import kotlinx.cinterop.useContents
import kotlinx.cinterop.usePinned
import platform.CoreGraphics.CGRectMake
import platform.CoreGraphics.CGSizeMake
import platform.Foundation.NSData
import platform.PhotosUI.PHPickerConfiguration
import platform.PhotosUI.PHPickerFilter
import platform.PhotosUI.PHPickerResult
import platform.PhotosUI.PHPickerViewController
import platform.PhotosUI.PHPickerViewControllerDelegateProtocol
import platform.UIKit.UIApplication
import platform.UIKit.UIGraphicsImageRenderer
import platform.UIKit.UIGraphicsImageRendererFormat
import platform.UIKit.UIImage
import platform.UIKit.UIImageJPEGRepresentation
import platform.UIKit.UIViewController
import platform.UIKit.UIWindow
import platform.UIKit.UIWindowScene
import platform.darwin.NSObject
import platform.darwin.dispatch_async
import platform.darwin.dispatch_get_main_queue
import platform.posix.memcpy

@Composable
actual fun rememberImagePicker(onPicked: (PickedImage?) -> Unit): () -> Unit {
    val callback = rememberUpdatedState(onPicked)
    val delegate = remember { PickerDelegate { image -> callback.value(image) } }
    return remember(delegate) {
        {
            val config = PHPickerConfiguration().apply {
                filter = PHPickerFilter.imagesFilter
                selectionLimit = 1
            }
            val picker = PHPickerViewController(configuration = config)
            picker.delegate = delegate
            topViewController()?.presentViewController(picker, animated = true, completion = null)
        }
    }
}

private class PickerDelegate(private val onPicked: (PickedImage?) -> Unit) : NSObject(), PHPickerViewControllerDelegateProtocol {
    override fun picker(picker: PHPickerViewController, didFinishPicking: List<*>) {
        picker.dismissViewControllerAnimated(true, completion = null)
        val result = didFinishPicking.firstOrNull() as? PHPickerResult ?: return
        result.itemProvider.loadDataRepresentationForTypeIdentifier("public.image") { data, _ ->
            val image = data?.let { runCatching { prepare(it) }.getOrNull() }
            dispatch_async(dispatch_get_main_queue()) { onPicked(image) }
        }
    }
}

private fun prepare(data: NSData): PickedImage? {
    acceptedAsIs(data.toByteArray())?.let { return it }
    // HEIC (the camera's default) or too large: scale down and send as JPEG.
    val image = UIImage.imageWithData(data) ?: return null
    val (w, h) = image.size.useContents { width to height }
    val scale = minOf(1.0, MAX_IMAGE_SIDE / maxOf(w, h))
    val format = UIGraphicsImageRendererFormat.defaultFormat().apply { this.scale = 1.0 }
    val size = CGSizeMake(w * scale, h * scale)
    val scaled = UIGraphicsImageRenderer(size = size, format = format).imageWithActions { _ ->
        image.drawInRect(CGRectMake(0.0, 0.0, w * scale, h * scale))
    }
    var quality = 0.85
    while (true) {
        val jpeg = UIImageJPEGRepresentation(scaled, quality) ?: return null
        if (jpeg.length.toLong() <= MAX_UPLOAD_BYTES || quality <= 0.4) return PickedImage(jpeg.toByteArray(), "image/jpeg")
        quality -= 0.15
    }
}

private fun NSData.toByteArray(): ByteArray {
    val size = length.toInt()
    val out = ByteArray(size)
    if (size > 0) out.usePinned { memcpy(it.addressOf(0), bytes, length) }
    return out
}

private fun topViewController(): UIViewController? {
    val app = UIApplication.sharedApplication
    val window = app.connectedScenes.mapNotNull { (it as? UIWindowScene)?.windows }.flatten()
        .firstOrNull { (it as? UIWindow)?.isKeyWindow() == true } as? UIWindow
        ?: app.keyWindow
    var vc = window?.rootViewController
    while (vc?.presentedViewController != null) vc = vc.presentedViewController
    return vc
}
