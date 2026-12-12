import { useEffect, useRef, useState } from "react";
import { headerContent, heroContent } from "@/data/content";
import { Back, CopyMail, cv, email, github, Icon } from "./Tools";
import { createGroove } from "./groove";
import "./sideB.css";

function DiscLabel() {
  return (
    <svg viewBox="0 0 220 220" className="disc-label" aria-hidden="true">
      <path id="label-circle" d="M110 110m-91 0a91 91 0 1 1 182 0a91 91 0 1 1-182 0" fill="none"/>
      <circle cx="110" cy="110" r="87" fill="none" stroke="currentColor" />
      <text fontFamily="monospace" fontSize="10" letterSpacing="2">
        <textPath href="#label-circle" textLength="568">NATAN MOKRZYCKI ✳ WROCŁAW ✳ 2026 ✳ NATAN MOKRZYCKI ✳ WROCŁAW ✳ 2026 ✳ </textPath>
      </text>
      <g fill="currentColor">
        <path d="M24 111A86 86 0 0 1 196 111Z" />
        <path d="M24 111H196A86 75 0 0 1 24 111Z" />
      </g>
      <g stroke="#ff5727" fill="none">
        {Array.from({ length: 10 }, (_, i) =>
          <ellipse key={i} cx="110" cy="111" rx="86" ry={7.8 * (i + 1)} strokeWidth="2.7" />
        )}
      </g>
      <circle cx="110" cy="109" r="32" fill="#ff5727"/>
      <text fontFamily="FolioBlack" fontSize="46" textAnchor="middle" x="110" y="126">B</text>
    </svg>
  );
}

function Tonearm() {
  return (
    <div className="tonearm" aria-hidden="true">
      <div className="pivot"><i/></div>
      <div className="stylus"><i/><b/></div>
    </div>
  );
}

function Turntable() {
  const audio = useRef<AudioContext | null>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const hide = () => {
      if (!document.hidden || !audio.current) return;
      void audio.current.suspend();
      setPlaying(false);
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      void audio.current?.close();
      audio.current = null;
    };
  }, []);

  const toggle = async () => {
    try {
      if (!audio.current) {
        audio.current = new AudioContext();
        createGroove(audio.current);
      }
      if (playing) await audio.current.suspend();
      else await audio.current.resume();
      setPlaying(!playing);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  };

  return (
    <div className="turntable" data-playing={playing}>
      <button type="button" className="vinyl" onClick={toggle} aria-label={playing ? "Pause record" : "Play record"}>
        <span className="grooves"/>
        <DiscLabel />
        <span className="spindle"/>
      </button>
      <Tonearm />
      <button type="button" className="play-record" onClick={toggle}>
        <svg viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">
          <path d={playing ? "M3 2h4v14H3zm8 0h4v14h-4z" : "M3 1l14 8-14 8z"}/>
        </svg>
        {failed ? "Try again" : playing ? "Pause" : "Play loop"}
      </button>
    </div>
  );
}

export function SideB({ active, back }: {active: boolean; back: () => void}) {
  return (
    <section className="side-b">
      <div className="sleeve">
        <div className="credits">
          <svg viewBox="0 0 56 34" stroke="currentColor" fill="none" strokeWidth="2.5" aria-hidden="true">
            {[0,1,2,3,4].map(i => <ellipse key={i} cx={14+7*i} cy="17" rx="12" ry="15"/>)}
          </svg>
          <span>{heroContent.title}</span><span>33⅓ RPM</span>
        </div>
        <div className="tracks">
          <h2>Side B</h2>
          <div className="track">
            <a href={headerContent.contact.href}><span>01</span>Send an email <Icon icon="arrow"/></a>
            <div className="track-email"><a href={headerContent.contact.href}>{email}</a><CopyMail/></div>
          </div>
          <div className="track">
            <a href={cv} download><span>02</span>Download CV <Icon icon="down"/></a>
          </div>
          <div className="track">
            <a href={github} target="_blank" rel="noreferrer"><span>03</span>GitHub <Icon icon="arrow"/></a>
          </div>
        </div>
        <div className="runout"><Back back={back}/><span>NM–026 / B</span></div>
      </div>
      {active && <Turntable/>}
    </section>
  );
}
