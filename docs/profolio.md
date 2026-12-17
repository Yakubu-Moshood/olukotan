# Profolio (Character Bible)

*Build your characters here.*

Profolio is the character-bible stage of Olukotan. It comes after the synopsis and before the Story Wall and the script. It is an assistant, not a ghost-writer: the writer fills every profile, and Profolio only helps them find words.

## Where it lives

- Per project, in `ProjectData.profolio` (`src/types.ts`). It saves locally and with Google Drive like the rest of the project. There is no server and no Supabase.
- Model and helpers: `src/lib/profolio.ts`. Built-in words: `src/lib/word-bank.ts`. Screen: `src/components/ProfolioView.tsx`.
- Entry points: the home screen card "Profolio (Character Bible)", the "Profolio" button on recent projects, and View → Profolio (Character Bible).

## Stage 1 (this build)

- **Cast list** grouped Main / Supporting / Minor, with search.
- **Character bible, always visible:** Name, Also known as, Sex, Age, Physical description, Religion, Relationship status, Education, Occupation, Likes, Dislikes, Personality, Hobbies, Goal, Obstacle, History/Background.
- **Minor characters** show only Sex, Age, Physical description, Occupation and Personality, plus "Show all fields".
- **Folded sections**, opened only when needed: Story arc, Look and presence, Relationships (with tension), Writer's notes.
- **Picture upload.** The picture is shrunk to 480 px and kept in the project. Generated portraits come later.
- **Find a word**, on Physical description, Likes, Dislikes, Hobbies, Personality and the depth fields. The writer describes what they mean and taps words to add them.
  - With an AI key (AI Settings), it uses their own Anthropic or OpenAI key, and only the description is sent.
  - Without a key, or if the AI fails, it uses the built-in word list.
  - It suggests words only and never writes sentences.
- **Import from Profolio…** brings in a standalone Profolio JSON backup (Export → JSON backup). Every old field is placed, and relationships are kept.
- **Story Wall link:** Add character on the Story Wall offers the Profolio cast and fills the name, role and colour. This is the only link between the two.

## Later stages

Relationship map, "ask me questions" and consistency checks, exports, generated portraits, and the voice sample.
