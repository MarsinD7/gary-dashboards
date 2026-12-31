// Original articulated SVG actors. All paths use a 160 × 144 drawing board.
const hub=(x,y,r=19)=>'<g transform="translate('+x+' '+y+')"><g class="wheel"><circle r="'+r+'" fill="#152438" stroke="#496077" stroke-width="5"/><circle r="12" fill="#9ec5d9"/><path d="M0 -12V12 M-12 0H12" stroke="#354662" stroke-width="6"/><circle r="5" fill="#ffe395"/></g></g>';
const pupil=(x,y)=>'<g transform="translate('+x+' '+y+')"><g class="pupil"><circle r="10" fill="#1c2244"/><circle cx="2" cy="-4" r="3.5" fill="white"/><circle cx="-3" cy="4" r="1.5" fill="#7ad2f7"/></g></g>';
const actors={
 station:'<path fill="url(#sunny)" stroke="#c6600a" stroke-width="4" d="M89 73C62 84 36 75 19 60Q7 76 21 98C25 138 108 141 123 109Q132 88 113 72Z"/>'+
 '<circle cx="100" cy="56" r="42" fill="url(#sunny)" stroke="#d58110" stroke-width="4"/>'+
 '<path d="M72 39Q77 26 96 24" stroke="#fffab7" stroke-linecap="round" stroke-width="8" fill="none"/>'+
 '<ellipse cx="95" cy="69" rx="11" ry="6" fill="#fa9871"/>'+
 '<path d="M123 60Q154 54 156 67C148 82 121 86 118 71Z" fill="#ff8628" stroke="#c95109" stroke-width="3"/>'+
 '<path fill="none" stroke="#ac440d" stroke-width="3" d="M126 70Q135 74 152 67"/>'+pupil(111,48)+
 '<path d="M62 80Q92 100 119 89L117 99Q80 109 59 88Z" fill="#20b5b8" stroke="#086492" stroke-width="3"/>'+
 '<g class="flap"><path d="M84 96C69 80 50 95 36 87Q42 122 73 116Q88 113 84 96Z" fill="url(#sunny)" stroke="#dd8614" stroke-width="3"/></g>',
 ocean:'<g class="flap"><path fill="#44c89b" stroke="#166f75" stroke-width="4" d="M72 55Q62 15 98 10L106 60Z"/></g>'+
 '<path fill="#6ddd9d" stroke="#166f75" stroke-width="4" d="M17 76 3 85 25 86Q65 121 107 88Q154 88 152 58Q145 29 119 39Q107 42 98 66Z"/>'+
 '<path fill="#1f886c" stroke="#124a59" stroke-width="5" d="M10 78Q21 32 63 30Q94 30 110 80Q60 100 10 78Z"/>'+
 '<path fill="#96d550" stroke="#cefc88" stroke-width="3" d="M19 71 35 48 51 56 45 78ZM43 45 63 36 81 47 72 64 54 54ZM50 80 56 63 70 70 73 82ZM77 65 88 50 101 76 81 80Z"/>'+
 '<path d="M133 72Q142 78 151 65" stroke="#19535b" stroke-width="3" fill="none"/>'+pupil(130,53)+
 '<g class="fin"><path d="M70 87Q100 86 106 127Q76 124 70 87Z" fill="#59d391" stroke="#137179" stroke-width="4"/></g>',
 castle:'<path d="M23 68 41 27 75 24 94 54 114 35 131 70Z" fill="#20dfde" stroke="#e9ffff" stroke-width="5"/>'+
 '<path d="M41 27 51 58 75 24M95 52 104 69 114 35" stroke="#0877b7" stroke-width="5" fill="none"/>'+
 '<path d="M16 61H146L131 108H30Z" fill="#cb622b" stroke="#712a28" stroke-width="6"/>'+
 '<path d="M12 60H149M26 87H138" stroke="#ffc751" stroke-width="12"/><path d="M32 67 43 98M126 67 118 98" stroke="#713124" stroke-width="6"/>'+
 hub(47,112,17)+hub(115,112,17),
 mars:'<path d="M40 55 26 19M100 43 117 17" stroke="white" stroke-width="6"/><circle cx="26" cy="19" r="9" fill="#ff7450"/>'+
 '<path fill="#c6e7eb" stroke="#40536f" stroke-width="4" d="M105 14Q117 40 139 19Z"/>'+
 '<rect x="45" y="32" width="69" height="50" fill="#ffefd2" stroke="#943d13" stroke-width="5" rx="15"/>'+
 '<rect x="58" y="39" width="53" height="32" rx="13" fill="#123456" stroke="#308cc5" stroke-width="3"/>'+
 '<path d="M75 51V58M99 51V58" stroke="#70fffd" stroke-width="7" stroke-linecap="round"/>'+
 '<path d="M13 72H143L151 96 131 115H30L10 95Z" stroke="#8f3a23" stroke-width="6" fill="#ff9240"/>'+
 '<rect x="120" y="77" width="23" height="10" fill="#fff4ba" rx="5"/><path d="M37 81H71" stroke="#bb511a" stroke-width="9"/>'+
 hub(32,110)+hub(78,115)+hub(125,110),
 ship:'<g class="flame"><path d="M45 49Q2 53 4 74Q42 68 9 93Q40 95 51 88Z" fill="#ffa01b"/><path d="M45 60 14 70 46 82Z" fill="#fff1a0"/></g>'+
 '<path d="M47 52 31 12Q75 9 98 43V98Q62 134 26 126L49 89Z" fill="#ff6a4a" stroke="#922f36" stroke-width="5"/>'+
 '<path d="M37 45Q110 22 154 69Q114 115 37 93Z" fill="#e2faff" stroke="#34557e" stroke-width="5"/>'+
 '<path d="M120 46Q135 47 154 69Q137 86 121 92Z" fill="#ff6f46"/><path d="M41 45V93" stroke="#21c8c8" stroke-width="12"/>'+
 '<circle cx="89" cy="69" r="21" fill="#1372a5" stroke="#ffbd47" stroke-width="6"/><path d="M77 70Q80 56 94 58" fill="none" stroke="#dbffff" stroke-width="5" stroke-linecap="round"/>'
};
export function actor(id){
 return '<svg viewBox="0 0 160 144" aria-hidden="true"><defs><radialGradient id="sunny" cx=".3" cy=".2" r=".9"><stop stop-color="#fff591"/><stop offset=".54" stop-color="#ffda25"/><stop offset="1" stop-color="#f7a20b"/></radialGradient></defs>'+actors[id]+'</svg>';
}
