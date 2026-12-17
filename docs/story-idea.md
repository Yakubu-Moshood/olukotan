# Story Idea

*Get it down, however messy.*

Story Idea is step 1 of the flow: **Story Idea → Profolio (Character Bible) → Story Wall → Script**. The writer gets the idea down in prose. Olukotan asks questions and spots names, but it never writes or rewrites the idea.

## Where it lives

- Per project, in `ProjectData.idea` (`src/types.ts`). It saves locally and to Google Drive with the rest of the project.
- Logic: `src/lib/story-idea.ts`. Screen: `src/components/StoryIdeaView.tsx`.
- Entry points: "Start a story, step by step" → 1 Story Idea on the home screen, and View → Story Idea.

## What's in it

- **Idea dump:** one free writing page, with bold, italic and underline, and a word count.
- **Synopsis:** the tidier telling, written by the writer, with the idea dump shown alongside for reference.
- **Open a file…:** Word, PDF or text. The file's text is added under what is already on the page, never over it.
- **Title, logline and more:** optional and folded away. Working title, Logline, Genre and tone, Setting, Themes.
- **Questions:** a side panel of prompts grouped as the heart of it, the trouble, the shape and the world. It is shown on wide screens and hidden on phones until opened.
- **What's missing?:** with the writer's own AI key, the AI may only ask up to 6 questions about gaps in the idea.
- **Next: build your characters:** capitalised names found mid-sentence are offered as ticked chips. The writer unticks anyone who isn't a character. Names already in Profolio, and their first names, are not offered again. The chosen names become Main characters in Profolio, and the view switches there.

A name that only ever starts a sentence is not offered, because "Maybe" and "Then" look the same. The writer adds such a character in Profolio instead.
