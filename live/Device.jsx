import { useId } from 'react';
// A plain drawn device in three views. No maker's shape, logo or photograph: the product has none yet.
const body = '#25282d', edge = '#3b3f46', glass = '#31353b', lens = '#141619';

function Front({ id }) {
  return <g>
    <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stopColor="#3d4652"/><stop offset=".55" stopColor="#2a3039"/><stop offset="1" stopColor="#1f242b"/></linearGradient></defs>
    <rect x="128" y="34" width="144" height="332" rx="24" fill={body}/>
    <rect x="136" y="42" width="128" height="316" rx="17" fill={`url(#${id})`}/>
    <path d="M153 42h60L136 190V59a17 17 0 0 1 17-17z" fill="#fff" opacity=".05"/>
    <circle cx="200" cy="56" r="3.2" fill={lens}/>
    <rect x="272" y="112" width="3" height="40" rx="1.5" fill={edge}/>
    <rect x="125" y="100" width="3" height="26" rx="1.5" fill={edge}/>
    <rect x="125" y="134" width="3" height="26" rx="1.5" fill={edge}/>
  </g>;
}
function Back() {
  return <g>
    <rect x="128" y="34" width="144" height="332" rx="24" fill={body}/>
    <rect x="146" y="52" width="50" height="84" rx="14" fill="#2f3338"/>
    <circle cx="171" cy="76" r="13" fill={lens} stroke={edge} strokeWidth="2.5"/>
    <circle cx="171" cy="112" r="13" fill={lens} stroke={edge} strokeWidth="2.5"/>
    <circle cx="211" cy="62" r="3.5" fill="#4a4f57"/>
    <rect x="125" y="112" width="3" height="40" rx="1.5" fill={edge}/>
  </g>;
}
function Side() {
  return <g>
    <rect x="187" y="34" width="26" height="332" rx="11" fill={body}/>
    <rect x="198" y="34" width="4" height="332" fill={glass}/>
    <rect x="213" y="112" width="3" height="40" rx="1.5" fill={edge}/>
    <rect x="184" y="100" width="3" height="26" rx="1.5" fill={edge}/>
    <rect x="184" y="134" width="3" height="26" rx="1.5" fill={edge}/>
  </g>;
}

export const views = [['front','앞면',Front],['back','뒷면',Back],['side','옆면',Side]];

export default function Device({ view = 'front', label }) {
  const View = (views.find(v => v[0] === view) ?? views[0])[2];
  const id = 'screen' + useId().replace(/:/g, '');
  return <svg viewBox="0 0 400 400" role="img" aria-label={label}><View id={id}/></svg>;
}
