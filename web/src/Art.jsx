// Small original SVG illustrations. The shop scales independently of the text.
export function Shop() {
    const colors = ["#ec8741", "#f9cf62", "#81bda6", "#f9ebbb", "#dd6844", "#eed98e", "#6eae87"];
    return (
        <svg className="shop-art" viewBox="0 0 570 210" fill="none" aria-hidden="true">
            <defs>
                <linearGradient id="wall" x2="0" y2="1">
                    <stop stopColor="#f7ce8b" />
                    <stop offset="1" stopColor="#ffeab1" />
                </linearGradient>
                <linearGradient id="roof" x2="0" y2="1">
                    <stop stopColor="#ffad52" />
                    <stop offset="1" stopColor="#f57a3c" />
                </linearGradient>
                <linearGradient id="haze">
                    <stop stopColor="white" stopOpacity="0" />
                    <stop offset=".5" stopColor="white" />
                </linearGradient>
                <mask id="fade">
                    <path fill="url(#haze)" d="M0 0h570v210H0z" />
                </mask>
                <g id="house">
                    <path fill="#a3d5be" d="M0 0h63v105H0z" />
                    <path fill="#8fc9b2" d="M63 0l21 10v95H63zM16-18h28V0H16z" />
                    <path stroke="#80bba8" strokeWidth="4" d="M-3 0h69M-3 34h69M-3 68h69" />
                    {[0, 1, 2].map((j) => (
                        <path
                            key={j}
                            fill="#d4ecce"
                            d={`M8 ${j * 34 + 8}h10v17H8zm18 0h10v17H26zm18 0h10v17H44z`}
                        />
                    ))}
                </g>
                <g id="tree">
                    <path
                        fill="#6cad83"
                        d="M-4-21C-47-9-55-51-35-60C-52-91-17-95-13-105C0-137 39-103 33-80C55-71 54-44 38-41Q44-12-4-21"
                    />
                    <path
                        fill="#91c680"
                        d="M-45-43Q-40-28-22-36Q-28-54-10-68Q-1-75 0-90Q18-121 32-81C38-113 2-133-13-105C-22-96-51-89-35-60Q-47-55-45-43"
                    />
                    <path
                        stroke="#357965"
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        d="M0 9v-90M0-27l-24-25m24 4 23-22"
                    />
                </g>
                <g id="leaf">
                    <path
                        fill="#287c59"
                        d="M0 0Q-48-31-33-32Q-19-34-2-7Q-36-73-14-61Q-3-56 3-16Q2-68 16-64Q25-60 8-19Q35-61 36-43Q38-32 5 0Z"
                    />
                    <path fill="#80ae53" d="M0 0q-41-51-19-40Q-7-34 0 0Q17-53 28-36Q27-21 0 0" />
                </g>
                <g id="pot">
                    <use href="#leaf" transform="scale(.6)" />
                    <path fill="#b95232" d="M-11 0h22L8 20H-8Z" />
                    <path fill="#f39550" d="M-12 0h24v5h-24zm5 7H7l-3 12h-9z" />
                </g>
                <g id="crate">
                    <rect x="-1" y="-9" width="45" height="15" rx="4" fill="#844827" />
                    {Array.from({ length: 12 }, (_, i) => (
                        <circle
                            key={i}
                            cx={6 + (i % 4) * 10 + (i % 3)}
                            cy={-4 - Math.floor(i / 4) * 6 + Math.sin(i * 7) * 2}
                            r="5.6"
                            fill="currentColor"
                            stroke="#854016"
                            strokeOpacity=".3"
                        />
                    ))}
                    <path fill="#cb783f" d="M0 0h44v19H0z" />
                    <path fill="#ffb66c" d="M2 1h41v6H2zm0 9h41v6H2z" />
                    <path stroke="#92522e" strokeWidth="3" d="M5 0v19M39 0v19" />
                </g>
                <g
                    id="bike"
                    stroke="#215f55"
                    strokeWidth="2"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                >
                    <circle cx="0" cy="0" r="15" />
                    <circle cx="51" cy="0" r="15" />
                    <path d="M0 0l14-25h28L22 0H0m22 0-10-31M51 0L40-34l7-3M-8-18H9" />
                    <path strokeWidth="4" d="M6-32h11" />
                    <circle cx="22" r="3" />
                    <path stroke="#d9964b" strokeWidth="2" fill="#fab95b" d="M45-27h15l-3 9h-9Z" />
                </g>
            </defs>
            <g mask="url(#fade)">
                <circle cx="178" cy="78" r="43" fill="#ffda85" />
                <g fill="#fffef2" opacity=".85">
                    <path d="M43 83q1-10 19-11Q65 48 88 54q10 1 15 15 24-6 31 14Z" />
                    <path d="M403 52q4-8 13-7 11-20 28-6 6-6 13-1 15-16 24 3 11-1 16 11Z" />
                </g>
                <g opacity=".58">
                    <use href="#house" x="28" y="124" />
                    <use href="#house" transform="translate(90 106) scale(.92)" />
                    <use href="#house" x="164" y="135" />
                    <use href="#house" x="458" y="100" />
                    <use href="#house" x="530" y="85" />
                </g>
                <path
                    opacity=".6"
                    fill="#95ceaa"
                    d="M0 190q38-65 72-19 12-38 37-17 24-54 54-29 19-47 65 0v84H0z"
                />
                <use href="#tree" transform="translate(174 196) scale(.83)" />
                <use href="#tree" transform="translate(520 183) scale(1.19)" />
                <use href="#tree" transform="translate(574 190) scale(.7)" />
                <path fill="#99c89b" d="M0 195q343-22 570-3v18H0Z" />
                <ellipse cx="350" cy="203" rx="230" ry="7" fill="#468967" opacity=".4" />
                <path
                    stroke="#477d67"
                    strokeWidth="1.5"
                    d="M109 50q5-2 10 3 3-7 9-7m-40-8q5 0 7 5 2-5 7-5m28-12q6 0 8 5 4-6 9-6M455 76q5-2 8 3 3-6 9-5"
                />
                <path stroke="#749f80" d="M-8 72q70 52 227 5M391 30q133 34 192-11M428 43q104 40 164 6" />
            </g>
            <path fill="#aa572e" d="M222 46L416 38l49 24v134H222z" />
            <path fill="url(#wall)" d="M209 49h223v147H209z" />
            <path fill="#783e27" d="M222 81h198v113H222z" />
            <path fill="#422f23" d="M228 85h186v105H228z" />
            {[0, 1, 2].map((row) => (
                <g key={row}>
                    {Array.from({ length: 14 }, (_, i) => {
                        const x = 231 + i * 13,
                            h = 11 + ((i * 7 + row * 3) % 8),
                            c = colors[(i * 5 + row * 2) % 7];
                        return (
                            <g key={i} transform={`translate(${x} ${115 + row * 24 - h})`}>
                                <rect width="10" height={h} rx="1.7" fill={c} />
                                <path stroke="#fff4cb" strokeWidth="4" d="M1 7h8" />
                                <path stroke="#e28449" strokeWidth="2" d="M1 0h8" />
                            </g>
                        );
                    })}
                    <path stroke="#b5723d" strokeWidth="4" d={`M226 ${117 + row * 24}h190`} />
                </g>
            ))}
            <path fill="#5c3725" d="M283 91h76v96h-76z" />
            <path fill="#304436" d="M289 95h64v92h-64z" />
            <path fill="#f0c174" d="M286 92h70v8h-70z" />
            <path stroke="#ebaa64" strokeWidth="5" d="M232 88v88m46-88v88m87-88v88m42-88v88" />
            <g fill="#c67537">
                <path d="M205 36h230v27H205z" />
                <path d="M435 36l32 14v16l-32-4z" fill="#914522" />
            </g>
            <rect x="240" y="13" width="159" height="43" rx="5" fill="#99502b" />
            <rect
                x="237"
                y="10"
                width="159"
                height="43"
                rx="5"
                fill="#12634e"
                stroke="#ffda86"
                strokeWidth="3"
            />
            <rect x="241" y="14" width="151" height="35" rx="3" stroke="#e6cf87" />
            <text
                x="316"
                y="38"
                fill="#fff2bc"
                fontWeight="900"
                letterSpacing="2"
                fontSize="19"
                textAnchor="middle"
            >
                KIRANA
            </text>
            <path
                fill="#f9be58"
                d="m261 26 2 4 5 2-5 2-2 4-2-4-5-2 5-2zm111 0 2 4 5 2-5 2-2 4-2-4-5-2 5-2z"
            />
            <path fill="#713827" opacity=".45" d="M209 67h254v35l-254-2z" />
            <path fill="#cd6032" d="M431 52l38 14 7 22h-26z" />
            {Array.from({ length: 11 }, (_, i) => (
                <g key={i}>
                    <path
                        d={`M${207 + 20.5 * i} 54h20.8l${(i - 4.5) * 3} 24H${191 + 23.5 * i}Z`}
                        fill={i % 2 ? "#fff2c8" : "url(#roof)"}
                    />
                    <path
                        d={`M${191 + 23.5 * i} 78h23.5v5a11.75 10 0 0 1-23.5 0Z`}
                        fill={i % 2 ? "#ffdda0" : "#da532b"}
                    />
                </g>
            ))}
            <path stroke="#814627" strokeWidth="2" d="M206 53h228M190 78h260" />
            {[248, 395].map((x) => (
                <g key={x}>
                    <path stroke="#6b3e20" strokeWidth="1.5" d={`M${x} 90v12`} />
                    <circle cx={x} cy="104" r="5" fill="#ffe895" />
                    <circle cx={x} cy="104" r="9" fill="#ffc952" opacity=".25" />
                </g>
            ))}
            <path fill="#87432a" d="M222 151h195v44H222z" />
            <path stroke="#f6b263" strokeWidth="6" d="M220 151h198" />
            {[0, 1, 2, 3].map((i) => (
                <rect
                    key={i}
                    x={226 + 47 * i}
                    y="156"
                    width="44"
                    height="32"
                    rx="1"
                    fill="#c26a35"
                    stroke="#e99646"
                    strokeWidth="2"
                />
            ))}
            <path fill="#f3c783" d="M202 193h260v8H202z" />
            <path fill="#945133" d="M202 198h260v5H202z" />
            <use href="#crate" x="226" y="141" color="#e7552f" />
            <use href="#crate" x="371" y="141" color="#8ab846" />
            <g transform="translate(319 128)">
                <path d="M-15 4h30l-3 16h-24z" fill="#6eb5aa" />
                <circle cy="12" r="6" fill="#fff1bd" />
                <path stroke="#553523" d="M0 12l3-3" />
                <path d="M-19-4h38Q17 5 0 4T-19-4" fill="#e6dcba" />
            </g>
            {[0, 1, 2].map((i) => (
                <g key={i} transform={`translate(${364 + i * 32} ${i === 1 ? 164 : 171})`}>
                    <path d="M-13 3q11-22 26 0" fill={["#fff2cc", "#ffd572", "#ffedbf"][i]} />
                    <path
                        d="M-14 0q15 6 28 0-2 4-1 8 6 14 1 25h-28q-6-7 0-25Z"
                        fill={["#d5a06a", "#e8b677", "#d39653"][i]}
                        stroke="#a36a3e"
                        strokeWidth="1.6"
                    />
                    <path d="M-13 4q13 5 26 0" stroke="#f6ce87" strokeWidth="3" />
                    <path d="M-4 15h8v10h-8z" fill="#9d6135" />
                </g>
            ))}
            <use href="#crate" x="210" y="185" color="#ed8d1d" />
            <use href="#crate" x="256" y="185" color="#85b440" />
            <use href="#pot" transform="translate(194 181) scale(1.2)" />
            <use href="#pot" transform="translate(461 179) scale(1.3)" />
            <use href="#bike" transform="translate(535 187) scale(-1.03 1.03)" />
            <use href="#leaf" transform="translate(566 211) scale(.9)" />
            <use href="#leaf" transform="translate(132 206) scale(.65)" />
        </svg>
    );
}
export function ProductArt({ kind }) {
    const [color, accent, label] = {
        oil: ["#f4bc30", "#aa651f", "#3b883d"],
        flour: ["#ffdda2", "#d76434", "#c85a2a"],
        sugar: ["#ebf7ff", "#5ba6ee", "#3485ce"],
        tea: ["#3e9262", "#185341", "#ffce52"],
        milk: ["#fff", "#1a94dc", "#129fc2"],
        rice: ["#f3e3be", "#93375c", "#992e45"],
        dal: ["#f8c451", "#dc762b", "#68a03f"],
    }[kind];
    return (
        <svg className="pack" viewBox="0 0 44 44" aria-hidden="true">
            <ellipse cx="22" cy="38" rx="13" ry="2.5" fill="#705422" opacity=".12" />
            {kind === "oil" || kind === "milk" ? (
                <>
                    <rect x="17" y="3" width="10" height="6" rx="2" fill={accent} />
                    <path d="M18 9h8v4q6 2 5 8v15q-1 4-18 1V19q0-3 5-6Z" fill={color} stroke={accent} />
                    <path
                        d="M20 11v4q-5 2-4 6v13"
                        stroke="white"
                        strokeWidth="2"
                        fill="none"
                        opacity=".6"
                    />
                    <rect x="13" y="21" width="18" height="10" fill={label} />
                    <path d="M22 22q-8 8 0 8t0-8" fill="#ffed94" />
                </>
            ) : (
                <>
                    <path
                        fill={color}
                        stroke={accent}
                        strokeWidth="1.1"
                        d="M11 7h22l-1 4q5 12 0 22l1 4H11l1-4q-5-10 0-22z"
                    />
                    <path d="M11 9h22M11 35h22" stroke={accent} strokeWidth="3" />
                    <path d="M15 12q-3 13 0 19" fill="none" stroke="#fff" strokeWidth="2" opacity=".6" />
                    <path d="M11 17h22v8q-10 5-22 0z" fill={label} />
                    <ellipse cx="22" cy="22" rx="6" ry="5" fill="#fff5d1" />
                    <path d="m19 24 6-5-1 5Z" fill={accent} />
                </>
            )}
        </svg>
    );
}
