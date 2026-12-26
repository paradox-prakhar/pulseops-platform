import { useId } from "react";
// The dish art belongs to the seeded recipes. Staff-created dishes get the house cover.
const paper: Record<string, string> = {
  bowl: "#f2d7bd",
  sandwich: "#e6e8c8",
  lassi: "#f6e4b5",
  coffee: "#e9d9cc",
  samosa: "#f3d3b6",
  dosa: "#d5e5d9",
  house: "#f3d8bf",
};
export function Dish({ kind }: { kind: string }) {
  const uid = useId();
  const drink = kind === "coffee" || kind === "lassi";
  const colors =
    kind === "coffee"
      ? ["#56291c", "#b4774d", "#f4cb9b"]
      : ["#ef9619", "#ffc448", "#ffe598"];
  return (
    <svg
      aria-hidden="true"
      className="dish"
      style={{ background: paper[kind] || paper.house }}
      viewBox="0 0 260 154"
    >
      <defs>
        <linearGradient id={uid + "bread"} x1="0" y1="0" x2=".7" y2="1">
          <stop stopColor="#ffe792" />
          <stop offset="1" stopColor="#e18b36" />
        </linearGradient>
        <linearGradient id={uid + "cup"}>
          <stop stopColor={colors[0]} />
          <stop offset=".6" stopColor={colors[1]} />
          <stop offset="1" stopColor={colors[2]} />
        </linearGradient>
      </defs>
      <ellipse
        cx="140"
        cy={drink ? 133 : 91}
        rx={drink ? 56 : 86}
        ry={drink ? 10 : 49}
        fill="#7c471c"
        opacity=".15"
      />
      {drink ? (
        <g transform="rotate(7 130 80)">
          <path
            d="M91 39h78l-9 84q-29 20-60 0z"
            style={{ fill: "url(#" + uid + "cup)" }}
            stroke="#fff7e6"
            strokeWidth="4"
          />
          <ellipse
            cx="130"
            cy="40"
            rx="39"
            ry="16"
            fill={colors[2]}
            stroke="#fff9eb"
            strokeWidth="4"
          />
          <ellipse cx="130" cy="40" rx="34" ry="12" fill={colors[1]} />
          <path
            d="M143 40l8-28 17-4"
            stroke="#284c42"
            strokeWidth="6"
            fill="none"
            strokeLinejoin="round"
          />
          {kind === "coffee" ? (
            [106, 124, 139].map((x, i) => (
              <rect
                key={x}
                x={x}
                y={34 + (i % 2) * 4}
                width="14"
                height="10"
                rx="3"
                fill="#ffe7c0"
                opacity=".7"
                transform={"rotate(" + (i * 22 - 10) + " " + x + " 39)"}
              />
            ))
          ) : (
            <>
              <path
                d="M112 33q0-22 20-6-3 15-20 6M121 30q17-20 20-6-7 14-20 6"
                fill="#487836"
              />
              <circle cx="139" cy="42" r="4" fill="#ffea9e" />
            </>
          )}
          <path
            d="M101 56l5 58"
            stroke="white"
            strokeLinecap="round"
            strokeWidth="4"
            opacity=".5"
          />
          <circle cx="131" cy="88" r="19" fill="#fff7dc" />
          <path
            d="M119 92h24m-22-3a10 10 0 0 1 20 0z"
            stroke="#254c40"
            strokeWidth="2"
            fill="#254c40"
          />
        </g>
      ) : (
        <g transform="rotate(-9 130 77)">
          <ellipse cx="130" cy="82" rx="87" ry="54" fill="#c7ada0" />
          <ellipse cx="130" cy="77" rx="88" ry="55" fill="#fffbeb" />
          <ellipse
            cx="130"
            cy="77"
            rx="76"
            ry="44"
            stroke="#d6cabb"
            strokeWidth="1.5"
            fill="#f1ebd9"
          />
          {kind === "sandwich" ? (
            <>
              {[0, 1].map((i) => (
                <g
                  key={i}
                  transform={
                    "translate(" +
                    (i * 42 - 18) +
                    " " +
                    (i * 17 - 14) +
                    ") rotate(" +
                    (i * 24 - 14) +
                    " 132 80)"
                  }
                >
                  <path d="M68 102l93-63 10 66q-42 10-103-3" fill="#ae5728" />
                  <path
                    d="M67 94q13-12 22-1t21-2 22 0 16-1 23-1l4 12q-19 0-28 4t-28-3-21 1-35-3"
                    fill="#4e853f"
                  />
                  <path d="M70 94l93-58 7 56-20-2-17 11-24-9z" fill="#ffc735" />
                  <path d="M83 89l64-33 17 36-49-5-19 8z" fill="#c73e20" />
                  <path
                    d="M70 85Q90 64 151 28q8-4 11 4l9 52q-25 10-101 1"
                    fill={"url(#" + uid + "bread)"}
                    stroke="#be7036"
                    strokeWidth="3"
                  />
                  <path
                    d="M102 80l-4-10m23 11-7-22m27 21-10-32m29 30-12-40"
                    stroke="#aa5621"
                    strokeWidth="4"
                    opacity=".65"
                    strokeLinecap="round"
                  />
                </g>
              ))}
            </>
          ) : kind === "bowl" ? (
            <>
              <path d="M55 73q18 99 150 7" fill="#2e5a4b" />
              <ellipse cx="130" cy="73" rx="76" ry="47" fill="#17483d" />
              <ellipse cx="130" cy="73" rx="70" ry="42" fill="#faf1cc" />
              {Array.from({ length: 63 }, (_, i) => (
                <ellipse
                  key={i}
                  cx={95 + Math.sin(i * 9) * 24}
                  cy={74 + Math.cos(i * 7) * 23}
                  rx="4"
                  ry="1.7"
                  fill={i % 3 ? "#dfce9e" : "#fff"}
                  transform={"rotate(" + i * 10 + " 94 74)"}
                />
              ))}
              <path
                d="M124 39q65-13 73 30-12 48-76 40-18-32 3-70"
                fill="#c74d20"
              />
              {Array.from({ length: 10 }, (_, i) => (
                <g
                  key={i}
                  transform={
                    "translate(" +
                    (119 + (i % 4) * 17) +
                    " " +
                    (45 + Math.floor(i / 4) * 19) +
                    ") rotate(" +
                    ((i * 19) % 49) +
                    ")"
                  }
                >
                  <rect width="18" height="15" rx="3" fill="#8d321b" />
                  <rect
                    width="17"
                    height="11"
                    rx="3"
                    fill={i % 3 ? "#ffaf4a" : "#ed7c2d"}
                  />
                  <path d="M3 4l9 1" stroke="#fff0b0" strokeWidth="2" />
                </g>
              ))}
              {[0, 1, 2].map((i) => (
                <ellipse
                  key={i}
                  cx={95 + i * 15}
                  cy={43 - (i % 2) * 5}
                  rx="15"
                  ry="8"
                  fill="none"
                  stroke="#bb6994"
                  strokeWidth="3"
                />
              ))}
              {Array.from({ length: 15 }, (_, i) => (
                <ellipse
                  key={i}
                  cx={132 + Math.sin(i * 17) * 45}
                  cy={76 + Math.cos(i * 8) * 26}
                  rx="5"
                  ry="3"
                  fill="#487839"
                  transform={"rotate(" + i * 20 + " 130 76)"}
                />
              ))}
            </>
          ) : kind === "house" ? (
            <path
              d="M82 88a48 45 0 0 1 96 0zM78 96h104M130 31v12"
              strokeWidth="6"
              strokeLinecap="round"
              stroke="#285744"
              fill="#285744"
            />
          ) : (
            <>
              {kind === "dosa" ? (
                <g transform="rotate(-14 120 80)">
                  <path
                    d="M59 56q29 17 138-3 10 26-3 42-92 15-128 1-10-14-7-40"
                    fill={"url(#" + uid + "bread)"}
                    stroke="#b96928"
                    strokeWidth="2"
                  />
                  <ellipse cx="65" cy="76" rx="9" ry="21" fill="#ac5622" />
                  <path
                    d="M74 68q31 14 117-4M76 88q61 10 105-3"
                    stroke="#ffc759"
                    strokeWidth="5"
                    fill="none"
                  />
                </g>
              ) : (
                [0, 1].map((i) => (
                  <g
                    key={i}
                    transform={
                      "translate(" +
                      (i * 43 - 11) +
                      " " +
                      (i * 7 - 4) +
                      ") rotate(" +
                      (i * 35 - 18) +
                      " 103 75)"
                    }
                  >
                    <path
                      d="M74 90l27-52q4-6 9 0l37 51q-12 23-73 1"
                      stroke="#b36520"
                      strokeWidth="3"
                      fill={"url(#" + uid + "bread)"}
                    />
                    <path d="M104 39l5 53 33-4" fill="#bd651e" />
                    <path
                      d="M77 91q30 11 63-1"
                      stroke="#ea9c3e"
                      strokeDasharray="4 3"
                      strokeWidth="5"
                      fill="none"
                    />
                  </g>
                ))
              )}
              <ellipse cx="163" cy="106" rx="24" ry="15" fill="#fff" />
              <ellipse cx="163" cy="106" rx="20" ry="11" fill="#799d41" />
            </>
          )}
        </g>
      )}
    </svg>
  );
}
