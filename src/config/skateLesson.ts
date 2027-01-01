export const SKATE_LESSON = {
  key: "folio.skate.lesson.v1",
  demo: { lead: .86, hold: .36, speed: .43, settle: .56 },
  assist: { speed: .36, charge: .56, secondInput: .72, flipTick: 8, brake: 12, retry: .78 },
  shot: { ease: .78, fade: .32, hold: 1.42, release: .56, settle: .55, between: .91, exit: 1.16 },
  camera: {
    enter: .68, leave: .54, shutter: .22,
    portrait: .72, landscape: 1.18, narrowDistance: 1.31, follow: .57, narrowFollow: .81,
  },
  rounds: [
    {
      move: "ollie", title: "Ollie",
      position: [4.88, 4.89, 180],
      photo: "/media/skate/klodzko-ollie.jpg",
      caption: "My ollie, right here.",
      alt: "Natan popping an ollie in front of the curved wall at Kłodzko skatepark.",
      width: 2730, height: 4096,
      tail: [.379, .783], nose: [.635, .554],
      frame: 11, depth: 2.2,
      eye: [6.7, 1.04, 3.55], focus: [4.88, .49, 4.89],
    },
    {
      move: "kickflip", title: "Kickflip",
      position: [21.06, 12.25, 82],
      photo: "/media/skate/klodzko-kickflip.jpg",
      caption: "My kickflip over this rail.",
      alt: "Natan mid-kickflip above the end of the handrail at Kłodzko skatepark.",
      width: 479, height: 860,
      tail: [.438, .413], nose: [.329, .505],
      frame: 16, depth: .72,
      eye: [22.5, 2.8, 10.48], focus: [21.06, 1.08, 12.01],
    },
  ],
} as const;
