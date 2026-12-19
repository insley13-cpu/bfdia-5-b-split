# HTML5b

An HTML5 port of Cary Huang's flash game [BFDIA 5b](http://bfdi.tv/5b/) using only pureJS and HTML5. All gameplay, level creator, and explore features have been fully implemented.

A lot of the code in here I didn't write. Since actionscript is so similar to javascript; a lot of the code was just copy-pasted from the decompiled swf with some minor reformatting.

## Character artwork

The Update 2 SVG costumes come from [Qvae’s BFB Vector Assets](https://scratch.mit.edu/projects/207938760/). BFB characters were created by Jacknjellify.

The Batch 3 bodies are from the designer-supplied `BFB_64_Character_Sprites(1).zip`. The original Marker sprite is retained alongside cropped views for the cap and uncapped body.

## Batch 3 playtest

- Press **Z** to switch contestants and **Shift** to use an ability.
- Place numbered D1–D10 tiles, then use the arrows in the Dialogue tab to edit each conversation. Assign recruits, set the glass weight threshold, choose who can pass each gate, and place sticky coatings under **Options → Puzzle Settings**.
- Run the local regression checks with `node tools/test-batch3.cjs`.

## Future achievement badges

- The First Split
- Character storyline completion badges
- Alternative route discovery badges
- Secret level badges
- Speedrunning badges
- Hidden achievements
- A badge collection screen
