import { projectsData } from "./content";

type Project = (typeof projectsData)[number];

export type AuditFrame = {
    still: `/media/projects/${string}.webp`;
    alt: string;
    title: string;
    caption: string;
};

type Audit = {
    split: number;
    cover?: string;
    coverAlt: string;
    intro: string;
    frames: readonly [AuditFrame, AuditFrame];
    question: string;
    challenge: string;
    decision: string;
    test: string;
    linkLabel: string;
};

const projectAudit = {
    magscan: {
        split: 3,
        coverAlt: "A Zebra terminal showing the order list between an Android phone and an iPhone.",
        intro: "I built a picking app for the stretch of warehouse aisle where the Wi-Fi cuts out.",
        frames: [
            {
                still: "/media/projects/magscan/honey.webp",
                alt: "The camera frames a barcode on a jar. The terminal shows one of eight items confirmed.",
                title: "A jar of honey",
                caption: "I put the camera feed on the left and the order in the middle. That way you can watch the barcode come into focus and still see how many jars are left to pick.",
            },
            {
                still: "/media/projects/magscan/confirmation.webp",
                alt: "The same order now has zero items left. A summary lists the picked quantities above the send button.",
                title: "The last scan",
                caption: "I kept the order on the Zebra terminal for the whole demo. When the list runs out, the picker can check each quantity against the jars in front of them before sending the order.",
            },
        ],
        question: "Can I trust the count?",
        challenge: "If the Wi-Fi drops just after a scan, a picker has to decide whether to scan that jar again. A second scan could throw off the count.",
        decision: "I designed the screens and built the React Native app for phones and Zebra terminals. I store warehouse data in SQLite on the device so picking can continue offline.",
        test: "I’d cut the connection just after a scan and ask the picker what to do next. If they reach for the same jar, I’d try a “Saved on this device” message beside the count.",
        linkLabel: "Read the MagScan project notes",
    },
    "galactic-reborn": {
        split: 8,
        coverAlt: "A ship above the curve of a planet on the Galactic Reborn homepage.",
        intro: "Four of us started a strategy game. I gave it a visual identity and designed the first screens a player would see.",
        frames: [
            {
                still: "/media/projects/galactic-reborn/flight.webp",
                alt: "The fleet fills the right side of the homepage with room for the story on the left.",
                title: "Across the fold",
                caption: "I helped build the landing page in React. The opening ship sits on the left. As you scroll, the fleet moves across the page and makes room for the first choices a player faces.",
            },
            {
                still: "/media/projects/galactic-reborn-litepaper/map.webp",
                alt: "A flowchart branches from a home planet into building, research and trade.",
                title: "One turn on paper",
                caption: "I also designed the litepaper. I drew a route from the player’s home planet through a turn, with branches for building, trading and researching technology.",
            },
        ],
        question: "What do I do first?",
        challenge: "A player starts with one planet. By the time the landing page introduces fleets and alliances, it’s easy to lose sight of that first turn.",
        decision: "I wrote user stories for the early game screens and mapped the decisions in the litepaper. The arrows let a reader follow one choice through to the next.",
        test: "I’d ask a new reader to trace a route from their first planet to a fleet. If they lose the thread, I’d add a worked example beside the diagram.",
        linkLabel: "Explore the original build",
    },
    "folio-2026": {
        split: 5,
        cover: "/media/projects/folio-2026/opening.webp",
        coverAlt: "A glass skull between my first and last names.",
        intro: "I drew my portfolio inside a 3D scene, right down to the letters you can select.",
        frames: [
            {
                still: "/media/projects/folio-2026/opening.webp",
                alt: "My name in white on either side of the glass skull.",
                title: "The opening line",
                caption: "I drew my name in the same scene as the glass skull. That lets the letters bend in the glass as you move the model.",
            },
            {
                still: "/media/projects/folio-2026/work.webp",
                alt: "The same title at the top of the page above Experience and Featured Projects.",
                title: "The same letters",
                caption: "As the page scrolls, I move my name to the top and keep it there. The projects pass underneath. Each line in the scene has a matching line of HTML so you can select the words.",
            },
        ],
        question: "Where does a line end?",
        challenge: "If the browser wraps a sentence one word earlier than the canvas, a selection can land on the wrong line.",
        decision: "I measure the copy once the font is ready and give both versions the same line breaks. The HTML also gives screen readers and browser search access to the text.",
        test: "I’d zoom in until the biography wraps, then drag across two lines and copy them. I’d check the first and last words against the visible selection.",
        linkLabel: "View the portfolio source",
    },
    sparkball: {
        split: 5,
        coverAlt: "Kana, the chef in Sparkball, carrying a kitchen knife across her shoulders.",
        intro: "I designed Kana’s character page and cut Vexa’s spotlight around three plays on the field.",
        frames: [
            {
                still: "/media/projects/sparkball/ring.webp",
                alt: "A purple beam crosses the pitch as the first icon lights up under Phaser Beam.",
                title: "Phaser Beam",
                caption: "On Kana’s page I paired each ability with a gameplay clip. For Vexa’s spotlight I had to make that connection in a moving shot. Watch the first icon as the beam crosses the pitch.",
            },
            {
                still: "/media/projects/sparkball/orbit.webp",
                alt: "The second icon is highlighted under Gravity Well with opponents grouped on the pitch.",
                title: "Gravity Well",
                caption: "I kept the skill bar in the same place across the cut. The highlight moves one slot to the right as Gravity Well pulls the action into a cluster.",
            },
        ],
        question: "Can you call the play?",
        challenge: "The beam draws the eye across the field. The next skill starts at the bottom of the screen, where a new viewer might miss it.",
        decision: "I kept Vexa’s icons in view through Phaser Beam, Gravity Well and Black Hole. Each skill gets a name and a highlighted slot to connect it to the play.",
        test: "I’d pause the edit after Gravity Well and ask a first-time viewer to point to its icon. If they hesitate, I’d bring the highlight in a few frames earlier.",
        linkLabel: "Watch Vexa’s spotlight",
    },
    "gears-of-war-edits": {
        split: 8,
        coverAlt: "A player holding a bright green weapon in a snow-covered street.",
        intro: "I learned to edit by cutting together my own Gears of War clips. My favourite cut hides inside a scope.",
        frames: [
            {
                still: "/media/projects/gears-of-war-edits/scope.webp",
                alt: "Through a circular scope, a stone bridge sits behind the crosshairs.",
                title: "The bridge",
                caption: "I posted two montages as RitualHRS, three years apart. This shot comes from the second sequence. Look through the centre of the scope at the stone arches.",
            },
            {
                still: "/media/projects/gears-of-war-edits/bridge.webp",
                alt: "The scope pulls away to reveal trees and a low brick wall on another map.",
                title: "A different map",
                caption: "I cut while the scope still fills the frame. By the time it pulls back, the bridge has gone and the shot carries on in front of a brick wall.",
            },
        ],
        question: "Can you spot the cut?",
        challenge: "I wanted the eye to follow one movement across two maps. A jump in the scenery could draw attention away from the shot.",
        decision: "I used the circle of the scope to hold the centre of the frame steady while I switched clips. The new surroundings come into view on the pullback.",
        test: "I’d try a second edit with the cut a few frames later. I’d ask viewers to tap when they spot the new map and check how often they tap before the scope lifts.",
        linkLabel: "Watch the montage",
    },
} as const satisfies Record<Project["slug"], Audit>;

export function getProjectAudit(project: Project) {
    const study: Audit = projectAudit[project.slug];
    const index = projectsData.findIndex(item => item.slug === project.slug);
    return {
        ...study,
        cover: study.cover ?? project.preview,
        leftTitle: project.title.slice(0, study.split),
        rightTitle: project.title.slice(study.split),
        year: project.year.replace(/\s*\u2014\s*/, "–"),
        position: index + 1,
        next: projectsData[(index + 1) % projectsData.length],
    };
}
