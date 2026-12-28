package com.erkek.app.ui.training

import com.erkek.app.data.Level
import com.erkek.app.data.TrainingSet
import com.erkek.app.resources.*
import org.jetbrains.compose.resources.StringResource

/** What the screens say about an exercise and where its repetitions are in the level. */
enum class Training(
    val exercise: Exercise,
    val set: TrainingSet,
    /** One of it, and many. */
    val title: StringResource,
    val plural: StringResource,
    val animation: StringResource,
    val perLevel: StringResource,
    val left: StringResource,
    /** What it is good for. */
    val why: StringResource,
    val muscles: StringResource,
    val steps: List<StringResource>,
    val pace: StringResource,
    /** The most one set may hold. */
    val max: Int,
    /** Repetitions, or seconds of a position to hold. */
    val done: (Level) -> Int,
    val target: (Level) -> Int,
) {
    PushUps(
        PushUp, TrainingSet.PushUps,
        title = Res.string.pushup_title,
        plural = Res.string.level_push_ups,
        animation = Res.string.cd_pushup,
        perLevel = Res.string.pushup_per_level,
        left = Res.string.pushup_left,
        why = Res.string.pushup_why,
        muscles = Res.string.pushup_muscles,
        steps = listOf(Res.string.pushup_step_hands, Res.string.pushup_step_line, Res.string.pushup_step_down, Res.string.pushup_step_up),
        pace = Res.string.training_pace,
        max = 1000, done = Level::pushUps, target = Level::pushUpsPerLevel,
    ),
    Squats(
        Squat, TrainingSet.Squats,
        title = Res.string.squat_title,
        plural = Res.string.level_squats,
        animation = Res.string.cd_squat,
        perLevel = Res.string.squat_per_level,
        left = Res.string.squat_left,
        why = Res.string.squat_why,
        muscles = Res.string.squat_muscles,
        steps = listOf(Res.string.squat_step_stand, Res.string.squat_step_hips, Res.string.squat_step_down, Res.string.squat_step_up),
        pace = Res.string.training_pace,
        max = 1000, done = Level::squats, target = Level::squatsPerLevel,
    ),
    Planks(
        Plank, TrainingSet.Plank,
        title = Res.string.plank_title,
        plural = Res.string.plank_title,
        animation = Res.string.cd_plank,
        perLevel = Res.string.plank_per_level,
        left = Res.string.plank_left,
        why = Res.string.plank_why,
        muscles = Res.string.plank_muscles,
        steps = listOf(Res.string.plank_step_arms, Res.string.plank_step_line, Res.string.plank_step_core, Res.string.plank_step_breathe),
        pace = Res.string.plank_pace,
        max = 3600, done = Level::plankSeconds, target = Level::plankSecondsPerLevel,
    ),
    PikePushUps(
        PikePushUp, TrainingSet.PikePushUps,
        title = Res.string.pike_title,
        plural = Res.string.pike_plural,
        animation = Res.string.cd_pike,
        perLevel = Res.string.pike_per_level,
        left = Res.string.pike_left,
        why = Res.string.pike_why,
        muscles = Res.string.pike_muscles,
        steps = listOf(Res.string.pike_step_corner, Res.string.pike_step_hands, Res.string.pike_step_down, Res.string.pike_step_up),
        pace = Res.string.training_pace,
        max = 1000, done = Level::pikePushUps, target = Level::pikePushUpsPerLevel,
    ),
    HandstandPushUps(
        HandstandPushUp, TrainingSet.HandstandPushUps,
        title = Res.string.handstand_title,
        plural = Res.string.handstand_plural,
        animation = Res.string.cd_handstand,
        perLevel = Res.string.handstand_per_level,
        left = Res.string.handstand_left,
        why = Res.string.handstand_why,
        muscles = Res.string.handstand_muscles,
        steps = listOf(Res.string.handstand_step_stand, Res.string.handstand_step_line, Res.string.handstand_step_down, Res.string.handstand_step_up),
        pace = Res.string.training_pace,
        max = 1000, done = Level::handstandPushUps, target = Level::handstandPushUpsPerLevel,
    ),
    SidePlankRaises(
        SidePlankRaise, TrainingSet.SidePlankRaises,
        title = Res.string.side_plank_title,
        plural = Res.string.side_plank_plural,
        animation = Res.string.cd_side_plank,
        perLevel = Res.string.side_plank_per_level,
        left = Res.string.side_plank_left,
        why = Res.string.side_plank_why,
        muscles = Res.string.side_plank_muscles,
        steps = listOf(Res.string.side_plank_step_lie, Res.string.side_plank_step_up, Res.string.side_plank_step_down, Res.string.side_plank_step_sides),
        pace = Res.string.training_pace,
        max = 1000, done = Level::sidePlankRaises, target = Level::sidePlankRaisesPerLevel,
    ),
    NeckCurls(
        NeckCurl, TrainingSet.NeckCurls,
        title = Res.string.neck_curl_title,
        plural = Res.string.neck_curl_plural,
        animation = Res.string.cd_neck_curl,
        perLevel = Res.string.neck_curl_per_level,
        left = Res.string.neck_curl_left,
        why = Res.string.neck_curl_why,
        muscles = Res.string.neck_curl_muscles,
        steps = listOf(Res.string.neck_curl_step_lie, Res.string.neck_curl_step_up, Res.string.neck_curl_step_down, Res.string.neck_careful),
        pace = Res.string.training_pace,
        max = 1000, done = Level::neckCurls, target = Level::neckCurlsPerLevel,
    ),
    NeckExtensions(
        NeckExtension, TrainingSet.NeckExtensions,
        title = Res.string.neck_extension_title,
        plural = Res.string.neck_extension_plural,
        animation = Res.string.cd_neck_extension,
        perLevel = Res.string.neck_extension_per_level,
        left = Res.string.neck_extension_left,
        why = Res.string.neck_extension_why,
        muscles = Res.string.neck_extension_muscles,
        steps = listOf(Res.string.neck_extension_step_stand, Res.string.neck_extension_step_down, Res.string.neck_extension_step_up, Res.string.neck_careful),
        pace = Res.string.training_pace,
        max = 1000, done = Level::neckExtensions, target = Level::neckExtensionsPerLevel,
    );

    /** Repetitions done towards the next level. */
    fun towardsNext(level: Level): Int = done(level) % target(level)

    /** Repetitions as they are, seconds as 1:05. */
    fun amount(n: Int): String = if (exercise.hold) "${n / 60}:${(n % 60).toString().padStart(2, '0')}" else n.toString()
}
