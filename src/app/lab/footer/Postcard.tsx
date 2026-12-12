import { useState } from "react";
import { headerContent, heroContent } from "@/data/content";
import { Back, CopyMail, cv, email, github, Icon } from "./Tools";
import "./postcard.css";

function Postage() {
  const [stamp, setStamp] = useState(0);
  return (
    <button className="postage" type="button" aria-label="Change postage stamp" title="Change postage stamp"
      onClick={() => setStamp(s => (s + 1) % 3)}>
      <svg viewBox="0 0 128 150" key={stamp} aria-hidden="true">
        <rect width="128" height="150" fill={["#d84224","#274a9d","#176449"][stamp]} />
        <g fill="#fff6d8">
          <text x="8" y="23" fontFamily="FolioBlack" fontSize="19">PL</text>
          <text x="119" y="22" textAnchor="end" fontSize="14" fontFamily="monospace">26</text>
          {stamp === 0 && <>
            <circle cx="60" cy="68" r="36" />
            <path fill="#d94225" d="M25 94V67l10-17 10 17v25h6V77h9v-9h7V58l4-16 3 16v9h5v-8l5-25 5 25v9h10v45H27z"/>
            <g stroke="currentColor">
              <path d="M0 104h14V85h10V67l10-21 11 21v19h8l6 8V76h4V60l4-21 5 21v14h4V55l5-26 5 26v28l10-13 9 13v13h10V79h7v25h6v17H0Z"/>
              <path d="M34 50V32m33 12V29m14 6V22" strokeWidth="2"/>
            </g>
            <path d="M32 77v-8h4v8zm0 12v-8h4v8zm34-20v-8h2v8zm14-4v-8h2v8zM0 107l36-1-18 4 57-3-7 4 60-5v10H0Z" fill="#db472b"/>
            <path d="M0 112h128v2H0zm0 5h128v3H0z"/>
          </>}
          {stamp === 1 && <>
            <circle cx="64" cy="74" r="43" fill="#efbc3c"/>
            <g transform="rotate(-18 64 74)">
              <rect x="21" y="42" width="86" height="60" rx="8"/>
              <rect x="26" y="48" width="58" height="47" rx="9" fill="#1b336f"/>
              <circle cx="95" cy="74" r="5" fill="#1b336f"/>
              <path d="M30 74h12l5-14 8 24 6-16 6 6h13" stroke="white" fill="none" strokeWidth="3" />
              <path d="M89 54h12v4H89zm0 35h12v4H89z" fill="#1b336f"/>
            </g>
          </>}
          {stamp === 2 && <>
            <circle cx="64" cy="74" r="44" />
            <circle cx="64" cy="74" r="37" fill="none" stroke="#176449" strokeDasharray="1 3" strokeWidth="8"/>
            <circle cx="64" cy="74" r="19" fill="#dc4421" />
            <circle cx="64" cy="74" r="4" />
          </>}
          <text x="64" y="141" textAnchor="middle" fontSize="13" letterSpacing="2" fontFamily="FolioBlack">WROCŁAW</text>
        </g>
      </svg>
    </button>
  );
}

function Cancellation() {
  return (
    <svg viewBox="0 0 240 110" className="postmark" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path id="postmark-circle" d="M19 54a36 36 0 1 1 72 0a36 36 0 1 1-72 0" stroke="none"/>
      <circle cx="55" cy="54" r="49" />
      <circle cx="55" cy="54" r="30" />
      <path d="M10 40h90m-91 27h91" />
      <g fill="currentColor" stroke="none" fontFamily="monospace" fontWeight="bold">
        <text fontSize="12" letterSpacing="2.2"><textPath href="#postmark-circle" startOffset="6%">WROCŁAW ★ POLSKA ★</textPath></text>
        <text x="55" y="59" fontSize="16" textAnchor="middle">2026</text>
      </g>
      {[0,1,2,3,4,5].map(i => <path key={i} transform={`translate(0 ${i * 10})`} d="M109 25q17 -10 33 0t33 0t33 0t31 0"/>)}
    </svg>
  );
}

export function Postcard({ back }: { back: () => void }) {
  return (
    <section className="postcard">
      <div className="letter">
        <div className="message">
          <div className="airmail">
            <svg viewBox="0 0 40 30" fill="currentColor" aria-hidden="true"><path d="m2 8 5-1 6 6 7-1-6-11h5l11 11h7q6 3 0 6h-7L19 29h-5l6-11-7-1-6 6H2l3-8z" /></svg>
            <span>BY AIR MAIL<br/>PAR AVION</span>
          </div>
          <h2>Drop me<br/><em>a line.</em></h2>
          <svg className="ink" viewBox="0 0 350 57" fill="none" stroke="currentColor" strokeLinecap="round" aria-hidden="true">
            <path d="M3 32C75 9 258 3 284 11S115 21 55 42C120 28 294 24 340 48" strokeWidth="4"/>
            <path d="M21 29Q90 5 238 8M52 44Q191 13 325 43" strokeWidth="1.2"/>
          </svg>
          <p>Wrocław, Poland <span>✳</span> {headerContent.coordinates}</p>
        </div>
        <div className="address">
          <div className="post"><Postage/><Cancellation/></div>
          <p>To <strong>{heroContent.title}</strong></p>
          <div className="mail-row">
            <a href={headerContent.contact.href}>{email} <Icon icon="arrow"/></a>
            <CopyMail/>
          </div>
          <div className="post-links">
            <a download href={cv}>Download CV <Icon icon="down"/></a>
            <a href={github} target="_blank" rel="noreferrer">GitHub <Icon icon="arrow"/></a>
          </div>
        </div>
      </div>
      <Back back={back}/>
    </section>
  );
}
