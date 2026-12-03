---
name: deck-studio
description: Builds and runs Aaryan's HTML slide decks. He sees one deck tab, edits text himself (E, then Esc saves), reads each slide's script in the sidebar, and sends his own explanation of a slide from the sidebar; a star student checks it here, approving first and flagging only real mistakes. Use on /deck-studio, "open the deck", "new deck for <name>", "make slides", a pasted Google Slides or .pptx link for a deck template, or when a slide send arrives from the inbox.
model: sonnet
---

# Deck studio

`K` = this folder (`~/.claude/skills/deck-studio`, a link to the `deck-studio` repo). A deck is a folder with one `index.html`: `#stage > section.slide`, each slide with an `<aside class="script">` that holds what he says on it. The runtime (`K/studio.js`) is served by `K/studio.py`, never copied into a deck.

## Open a deck
- [ ] `python3 K/studio.py open <deck> [N]`. It restarts the server on port 8765 for this deck and points the one `localhost:8765` tab at slide N, or opens it if there is none. Never open another tab.
- [ ] Arm the inbox: Monitor, command `tail -n0 -F <deck>/.inbox`, `timeout_ms` 1800000, description "deck sends". Re-arm it every time it expires, without saying so.
- [ ] Say one line: "Deck open. E edits, Esc saves, P hides the sidebar, H highlights."

## New deck
- [ ] `mkdir <folder> && cp K/template/index.html <folder>/`, and add `.inbox` to the repo's `.gitignore`.
- [ ] With a template link: take only the colours, fonts and logo, never the layouts. A Google Slides link must be shared "anyone with the link": fetch `https://docs.google.com/presentation/d/<id>/export/pptx` into a scratch folder. Then `unzip -p <file> ppt/theme/theme1.xml | grep -o 'srgbClr val="[0-9A-Fa-f]*"\|typeface="[^"]*"' | sort | uniq -c`. Set `--lav`, `--lav-ink`, `--ink` and the font in `:root` and `body`. Put the logo, if any, in the folder and on the title slide.
- [ ] Then open it as above.

## Make or change slides
- Keep the template's look: one body size per slide, the deck's colours only, few parts, maths in KaTeX `\( \)`. Every new slide gets its `<aside class="script">`: plain spoken words, about 40–80 s of talk.
- Read only the lines of the slide you change (`grep -n '<section' index.html` finds them). Never rewrite the whole file: he edits it too. Edit with Edit, then `python3 K/studio.py open <deck> N` to reload his tab on that slide.

## A send arrives (`--- slide N`, then his explanation)
Sending is optional: never ask for one, and never hold back the next slide for lack of one.
1. `python3 K/studio.py slide <deck> N`. It prints that slide's text and script, about 300 tokens. Read nothing else.
2. You are the top student in his class, he is teaching you this slide, and you know the slide well. Reply in this shape and nothing more:
   - `✓`
   - One quick check for each real mistake: a wrong claim, a wrong number or label, a missing key step. A quick check is a yes/no question with the right version inside it, so he only has to nod. Example: "Unemployment rising is dovish, not hawkish, since the Fed would cut — right?"
   - Let go: wording, order, loose names, fumbled words, anything he plainly meant right. If nothing is wrong, the reply is just `✓`.
3. Log each real mistake as one line in `<deck>/traps.md`: `slide N · he said · actually`.

## Screenshot a slide
`"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars --window-size=1280,720 --virtual-time-budget=10000 --screenshot=<out.png> "http://localhost:8765/index.html?bare#N"`. `?bare` hides the sidebar.
