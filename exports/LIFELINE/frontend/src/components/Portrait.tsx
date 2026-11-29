import type { Character } from "../story/dialogueEngine";
import type { Emotion } from "../types";
export function Portrait({
  character,
  emotion,
  size = 74,
}: {
  character: Character;
  emotion: Emotion;
  size?: number;
}) {
  const female = ["khadija", "zoya"].includes(character.id);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      role="img"
      aria-label={`${character.title} ${character.name}, ${emotion}`}
    >
      <defs>
        <linearGradient id={`portrait-${character.id}`} x2="1" y2="1">
          <stop stopColor="#203446" />
          <stop offset="1" stopColor="#0c1422" />
        </linearGradient>
        <pattern
          id={`scan-${character.id}`}
          width="4"
          height="4"
          patternUnits="userSpaceOnUse"
        >
          <path d="M0 3.5h4" stroke="#8ab2bf" strokeOpacity=".07" />
        </pattern>
      </defs>
      <path
        d="M9 1h62l8 8v62l-8 8H9l-8-8V9Z"
        fill={`url(#portrait-${character.id})`}
        stroke={character.color}
        strokeOpacity=".55"
      />
      <path d="M12 78c2-17 12-22 28-22s27 5 29 22" fill="#283c4b" />
      <path d="m29 55 11 15 11-15" fill="#a8a091" />
      <path d="M28 30c-2 9-1 23 5 28l7 4 8-4c6-7 6-20 4-28" fill="#7c8b8d" />
      <path
        d={
          female
            ? "M24 47c-6-20-2-29 15-30 16 0 23 15 16 36l-5-19-14-10-9 17Z"
            : "M25 35c-5-13 3-20 15-20 13 0 21 8 15 21l-9-10-19 8Z"
        }
        fill="#1a2731"
      />
      <path
        d="m23 24 7-12h22l8 15-19-4Z"
        fill={character.rank === 1 ? "#44565d" : "#364958"}
        stroke={character.color}
        strokeWidth=".7"
      />
      <path d="M39 16h4m-2-2v4" stroke={character.color} />
      <path
        d={emotion === "CRITICAL" ? "m30 39 7 2m7 0 6-2" : "m30 40 7-1m7 0 6 1"}
        stroke="#26313a"
        strokeWidth="2"
      />
      <path
        d="m40 42-2 7h4m-7 5h11"
        fill="none"
        stroke="#52606a"
        strokeWidth="1"
      />
      <path
        d="m23 66 8 4-3 8m29-12-8 4 3 8"
        fill="none"
        stroke={character.color}
        strokeOpacity=".7"
      />
      {Array.from({ length: Math.max(1, 6 - character.rank) }, (_, i) => (
        <path key={i} d={`M${15 + i * 3} 70v5`} stroke={character.color} />
      ))}
      <path
        d="M9 1h62l8 8v62l-8 8H9l-8-8V9Z"
        fill={`url(#scan-${character.id})`}
      />
      <circle
        cx="68"
        cy="12"
        r="2"
        fill={emotion === "CRITICAL" ? "#f17f71" : "#69d9ba"}
      />
    </svg>
  );
}
