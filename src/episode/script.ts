// The episode: cast (who speaks with which ElevenLabs voice) and the script, line by line.
// Edit this file, then run `pnpm voiceover`; only changed lines are regenerated.
// Imported by both the Remotion bundle and the Node script, so keep it free of runtime imports.
//
// Text in [square brackets] is a delivery cue for the eleven_v3 model ([whispers], [shouting]…).
// It is not spoken and is left out of the on-screen captions.

export const MODEL_ID = "eleven_v3";

export type SpeakerId = "narrator" | "egor" | "stepan" | "director" | "teacher";

export type CastMember = {
  /** Shown on screen. */
  name: string;
  /** ElevenLabs voice, for reference. */
  voiceName: string;
  voiceId: string;
};

export const cast: Record<SpeakerId, CastMember> = {
  narrator: {
    name: "Рассказчик",
    voiceName: "Daniel (steady broadcaster)",
    voiceId: "onwK4e9ZLuTAKqWW03F9",
  },
  egor: {
    name: "Егор",
    voiceName: "Will (young, relaxed)",
    voiceId: "bIHbv24MWmeRgasZH58o",
  },
  stepan: {
    name: "Степан",
    voiceName: "Callum (husky trickster)",
    voiceId: "N2lVS1w4EtoT3dr4eOWO",
  },
  director: {
    name: "Директор",
    voiceName: "Adam (dominant, firm)",
    voiceId: "pNInz6obpgDQGcFmaJgB",
  },
  teacher: {
    name: "Учительница",
    voiceName: "Alice (clear educator)",
    voiceId: "Xb7hH8MSUJpSbSDYk0k2",
  },
};

export type LocationId =
  | "classroom"
  | "corridor"
  | "restroom"
  | "booth1"
  | "booth2"
  | "booth3"
  | "teacherToilet";

export type EpisodeLine = {
  /** Stable identifier, used for the audio file name. */
  id: string;
  speaker: SpeakerId;
  text: string;
};

export type EpisodeShot = {
  id: string;
  title: string;
  location: LocationId;
  /** Big on-screen caption, part of the joke. */
  onScreen?: string;
  /** Stage direction, not spoken. */
  action?: string;
  /** The class register is missing from the teacher's desk. */
  registerGone?: boolean;
  lines: EpisodeLine[];
};

export const episode: EpisodeShot[] = [
  {
    id: "s1",
    title: "Урок",
    location: "classroom",
    onScreen: "УРОВЕНЬ УГРОЗЫ: ПИЗДЕЦ",
    lines: [
      {
        id: "s1-01",
        speaker: "narrator",
        text: "Это Егор. Егор жил спокойно, пока на третьем уроке столовская котлета не решила выйти обратно. Срочно.",
      },
      {
        id: "s1-02",
        speaker: "egor",
        text: "[whispers] Блядь… только не в школе.",
      },
    ],
  },
  {
    id: "s2",
    title: "Степан",
    location: "classroom",
    onScreen: "СТЕПАН. ПОДСТРЕКАТЕЛЬ. МУДАК",
    lines: [
      {
        id: "s2-01",
        speaker: "narrator",
        text: "А это Степан. Степан — причина всех плохих решений Егора.",
      },
      {
        id: "s2-02",
        speaker: "stepan",
        text: "Чё ты ёрзаешь, засранец? Иди в школьный толчок. Там нормально, я вчера ходил.",
      },
      {
        id: "s2-03",
        speaker: "egor",
        text: "Ты вчера сходил и потом неделю молчал.",
      },
      {
        id: "s2-04",
        speaker: "stepan",
        text: "[mocking] Ссыкло. Иди, я прикрою.",
      },
    ],
  },
  {
    id: "s3a",
    title: "Кабинка первая",
    location: "booth1",
    lines: [
      { id: "s3-01", speaker: "narrator", text: "Кабинка первая." },
      { id: "s3-02", speaker: "egor", text: "Тут нет двери. Вообще." },
      { id: "s3-03", speaker: "stepan", text: "Зато не душно." },
    ],
  },
  {
    id: "s3b",
    title: "Кабинка вторая",
    location: "booth2",
    lines: [
      { id: "s3-04", speaker: "narrator", text: "Кабинка вторая." },
      {
        id: "s3-05",
        speaker: "egor",
        text: "[shouting] Тут всё в ссанине! Какой криворукий дебил сюда целился?!",
      },
      { id: "s3-06", speaker: "stepan", text: "Это я. Я торопился." },
    ],
  },
  {
    id: "s3c",
    title: "Кабинка третья",
    location: "booth3",
    onScreen: "НЕ СМЫТО С 2019 ГОДА",
    lines: [
      { id: "s3-07", speaker: "narrator", text: "Кабинка третья." },
      {
        id: "s3-08",
        speaker: "egor",
        text: "Тут… кто-то уже был. И не смыл. Давно.",
      },
    ],
  },
  {
    id: "s4a",
    title: "Учительский туалет",
    location: "corridor",
    lines: [
      {
        id: "s4-01",
        speaker: "stepan",
        text: "Есть вариант для избранных. Учительский. Там бумага, мыло и никто не срёт мимо.",
      },
      { id: "s4-02", speaker: "egor", text: "Нас же убьют." },
      {
        id: "s4-03",
        speaker: "stepan",
        text: "Тебя убьют. Я на шухере.",
      },
    ],
  },
  {
    id: "s4b",
    title: "Четыре секунды счастья",
    location: "teacherToilet",
    onScreen: "ДИРЕКТОР. ТОЖЕ ЕЛ КОТЛЕТУ",
    action: "Стук в дверь.",
    lines: [
      {
        id: "s4-04",
        speaker: "narrator",
        text: "Егор сел. И впервые за день почувствовал счастье. Ровно четыре секунды.",
      },
      { id: "s4-05", speaker: "director", text: "[shouting] Занято?!" },
      { id: "s4-06", speaker: "egor", text: "[deep voice] Занято!" },
    ],
  },
  {
    id: "s5",
    title: "Бумаги нет",
    location: "teacherToilet",
    action: "Под дверь пролезает классный журнал.",
    lines: [
      {
        id: "s5-01",
        speaker: "egor",
        text: "[whispers] Степан, сука, тут нет бумаги!",
      },
      { id: "s5-02", speaker: "stepan", text: "Держи." },
      {
        id: "s5-03",
        speaker: "egor",
        text: "Это классный журнал, придурок!",
      },
      {
        id: "s5-04",
        speaker: "stepan",
        text: "Там всё равно одни твои двойки.",
      },
      {
        id: "s5-05",
        speaker: "narrator",
        text: "Егор принял взвешенное решение.",
      },
    ],
  },
  {
    id: "s6",
    title: "Класс",
    location: "classroom",
    registerGone: true,
    lines: [
      {
        id: "s6-01",
        speaker: "teacher",
        text: "Кто видел классный журнал?",
      },
      {
        id: "s6-02",
        speaker: "narrator",
        text: "С тех пор у всего класса нет ни одной двойки. «Егор делает». Подписывайся, засранец.",
      },
    ],
  },
];

/** Every spoken line in order, with the voice that speaks it. */
export const allLines = () =>
  episode.flatMap((shot) =>
    shot.lines.map((line) => ({
      ...line,
      voiceId: cast[line.speaker].voiceId,
    })),
  );
