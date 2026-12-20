import { Check, Clock3, Inbox, Search } from 'lucide-react'
import type { Stage } from '../domain/order'

const badge = { A: Inbox, B: Search, C: Clock3, D: Check }

export function DocumentArt({ stage }: { stage: Stage }) {
  const Icon = badge[stage]
  return (
    <svg className="document-art" aria-hidden="true" viewBox="0 0 240 200" fill="none">
      <defs>
        <linearGradient id="folder" x1="0" y1="0" x2=".95" y2="1">
          <stop stopColor="#92bbff"/><stop offset=".45" stopColor="#5a89ff"/><stop offset="1" stopColor="#274ee9"/>
        </linearGradient>
        <linearGradient id="paper" x1=".2" y1=".1" x2=".82" y2="1">
          <stop stopColor="#fff"/><stop offset=".6" stopColor="#f8fbff"/><stop offset="1" stopColor="#e0eaff"/>
        </linearGradient>
        <linearGradient id="fold" x1="0" y1="1" x2="1" y2="0">
          <stop stopColor="#abc6ff"/><stop offset=".6" stopColor="#d2e3ff"/><stop offset="1" stopColor="white"/>
        </linearGradient>
        <linearGradient id="seal" x1=".25" y1="0" x2=".75" y2=".95">
          <stop stopColor="#699fff"/><stop offset=".48" stopColor="#366eff"/><stop offset="1" stopColor="#1847e4"/>
        </linearGradient>
        <filter id="shadow" x="-60%" y="-50%" width="220%" height="230%">
          <feDropShadow dx="-2" dy="10" stdDeviation="9" floodColor="#2357ce" floodOpacity=".23"/>
        </filter>
        <filter id="small-shadow" x="-60%" y="-50%" width="220%" height="230%">
          <feDropShadow dx="-1" dy="5" stdDeviation="4" floodColor="#2652cc" floodOpacity=".28"/>
        </filter>
      </defs>
      <g transform="rotate(-13 110 110)" filter="url(#shadow)">
        <rect x="49" y="41" width="109" height="126" rx="14" fill="#3968ed"/>
        <rect x="49" y="38" width="109" height="126" rx="14" fill="url(#folder)" stroke="#aacaff"/>
      </g>
      <g transform="rotate(10 125 96)" filter="url(#shadow)">
        <path d="M75 41Q75 29 87 29H150L181 59V153Q181 165 169 165H87Q75 165 75 153Z" fill="#bdd2ff"/>
        <path d="M75 37Q75 25 87 25H146Q150 25 153 28L178 52Q181 55 181 59V149Q181 161 169 161H87Q75 161 75 149Z"
          fill="url(#paper)" stroke="#fff" strokeWidth="1.5"/>
        <path d="M150 26V46Q150 56 160 56H180" fill="url(#fold)" filter="url(#small-shadow)"/>
        <rect x="92" y="51" width="35" height="8" rx="4" fill="url(#folder)"/>
        <path d="M95 79H160M95 96H150M95 113H131" stroke="#cfdefd" strokeWidth="6" strokeLinecap="round"/>
        <path d="M95 138H118" stroke="#99b8ff" strokeWidth="6" strokeLinecap="round"/>
      </g>
      <g filter="url(#small-shadow)">
        <circle cx="168" cy="142" r="32" fill="#1848da" />
        <circle cx="170" cy="139" r="32" fill="url(#seal)" stroke="#88baff" strokeWidth="1.5" />
        <Icon x="151" y="120" size={38} color="#fff" strokeWidth={stage === 'D' ? 3.6 : 2.4}/>
      </g>
      <path d="M44 24Q44 35 33 35Q44 35 44 46Q44 35 55 35Q44 35 44 24Z" fill="#93b5ff"/>
      <path d="M211 71Q211 79 203 79Q211 79 211 87Q211 79 219 79Q211 79 211 71Z" fill="#739fff"/>
      <circle cx="28" cy="125" r="3.5" fill="#b3ccff"/><circle cx="193" cy="32" r="3" fill="#c6daff"/>
    </svg>
  )
}
