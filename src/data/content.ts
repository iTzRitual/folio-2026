export const fallbackContent = {
    label: "Portfolio",
    renderer: "The interactive view couldn't load. Scroll down to explore the portfolio, or get in touch using the contact link above.",
    noJavaScriptBefore: "This website relies heavily on JavaScript. For the full interactive experience, please",
    noJavaScriptAction: "enable JavaScript",
    noJavaScriptAfter: "and refresh the page. Otherwise, simply scroll down to view the most essential information.",
} as const;

export const heroContent = {
    title: "Natan Mokrzycki",
    subtitle:
        "Bridging the gap between performance and high-end visual aesthetics.",
    professions: ["Frontend Engineer", "Creative Technologist"],
    scrollHint: "Scroll to explore CV",
} as const;

export const headerContent = {
    coordinates: "51.10°N 17.03°E",
    availability: "Available for work",
    themeOptions: ["Light", "Dark"] as const,
    themeSeparator: "/",
    timeZone: "Europe/Warsaw",
    contact: {
        label: "Contact",
        cvLabel: "CV & Contact",
        href: "mailto:hello@natanmokrzycki.com",
    },
} as const;

export type ThemeOption = (typeof headerContent.themeOptions)[number];

export const contactSheet = {
    email: "n.mokrzycki@icloud.com",
    pdf: "/cv/natan-mokrzycki.pdf",
    pages: [
        "/cv/natan-mokrzycki.webp",
        "/cv/natan-mokrzycki-2.webp",
        "/cv/natan-mokrzycki-3.webp",
    ],
    links: [
        { label: "Portfolio", href: "https://folio-2026-alpha.vercel.app/", left: 220, width: 50 },
        { label: "GitHub", href: "https://github.com/iTzRitual", left: 276, width: 41 },
        { label: "LinkedIn", href: "https://www.linkedin.com/in/natanmokrzycki/", left: 323, width: 50 },
    ],
} as const;

export const contactMessages = {
    portrait: "/images/cv-portrait.jpg",
    greeting: "Hey, I’m Natan 👋",
    prompt: "What’s on your mind?",
    followUp: "What’s the best email to reach you?",
    suggestions: [
        { label: "A project", text: "Hey Natan, I’d love to work with you on " },
        { label: "A job offer", text: "Hi Natan, we’re hiring for " },
        { label: "Just saying hi", text: "Hey Natan! I wanted to say " },
    ],
    subject: "Hello from your portfolio",
} as const;

const galacticRole = "Co-founder, UI/UX Designer & Frontend Developer";

const teachingRole = ["High School", "Computer Science Teacher"] as const;

export const experienceData = [
    {
        company: "Nowa Łukasz Walter",
        href: "https://walter.pl/",
        logo: "/media/experience/walter.png",
        duration: "2018 – Present",
        story: [
            { lead: "I joined at 17 to work in", focus: "e-commerce,", year: "2018" },
            { lead: "moved from", focus: "custom storefronts", year: "2020" },
            { lead: "to", focus: "frontend engineering", year: "2024" },
            { lead: "and now build", focus: "full-stack apps.", year: "2026" },
        ],
    },
    {
        company: "micro1",
        href: "https://www.micro1.ai/",
        logo: "/media/experience/micro1.png",
        duration: "2026 – Present",
        position: "Senior AI Trainer",
        note: "(contract)",
    },
    {
        company: "Medical",
        href: "https://liceum.klodzko.pl/",
        logo: "/media/experience/medical.svg",
        duration: "2023 – 2025",
        position: teachingRole.join(" "),
        positionLines: teachingRole,
    },
    {
        company: "Galactic Reborn",
        logo: "/media/experience/galactic-reborn.png",
        duration: "2023 – 2024",
        story: [
            { lead: "As a", focus: "co-founder," },
            { lead: "I gave", focus: "Galactic Reborn" },
            { lead: "its", focus: "visual identity" },
            { lead: "and helped turn my", focus: "designs into code.", keepTogether: true },
        ],
    },
] as const;

export const projectCaptions = {
    magscan: "Warehouse Mobile App",
    "galactic-reborn": "Litepaper",
    "folio-2026": "You’re here",
    "vinyl-collection": "3D Record Shelf",
    fingerboard: "Desk Skatepark",
    sparkball: "",
    "gears-of-war-edits": "",
} as const;

export const STORY_PROJECT_SLUGS = [
    "folio-2026",
    "vinyl-collection",
    "fingerboard",
] as const;

export function hasProjectStory(slug: string): boolean {
    return (STORY_PROJECT_SLUGS as readonly string[]).includes(slug);
}

export const projectsData = [
    {
        name: "MagScan - Warehouse Mobile App",
        link: "https://github.com/iTzRitual/commercial-portfolio#-magscan--mobile-warehouse-management",
        preview: "/media/projects/magscan/teaser.webp",
        loop: "/media/projects/magscan/teaser.mp4",
        slug: "magscan",
        title: "MagScan",
        contribution: "Built an offline warehouse app",
        credit: "App design & development",
        caption: "I built the mobile app so warehouse staff can keep picking orders without Wi-Fi.",
        role: "Product UI & Frontend",
        year: "2026",
        stack: "React Native · TypeScript · SQLite",
        lede: "A warehouse picking demo that follows one order across three devices.",
        body: [
            "I designed the interface and built the React Native app for phones and Zebra terminals. MagScan stores warehouse data locally in SQLite so workers can keep picking orders even when the Wi-Fi drops between aisles.",
            "For the website demo, I put the terminal between an Android phone and an iPhone. The phones show what the camera sees while the terminal keeps the order in view, so you can follow what changes after each scan.",
        ],
    },
    {
        name: "Galactic Reborn",
        link: "https://github.com/iTzRitual/galactic-reborn-rework-2026/tree/legacy-23",
        litepaper: "https://github.com/user-attachments/assets/19bc6203-9144-4b9c-a2d4-a37a2a7a7c18",
        preview: "/media/projects/galactic-reborn/teaser.webp",
        loop: "/media/projects/galactic-reborn/showcase.mp4",
        slug: "galactic-reborn",
        title: "Galactic Reborn",
        contribution: "Designed game UI and branding",
        credit: "Identity & game UI",
        caption: "I gave our game its visual identity, designed its first screens and helped build the landing page.",
        role: galacticRole,
        year: "2023 — 2024",
        stack: "React · TypeScript · Material UI · Figma",
        lede: "A landing page for a strategy game that starts with one planet and grows into a race across the galaxy.",
        body: [
            "Four of us set out to build a Web3 strategy game. I wrote user stories and designed the first game screens. I also helped the team build the homepage in React.",
            "A ship hangs over the edge of a planet on the first screen. As you scroll, the artwork moves to the other side and makes room for the first decisions a player faces, from building a fleet to choosing allies.",
            "I also designed the litepaper. Its flowchart connects the decisions players make each turn, and the economy diagrams trace where Galactic Credits come from and how players spend them.",
        ],
    },
    {
        name: "Folio 2026",
        link: "https://github.com/iTzRitual/folio-2026",
        preview: "/media/projects/folio-2026/teaser.webp",
        loop: "/media/projects/folio-2026/teaser.mp4",
        slug: "folio-2026",
        title: "Folio 2026",
        contribution: "Rendered this line in WebGL",
        credit: "Design & WebGL",
        caption: "I built the page you’re reading inside a 3D scene, right down to the lettering.",
        role: "Design & Engineering",
        year: "2026",
        stack: "Next.js · React Three Fiber · GSAP",
        lede: "A portfolio that looks like a flat website and is not one.",
        body: [
            "Every line of the desktop interface is drawn inside a WebGL canvas. The DOM behind it exists only as a scroll spacer and as the accessible twin of the text you are reading, kept in sync to the pixel so selection, search and screen readers still work.",
            "The wager was that a site can be built out of shaders without announcing it. No entrance flourish, no parallax for its own sake — the surface only starts behaving like an object once you touch it.",
        ],
    },
    {
        name: "Vinyl Collection",
        link: "https://github.com/iTzRitual/folio-2026",
        preview: "/media/projects/vinyl-collection/teaser.webp",
        loop: "/media/projects/vinyl-collection/teaser.mp4",
        slug: "vinyl-collection",
        title: "Vinyl Collection",
        contribution: "Digitized my 22 vinyl records",
        credit: "3D & Shaders",
        caption: "I scanned my 22 records into a 3D shelf where sleeves open and wax spins on deck.",
        role: "3D & Shader Engineering",
        year: "2026",
        stack: "Three.js · GLSL · WebGL · Apple Music",
        lede: "Twenty-two records from my actual shelf, folded into cardboard geometry and shader wax.",
        body: [
            "Every sleeve in the studio cabinet matches a real record I own — measured to the millimetre across single jackets, hinged gatefolds, die-cut windows and multi-LP box sets. Opening a pressing streams its inner sleeves, inserts and posters on demand.",
            "Custom GLSL shaders render radial microgrooves across nine vinyl finishes including translucent, marbled and liquid-filled pressings. Put any record on the turntable and the platter spins while Apple Music or local audio takes over.",
        ],
    },
    {
        name: "Fingerboard",
        link: "https://github.com/iTzRitual/folio-2026",
        preview: "/media/projects/fingerboard/teaser.webp",
        loop: "/media/projects/fingerboard/teaser.mp4",
        slug: "fingerboard",
        title: "Fingerboard",
        contribution: "Built a skatepark on my desk",
        credit: "3D Physics & Audio",
        caption: "I turned my desk into a playable skatepark built from my hometown concrete lines.",
        role: "3D Physics, Game & Audio",
        year: "2026",
        stack: "Three.js · TypeScript · Custom Physics · Web Audio",
        lede: "Pick up the skateboard above my monitor and my hometown skatepark unfolds across the desk.",
        body: [
            "Clicking my Nervous deck unfolds a concrete skatepark modelled on the real Kłodzko spot — stairs, hubbas, ledges, a bowl, halfpipe, nitro strip and an upper skylight gallery that fades out whenever it crosses the camera sightline.",
            "A custom fixed-step physics loop resolves twenty flip tricks, grinds with sparks, coping catches and manuals with procedural Web Audio, while a second chase camera broadcasts your run and live scoreboard onto the Sony CRT.",
        ],
    },
    {
        name: "Sparkball",
        link: "https://youtu.be/UQ-LbTXWQTM",
        linkLabel: "Watch video",
        preview: "/media/projects/sparkball/teaser.webp",
        loop: "/media/projects/sparkball/teaser.mp4",
        slug: "sparkball",
        title: "Sparkball",
        contribution: "Edited Vexa’s gameplay spotlight",
        credit: "Page design & video editing",
        caption: "I designed Kana’s character page and edited the gameplay spotlight for Vexa.",
        role: "UI & Motion Design",
        year: "2025",
        stack: "Figma · After Effects",
        lede: "Two ways to meet a Sparkball champion, from a character page to a match in motion.",
        body: [
            "I designed a page for Kana, the interdimensional chef who fights with a kitchen knife. Her portrait fills the opening screen. The abilities panel pairs each skill with a gameplay clip so you can see exactly what a swing of that enormous blade does.",
            "For Vexa’s Champion Spotlight, I cut between character animation and plays on the field. The skill bar stays in view as Phaser Beam, Gravity Well and Black Hole come into play, connecting each icon to the effect it triggers.",
        ],
    },
    {
        name: "Gears of War Edits",
        link: "https://www.youtube.com/watch?v=kPjAm-clDG0&t=84s",
        preview: "/media/projects/gears-of-war-edits/teaser.webp",
        loop: "/media/projects/gears-of-war-edits/teaser.mp4",
        slug: "gears-of-war-edits",
        title: "Gears of War Edits",
        contribution: "Matched shots across maps",
        credit: "Gameplay montage",
        caption: "I cut my Gears of War clips to the beat, matching shots across different maps.",
        role: "Video editing",
        year: "2018 & 2021",
        stack: "Gears of War 4 · Gears 5",
        lede: "I learned to edit by cutting together my Gears of War clips.",
        body: [
            "My favourite part was finding a way to carry a movement across a cut. Watch the scope halfway through the second sequence. By the time the camera pulls back, you’re on a different map.",
            "This loop brings together two montages I posted as RitualHRS, three years apart.",
        ],
    },
] as const;

export const controllerConfigurator = {
    name: "Controller Configurator",
    link: "https://github.com/iTzRitual/r3f-controller-configurator-2025",
    preview: "/media/projects/controller-configurator/teaser.webp",
    loop: "/media/projects/controller-configurator/teaser.mp4",
    slug: "controller-configurator",
    title: "Controller Configurator",
    role: "Solo build",
    year: "2025",
    stack: "React Three Fiber · Draco · Zustand",
    lede: "A real-time controller configurator that renders like a product shot.",
    body: [
        "Twelve interchangeable parts, six finishes and a live price, all resolved against one Draco-compressed mesh. Material swaps happen on the GPU rather than by re-uploading geometry, which is what keeps the configurator responsive on a laptop.",
        "The hard part was never the 3D. It was making a spec sheet feel like a spec sheet while the thing it describes is spinning next to it, and keeping the two in agreement at every step.",
    ],
} as const;

export const caseStudies = [...projectsData, controllerConfigurator] as const;

export const cvPreviewActions = {
    video: "Play preview ↗",
    litepaper: "Open litepaper ↗",
} as const;

export const cvProjectNames = projectsData.map((item) =>
    [item.title, projectCaptions[item.slug]].filter(Boolean).join("litepaper" in item ? " + " : " – "),
);

export const orbitProjects = projectsData;

export const PROJECT_ORBIT_MEDIA = {
    columns: 1,
    rows: orbitProjects.length,
    preview: "/media/projects/orbit/teaser.webp",
    loop: "/media/projects/orbit/teaser.mp4",
} as const;

export type CaseStudy = (typeof caseStudies)[number];

export const PROJECT_PREVIEW_SOURCES = projectsData.map(
    (project) => project.preview,
);

export const PROJECT_LOOP_SOURCES = projectsData.reduce<
    Record<string, string | undefined>
>((sources, project) => {
    sources[project.preview] = project.loop;
    return sources;
}, {});
export const thesisAppendix = {
    project: controllerConfigurator,
    href: "https://r3f-controller-configurator-2025.vercel.app/",
    label: "Appendix A",
    description: "I modeled the controller in Blender and built the configurator in Three.js.",
} as const;

export const educationData = [
    {
        id: "master",
        institution: "DSW University of Lower Silesia",
        degree: "Master’s degree",
        field: "Creative Media",
        specialization: "3D Animation",
        year: "2025",
        grade: "4.93",
        honors: true,
        title: "The use of 3D technology in the design and creation of websites.",
        file: "Creative-Media",
        entry: 107,
        pages: 113,
        chapters: [[1, "Title page"], [2, "Contents"], [4, "Introduction"], [6, "3D on the web"],
            [16, "Design process"], [29, "Challenges"], [51, "Case studies"], [99, "Conclusions"],
            [102, "Appendix A"], [107, "Configurator"], [109, "References"]],
    },
    {
        id: "bachelor",
        institution: "WSB Merito University Wrocław",
        degree: "Bachelor of Engineering",
        field: "Computer Science",
        specialization: "Mobile Application Engineering",
        year: "2024",
        grade: "4.86",
        honors: false,
        title: "Design and implementation of a mobile personal finance management application with an integrated receipt collection system.",
        file: "Computer-Science",
        entry: 31,
        pages: 46,
        chapters: [[1, "Title page"], [2, "Contents"], [3, "Introduction"], [6, "Market research"],
            [16, "Technology"], [23, "Implementation"], [31, "Receipt scanning"],
            [43, "Conclusions"], [44, "References"]],
    },
] as const;

export type Thesis = typeof educationData[number];

export const achievementsData = [
    {
        name: "micro1 Frontier Engineering Challenge",
        year: "2026",
        rank: "Top 50",
        recognition: "Recognized submission",
        project: "Blackhole",
        description: "A personal inbox that saves things locally, without asking you to sort them first.",
        link: "https://github.com/iTzRitual/blackhole-micro1-hackereath",
    },
] as const;

export const coursesData = [
    {
        title: "aiforui.dev - AI for Designers and Engineers",
        short: "AI for UI",
        href: "https://aiforui.dev/",
        issuer: "Emil Kowalski",
        date: "In progress",
    },
    {
        title: "WebGPU & TSL",
        description: "Real-time shader workflows",
        href: "https://threejs-journey.com/webgpu-tsl",
        issuer: "Bruno Simon",
        date: "In progress",
    },
    {
        title: "Three.js Journey – Creative 3D Web Development",
        short: "Three.js Journey",
        href: "https://threejs-journey.com/",
        issuer: "Bruno Simon",
        date: "In progress",
    },
    {
        title: "Animations on the Web - Advanced Interactions",
        short: "Animations on the Web",
        href: "https://animations.dev/",
        issuer: "Emil Kowalski",
        date: "2026",
    },
    {
        title: "Enterprise React & Architecture",
        href: "https://zrozumiecreact.pl/",
        issuer: "zrozumiecreact.pl",
        date: "2026",
    },
    {
        title: "Front-End & Business – Corporate Workflows",
        short: "Front-End & Business",
        href: null,
        issuer: "Accenture",
        date: "2024",
    },
    {
        title: "Web Penetration Testing – Security Audit & Pentesting",
        short: "Web Penetration Testing",
        href: null,
        issuer: "EY",
        date: "2023",
    },
] as const;

const [ai, shaders, journey, animations, react, business, security] = coursesData;

export const courseTopics = [
    { name: "Creative coding", image: "/courses/knot.webp", teacher: shaders.issuer, courses: [shaders, journey] },
    { name: "Interfaces & motion", image: "/courses/layers.webp", teacher: ai.issuer, courses: [ai, animations] },
    { name: "Engineering & security", image: "/courses/cube.webp", teacher: null, courses: [react, business, security] },
] as const;

export const bioOpening = [
    "At 17, I joined a company that didn’t have a web team. A month later, I was the web team.",
    "I’d sit down with shop owners, then design, build and look after their online stores.",
] as const;

export const bioVariants = {
    narrative: [
        bioOpening.join(" "),
        "Awwwards was where I first saw people treat a website like a work of art. Then I found Bruno Simon’s portfolio and got to play inside one.",
        "One day I’d love to have a portfolio full of sites like that.\nI figured I’d start with the portfolio.",
    ],
    manifesto: [
        "I build interfaces that behave like objects, not documents.",
        "Ten years between commercial ecommerce and real-time 3D.",
        "I care about the frame budget as much as the typography.",
        "Currently exploring WebGPU and procedural geometry.",
    ],
    facts: [
        "Based in / Wrocław, Poland",
        "Focus / Real-time 3D, WebGL, creative frontend",
        "Toolkit / React, Three.js, GSAP, Blender",
        "Open to / Freelance and full-time roles",
        "Contact / hello@natanmokrzycki.com",
    ],
} as const;

export const bioImage = {
    src: "/images/natan_bio.JPG",
    alt: "Natan Mokrzycki standing on a beach at night, city lights behind him",
} as const;

export const bioLineBreaks: ReadonlyMap<string, readonly string[][]> = new Map([
    [bioOpening[0], [
        ["A month"],
        ["that didn’t", "A month"],
        ["that didn’t", "A month", "was the web"],
        ["a company", "have a web team.", "A month", "was the web"],
        ["a company", "a web team.", "A month", "was the web"],
    ]],
    [bioOpening[1], [["then design"], ["build and"], ["then design", "look after"]]],
    [bioVariants.narrative[0], [
        ["A month", "then design"],
        ["A month", "I’d sit", "build and"],
        ["that didn’t", "A month", "I’d sit", "build and"],
        ["that didn’t", "I was the web", "with shop owners", "look after"],
    ]],
    [bioVariants.narrative[1], [
        ["Then I found"],
        ["like a work", "and got"],
        ["treat a website", "Bruno Simon’s"],
        ["people treat", "Then I found", "and got"],
    ]],
]);

export type BioVariant = keyof typeof bioVariants;

export const DEFAULT_BIO_VARIANT: BioVariant = "narrative";

export const bioData = bioVariants[DEFAULT_BIO_VARIANT];

export const skillsData = [
    {
        label: "Web",
        focus: "Frontend development",
        line: "Frontend is my home base. I build e-commerce sites and full-stack web apps. My work also spans design, mobile and 3D.",
    },
    {
        label: "Design",
        focus: "Interface design",
        line: "I turn conversations with clients into prototypes they can click through before we start building.",
    },
    {
        label: "Mobile",
        focus: "Mobile apps",
        line: "I build apps for iOS and Android, from the screens you tap to the logic that keeps your data in sync.",
    },
    {
        label: "3D",
        focus: "Interactive 3D",
        line: "I use light, materials and motion to give 3D objects a sense of weight, whether you’re watching an animation or moving them yourself.",
    },
    {
        label: "Video",
        focus: "Video editing",
        line: "I used to cut gameplay to music. I edit less often now, but that sense of rhythm still shapes how my work feels.",
    },
    {
        label: "Tools",
        focus: "Custom tools",
        line: "I ask clients what they wish their software could do. Then I build it.",
    },
    {
        label: "AI",
        focus: "Applied AI",
        line: "I use AI every day to explore ideas and write code. I also build it into custom tools and the software teams already use.",
    },
] as const;
