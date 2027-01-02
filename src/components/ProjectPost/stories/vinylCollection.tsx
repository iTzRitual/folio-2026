import type { Story } from "../types";
import { Picture, Sequence } from "../Frame";
import { projectsData } from "@/data/content";

const project = projectsData.find(item => item.slug === "vinyl-collection")!;
const folder = "/media/projects/vinyl-collection/story/";
const shot = (name: string, alt: string, width = 1840, height = 1150) => ({
  src: folder + name + ".webp", alt, width, height,
});

const shelf = shot("shelf", "Twenty-two vinyl sleeves lined up inside the walnut cabinet beside the desk.", 1760, 1100);
const shelfPhone = shot("shelf-phone", "The record shelf adapted to a vertical phone screen.", 450, 924);
const waxPoster = shot("wax-poster", "Two liquid-filled discs from Quebonafide’s Romantic Psycho fanned out beside the sleeve.", 1440, 900);
const pressings = shot("pressings", "The Prodigy’s three-LP box set in translucent red, yellow and black vinyl.");
const inside = shot("inside", "Pink Floyd’s At Pompeii gatefold opened flat with concert photography and liner notes.", 1760, 1100);
const insidePhone = shot("inside-phone", "The same gatefold spread inspected on a phone.", 450, 924);
const turntable = shot("turntable", "The chosen record spinning on the Audio-Technica turntable beside the shelf.");
const player = shot("player", "The docked Apple Music player open alongside the spinning platter.", 1590, 940);

export const vinylCollection: Story = {
  slug: project.slug,
  title: project.title,
  subtitle: project.contribution,
  role: project.role,
  year: project.year,
  cover: { src: project.preview, width: 1280, height: 800, alt: "Liquid-filled vinyl pressings pulled from their sleeve" },
  link: { href: project.link, label: "Source code" },
  intro: <p>A playlist is easy to skim and easy to forget. I wanted visitors to flip through the actual records sitting beside my desk, slide a disc out of its jacket and drop it on the turntable.</p>,
  chapters: [
    {
      id: "shelf",
      title: "Twenty-two spines",
      image: shelf,
      portrait: shelfPhone,
      children: <>
        <p>Every record in the walnut cabinet is one I actually own — twenty-two pressings measured down to the millimetre. A thin single jacket sits at 4.2 mm, while double gatefolds and The Prodigy’s three-LP box claim noticeably more room on the wood.</p>
        <p>Instead of flat planes, each sleeve is built from folded cardboard geometry with bevelled paper edges, subtle stock wear and printed spines packed into a single shelf sheet. Pulling an album forward casts soft shadows across its neighbours.</p>
        <figure>
          <div data-pair="">
            <Picture shot={shelf} />
            <Picture shot={shelfPhone} />
          </div>
          <figcaption>The full shelf on desktop and phone. Every spine keeps its real thickness and print.</figcaption>
        </figure>
      </>,
    },
    {
      id: "wax",
      title: "Liquid, marble and grooves",
      image: pressings,
      children: <>
        <p>Once a disc leaves its sleeve, a custom GLSL shader takes over. Concentric microgrooves catch light radially as you spin or flip the pressing, shifting specular highlights across nine distinct finishes: classic black, clear, pink, red, yellow, marbled wax, Kraftwerk’s picture disc behind a die-cut window, and two liquid-filled editions.</p>
        <Sequence src={folder + "wax.mp4"} poster={waxPoster} caption="Sliding Quebonafide’s liquid-filled pressings out of the twin sleeve, spinning the grooves and switching to LP 2." />
        <p>For Romantic Psycho’s rose-fluid and smoke-fluid discs, a layered suspension shader drives pigment pockets, haze and meniscus edges inside the clear shell so the liquid drifts organically as the vinyl turns.</p>
        <figure><Picture shot={pressings} /><figcaption>Multi-LP editions fan out in order, letting you pick any disc and flip between sides.</figcaption></figure>
      </>,
    },
    {
      id: "print",
      title: "What lives inside the sleeve",
      image: inside,
      portrait: insidePhone,
      children: <>
        <p>Half the pleasure of owning vinyl is everything tucked between the cardboard. Pressing Inside unfolds hinged gatefolds, flips through printed inner sleeves and credit sheets, and opens full posters — including a lenticular print and double-sided poster sheets.</p>
        <figure>
          <div data-pair="">
            <Picture shot={inside} />
            <Picture shot={insidePhone} />
          </div>
          <figcaption>High-resolution gatefolds, inner sleeves and posters stream through a print cache only when you open an edition.</figcaption>
        </figure>
        <p>Because twenty-two albums add up to dozens of scanned surfaces, the cabinet starts from a compact texture atlas and upgrades individual prints on demand while you inspect.</p>
      </>,
    },
    {
      id: "deck",
      title: "Drop the needle",
      image: turntable,
      children: <>
        <p>Choosing Put on deck carries the active pressing out of the lightbox and lowers it onto the Audio-Technica turntable sitting on top of the cabinet. The platter spins at its real RPM while the jacket leans against the shelf.</p>
        <figure><Picture shot={turntable} /></figure>
        <p>At the same time, a docked player connects the album straight to Apple Music — or accepts local audio files dragged onto the window — and shrinks into a compact pill so your soundtrack keeps playing while you inspect the rest of the room.</p>
        <figure data-inset=""><Picture shot={player} /><figcaption>The docked player stays in sync with whichever pressing is currently spinning on the cabinet.</figcaption></figure>
      </>,
    },
  ],
};
