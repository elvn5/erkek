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
    val muscles: StringResource,
    val steps: List<StringResource>,
    val pace: StringResource,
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
        muscles = Res.string.pushup_muscles,
        steps = listOf(Res.string.pushup_step_hands, Res.string.pushup_step_line, Res.string.pushup_step_down, Res.string.pushup_step_up),
        pace = Res.string.pushup_pace,
        done = Level::pushUps, target = Level::pushUpsPerLevel,
    ),
    Squats(
        Squat, TrainingSet.Squats,
        title = Res.string.squat_title,
        plural = Res.string.level_squats,
        animation = Res.string.cd_squat,
        perLevel = Res.string.squat_per_level,
        left = Res.string.squat_left,
        muscles = Res.string.squat_muscles,
        steps = listOf(Res.string.squat_step_stand, Res.string.squat_step_hips, Res.string.squat_step_down, Res.string.squat_step_up),
        pace = Res.string.squat_pace,
        done = Level::squats, target = Level::squatsPerLevel,
    );

    /** Repetitions done towards the next level. */
    fun towardsNext(level: Level): Int = done(level) % target(level)
}
