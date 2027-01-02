import type { Story } from "../types";
import { Picture, Sequence } from "../Frame";
import { projectsData } from "@/data/content";

const project = projectsData.find(item => item.slug === "fingerboard")!;
const folder = "/media/projects/fingerboard/story/";
const shot = (name: string, alt: string, width = 1840, height = 1150) => ({
  src: folder + name + ".webp", alt, width, height,
});

const unfoldPoster = shot("unfold-poster", "The Nervous skateboard hanging above the CRT monitor before the desk unfolds.", 1440, 900);
const park = shot("park", "The concrete skatepark unfolded across the studio desk with the board ready to ride.", 1760, 1100);
const parkPhone = shot("park-phone", "Fingerboard on a phone with the virtual thumbstick, balance buttons and swipe flick cue.", 450, 924);
const tricks = shot("tricks", "Popping a kickflip across the plaza while the CRT monitor calls out the trick live.");
const balance = shot("balance", "Holding a manual across the concrete with the acid-green balance gauge active.", 1590, 940);
const crt = shot("crt", "Zoomed directly into the Sony CRT chase camera landing a 180-point kickflip.", 1760, 1100);
const crtPhone = shot("crt-phone", "The zoomed CRT chase camera and touch controls on a phone viewport.", 450, 924);
const builder = shot("builder", "The 3D Park Builder editor showing the full Kłodzko desk course, bowl, skylight tunnel and quarter-pipes.");

export const fingerboard: Story = {
  slug: project.slug,
  title: project.title,
  subtitle: project.contribution,
  role: project.role,
  year: project.year,
  cover: { src: project.preview, width: 1280, height: 800, alt: "The desk skatepark unfolded in front of the studio monitor" },
  link: { href: project.link, label: "Source code" },
  intro: <p>I didn’t want the skateboard above my monitor to sit there as decoration. Click the deck and my desk unfolds into a playable concrete skatepark built from my hometown lines.</p>,
  chapters: [
    {
      id: "unfold",
      title: "Kłodzko on the desk",
      image: park,
      portrait: parkPhone,
      children: <>
        <p>Instead of dropping generic ramps into a void, I modelled the course after the concrete park in Kłodzko where I grew up skating — plaza stairs, hubbas, rails, a pyramid, nitro boost strip, bowl, halfpipe, streetlights and an elevated rooftop gallery.</p>
        <Sequence src={folder + "unfold.mp4"} poster={unfoldPoster} caption="Clicking the Nervous deck drops the park onto the desk in stages and hands control straight to the board." />
        <p>Whenever the board rolls beneath the upper rooftop or glass skylight tunnel, a sightline shader fades the concrete overhead so you never lose sight of your landing.</p>
        <figure>
          <div data-pair="">
            <Picture shot={park} />
            <Picture shot={parkPhone} />
          </div>
          <figcaption>Desktop keyboard and mouse flicks switch to a thumbstick, manual buttons and swipe tricks on touch screens.</figcaption>
        </figure>
      </>,
    },
    {
      id: "deck",
      title: "Seven plies and twenty flips",
      image: tricks,
      children: <>
        <p>The board itself is my own Nervous deck — seven-ply maple, charcoal griptape, green wheels and articulated trucks that carve visually into every turn. Rather than playing canned animations, a fixed-step physics loop resolves wheel contact, ramp transitions, coping catches, wall rides and rail grinds with metal sparks.</p>
        <figure><Picture shot={tricks} /></figure>
        <p>Twenty flip tricks — from kickflips and pop shove-its to tre flips, laser flips, double flips and late flips — chain naturally into manuals and grinds, each governed by a live balance gauge and playable with keyboard chords, mouse swipe trails, touch gestures or a gamepad.</p>
        <figure data-inset=""><Picture shot={balance} /><figcaption>Manuals and grinds bring up a vertical balance meter while keeping your combo multiplier alive.</figcaption></figure>
      </>,
    },
    {
      id: "broadcast",
      title: "Live on the CRT",
      image: crt,
      portrait: crtPhone,
      children: <>
        <p>Riding from across the desk gives you the whole park at a glance, but skating feels different low behind the tail. While you play, a second chase camera tracks the wheels and renders live onto the Sony CRT monitor — complete with a score bar, combo counter and instant trick replay.</p>
        <figure>
          <div data-pair="">
            <Picture shot={crt} />
            <Picture shot={crtPhone} />
          </div>
          <figcaption>Hit C at any point to pull straight into the CRT screen without interrupting your run.</figcaption>
        </figure>
        <p>Switching views keeps the exact same physics session running underneath; only the camera and monitor feed resolution step up when the CRT fills the frame.</p>
      </>,
    },
    {
      id: "builder",
      title: "Surveying the concrete",
      image: builder,
      children: <>
        <p>Transitions only feel right when ramp radii, roll-ins and deck clearances agree to the centimetre. To dial in the Kłodzko lines and experiment with new courses like Alamosa, I built an interactive Park Builder with isometric 3D, top-down and elevation views alongside the portfolio.</p>
        <figure><Picture shot={builder} /><figcaption>Park Builder lets me lay out bowls, quarters, rails, stairs and nitro strips before exporting them into the game.</figcaption></figure>
        <p>Every surface pairs its geometry with procedural Web Audio — filtered rolling noise that scales with wheel speed, wood pop transients, metallic grind scrapes and heavier impacts when you drop off the upper deck.</p>
      </>,
    },
  ],
};
