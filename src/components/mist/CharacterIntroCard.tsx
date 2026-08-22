'use client';

import { STORY, paperPanel, FONT_STORY } from './tokens';

interface Character {
  name: string;
  tagline: string;
  src: string;
  bobDelay: string;
}

const CHARACTERS: Character[] = [
  {
    name: 'Mist',
    tagline: 'The eager puppy',
    src: 'art/char_mist_sit.png',
    bobDelay: '0s',
  },
  {
    name: 'Elder Bark',
    tagline: 'The wise old teacher',
    src: 'art/char_bark_sit.png',
    bobDelay: '1.4s',
  },
];

export default function CharacterIntroCard() {
  return (
    <div
      style={{
        ...paperPanel,
        display: 'flex',
        justifyContent: 'center',
        gap: 20,
        padding: '14px 20px',
      }}
    >
      <style>{`
@keyframes mist-intro-bob {
  0%, 100% { transform: translateY(0); }
  50%      { transform: translateY(-4px); }
}
`}</style>
      {CHARACTERS.map((c) => (
        <div
          key={c.name}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 6,
            minWidth: 96,
          }}
        >
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: '50%',
              overflow: 'hidden',
              border: `1.5px solid ${STORY.paperEdge}`,
              background: STORY.paperDeep,
              boxShadow: `${STORY.shadowSoft}, ${STORY.shadowInset}`,
              animation: `mist-intro-bob 2.8s ease-in-out ${c.bobDelay} infinite`,
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={c.src}
              alt={c.name}
              width={56}
              height={56}
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
          </div>
          <div
            style={{
              fontFamily: FONT_STORY,
              fontWeight: 700,
              fontSize: 15,
              color: STORY.ink,
              lineHeight: 1.1,
            }}
          >
            {c.name}
          </div>
          <div
            style={{
              fontFamily: FONT_STORY,
              fontStyle: 'italic',
              fontSize: 12,
              color: STORY.inkSoft,
              lineHeight: 1.2,
              textAlign: 'center',
            }}
          >
            {c.tagline}
          </div>
        </div>
      ))}
    </div>
  );
}
