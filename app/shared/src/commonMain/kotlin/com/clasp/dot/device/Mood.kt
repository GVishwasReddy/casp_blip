package com.clasp.dot.device

/** Something Dot can show: one of its own [Mood]s, or one the person made. It goes round [faces]; [sub] is the line under them. */
sealed interface Face { val id: String; val label: String; val sub: String; val faces: List<String> }

/** Dot's faces and lines, the same ones as simulator/core/faces.h and the website. [id] is what goes over the link. */
enum class Mood(override val label: String, override val sub: String, vararg all: String) : Face {
    Idle("Calm", "", "(・ω・)", "(・ᴗ・)", "(°ω°)", "(・ω・)"),
    Happy("Happy", "> yay!!", "(ﾉ◕ヮ◕)ﾉ*:･ﾟ✧", "٩(ˊᗜˋ)و", "(＾▽＾)", "\\(^o^)/"),
    Alert("Alert", "> hey, look!", "(⊙_⊙)!", "(°ロ°)!!", "(ʘᗝʘ)"),
    Sleepy("Sleepy", "> brb, napping", "(－_－) zzZ", "(-.-)Zzz", "(ᴗ˳ᴗ)…"),
    Dizzy("Dizzy", "> pls stop shaking me", "(@_@;)", "(×_×)", "(⊙.☉)7", "~(˘▾˘~)"),
    Petted("Delighted", "> more pls", "(=^･ω･^=)", "(っ˘ω˘ς)", "(˶ᵔ ᵕ ᵔ˶)", "(ฅ˘ω˘ฅ)"),
    Wink("Winking", "> psst, hi", "(・ω<)~*", "(^_-)", "(・ᴗ<)"),
    Hearts("Loved", "> aww, for me?", "(♡ω♡)", "(´♡‿♡`)", "(♡ᴗ♡)"),
    Cool("Cool", "> heading out", "(⌐■_■)", "(•_•)>⌐■-■", "(⌐■ᴗ■)"),
    Music("Grooving", "> this song!!", "♪(・ω・)♪", "~(˘▾˘~)♪", "♪(＾ᴗ＾)♪"),
    Wow("Surprised", "> whoa!!", "(ﾟoﾟ)!!", "Σ(°△°)", "(◉o◉)"),
    Sad("Missed you", "> missed you", "(╥_╥)", "(;ω;)", "(｡•́︿•̀｡)"),
    Charge("Charging", "> nom nom nom", "(ᵔᴗᵔ)+", "(ᵔᴗᵔ)++", "(ᵔᴗᵔ)+++");

    override val faces = all.toList()
    override val id: String get() = name.lowercase()
    companion object { fun of(id: String?): Mood? = entries.firstOrNull { it.id == id } }
}

/** Things that happen to Dot, each with the face it makes. The defaults are what Dot does out of the box. */
enum class Moment(val label: String, val default: Mood) {
    PickUp("You pick it up", Mood.Happy),
    Message("A message arrives", Mood.Alert),
    Favourite("Your favourite person texts", Mood.Hearts),
    MissedCall("You miss a call", Mood.Sad),
    Song("A song starts", Mood.Music),
    Tap("You double tap it", Mood.Petted),
    Shake("You shake it", Mood.Dizzy),
    LeftBehind("You leave it behind", Mood.Sad),
    Charging("You plug it in", Mood.Charge),
    LowBattery("Its battery is low", Mood.Sleepy);

    val id: String get() = name.lowercase()
}
