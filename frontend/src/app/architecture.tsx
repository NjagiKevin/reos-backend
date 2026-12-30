// Parallel projections keep windows and balcony rails aligned across storeys.
function Tower({
  x,
  y,
  floors,
  width,
  depth,
}: {
  x: number;
  y: number;
  floors: number;
  width: number;
  depth: number;
}) {
  const height = floors * 61;
  return (
    <g transform={`translate(${x} ${y})`}>
      <path
        d={`M0 0l${-width} ${-width * 0.24}l${depth} ${-depth * 0.39}l${width} ${width * 0.24}Z`}
        fill="#fffdf0"
      />
      {[false, true].map((side) => {
        const w = side ? depth : width;
        const bays = Math.round(w / 60);
        return (
          <g
            key={String(side)}
            transform={side ? 'matrix(1 -.39 0 1 0 0)' : 'matrix(-1 -.24 0 1 0 0)'}
          >
            <rect width={w} height={height} fill={side ? '#8ba89b' : '#f2e7cf'} />
            {Array.from({ length: floors }, (_, i) => (
              <g
                key={i}
                transform={`translate(0 ${i * 61})`}
                className="re-floor"
                style={{ animationDelay: (floors - i) * 0.075 + 's' }}
              >
                <rect width={w} height="61" fill={side ? 'url(#shade)' : 'url(#stone)'} />
                {Array.from({ length: bays }, (_, j) => (
                  <g key={j} transform={`translate(${(j * w) / bays + 6} 7)`}>
                    <rect width={w / bays - 12} height="53" fill={side ? '#163f40' : '#345656'} />
                    <rect
                      x="2"
                      y="2"
                      width={w / bays - 16}
                      height="50"
                      fill={(j + i * 3) % 7 === 1 ? 'url(#lit)' : 'url(#glass)'}
                    />
                    <path d="M3 2h10l-3 49H3Z" fill="#edefd9" opacity=".45" />
                    <path d={`M${w / bays / 2 - 6} 0v52`} stroke="#234647" strokeWidth="2" />
                  </g>
                ))}
                <rect y="0" width={w} height="12" fill="#092f2c" opacity=".17" />
                {(!side || i % 2 === 0) && (
                  <>
                    <rect y="38" width={w} height="20" fill="#c7e5d5" opacity=".28" />
                    <path d={`M0 38H${w}`} stroke="#294e45" strokeWidth="2" />
                    {Array.from({ length: Math.floor(w / 7) }, (_, n) => (
                      <path key={n} d={`M${n * 7} 38v20`} stroke="#28493d" strokeWidth="1.1" />
                    ))}
                    {i % 3 !== 0 && (
                      <g transform={`translate(${i % 2 ? 12 : w - 50} 44)`}>
                        <path d="M0 5Q-5-14 8-8Q16-25 23-9Q35-15 36 5" fill="#628253" />
                        <rect y="3" width="37" height="10" fill="#b77346" />
                      </g>
                    )}
                  </>
                )}
                <rect y="55" width={w} height="8" fill={side ? '#b0bdb1' : '#fffdf1'} />
              </g>
            ))}
            <rect width="9" height={height} fill={side ? '#91a99e' : '#fff9e6'} />
            <rect x={w - 10} width="10" height={height} fill={side ? '#91a99e' : '#fff9e6'} />
            <rect x={w * 0.47} width="13" height={height} fill={side ? '#715442' : '#ba8153'} />
            {[0, 1, 2, 3].map((n) => (
              <rect
                key={n}
                x={w * 0.47 + n * 3}
                width="1"
                height={height}
                fill="#533a25"
                opacity=".5"
              />
            ))}
            <rect width={w} height="9" fill={side ? '#c1cfc2' : '#fffdf1'} />
          </g>
        );
      })}
    </g>
  );
}
export default function Architecture() {
  return (
    <svg className="re-art" viewBox="0 0 660 570" aria-hidden="true">
      <defs>
        {[
          ['glass', '#234849', '#83a5a0'],
          ['stone', '#d7c4a4', '#fff7df'],
          ['shade', '#698982', '#b4c1ad'],
          ['lit', '#b87b46', '#ffdea0'],
          ['sun', '#ffc483', '#ffedcb'],
        ].map(([id, a, b]) => (
          <linearGradient id={id} key={id} x2=".3" y2="1">
            <stop stopColor={a} />
            <stop offset="1" stopColor={b} />
          </linearGradient>
        ))}
        <clipPath id="skyline">
          <path d="M18 550V310A312 294 0 0 1 642 310V550Z" />
        </clipPath>
        <g id="tree">
          <path
            d="M0 0Q-44 3-33-37Q-40-61-19-72Q-1-110 17-78Q35-72 29-51Q51-13 19-6Z"
            fill="currentColor"
          />
          <path d="M0 35V-65M0-5L-21-36M0-26L17-49" fill="none" stroke="#204b39" strokeWidth="3" />
        </g>
      </defs>
      <g clipPath="url(#skyline)">
        <rect width="660" height="550" fill="#dcece1" />
        <circle cx="444" cy="164" r="118" fill="url(#sun)" />
        <g fill="#fffcf0" className="re-cloud">
          <path d="M42 157q15-22 51-18q27-49 72-4q29-6 47 22Z" />
          <path d="M455 199q24-21 44-14q35-54 74-2q36-9 55 16Z" />
        </g>
        {Array.from({ length: 22 }, (_, i) => (
          <rect
            key={i}
            x={i * 32}
            y={275 + ((i * 47) % 104)}
            width="40"
            height="280"
            fill={i % 2 ? '#bdd4c8' : '#c9ddce'}
          />
        ))}
        <path d="M86 384H600V555H66" fill="#90b39b" />
        <Tower x={465} y={281} width={184} depth={109} floors={5} />
        <Tower x={356} y={158} width={184} depth={119} floors={7} />
        <Tower x={225} y={338} width={130} depth={90} floors={4} />
        {[
          [58, 486, 1.42],
          [112, 532, 1.1],
          [165, 551, 0.73],
          [539, 518, 1.32],
          [600, 487, 1.67],
          [642, 526, 1.1],
          [482, 543, 0.73],
          [53, 553, 1.2],
        ].map(([x, y, s], i) => (
          <use
            key={i}
            href="#tree"
            transform={`translate(${x} ${y}) scale(${s})`}
            color={['#618662', '#335f4b', '#91a66a'][i % 3]}
          />
        ))}
        <path d="M0 531Q91 496 207 533T660 506V560H0Z" fill="#234c3b" />
      </g>
      <g stroke="#305344" strokeWidth="2" fill="none" strokeLinecap="round" className="re-birds">
        <path d="M100 89q11-4 19 7q2-10 15-12M143 67q9-2 12 5q3-7 12-8M63 113q6-2 12 5q3-7 10-7" />
      </g>
    </svg>
  );
}
