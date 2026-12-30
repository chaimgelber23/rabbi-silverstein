# Design record: rabbiodomsilverstein.com

Baseline: brown bands (#1E1513), gold serif headings (Playfair) centered, cream page (#FFF8F0), Inter text.

## 2026-12-30: My Learning (owner approved the preview: "make live")
- Owner: My Learning is hard to navigate and not clear, not cohesive, moves everything to the left; wants a pro site.
- Before: white left-aligned "Welcome back" heading in another font, five number boxes, Recently Played plus four tabs that repeat the same shiurim, cut-off titles, 515px wide on a 390px phone.
- After: the site's centered gold heading; one box per sefer with "Holding at Perek N", one Continue line that plays, and a square per perek (gold check = learned, dark border = holding). A sefer opens to big squares and the shiurim of the chosen perek. Recently played stays, short, with Show all.
- Reason: same My Learning core the owner approved for the Steinhauer site (2026-12-14), in this site's own look.
- Also: a shiur counts for its own sefer wherever it was played; playing a learned shiur again keeps its mark; signed-out visitors see the learning saved on their device.
- Menu: the My Learning link is gold while you are on it. Footer copyright line made readable.
- Evidence: 32/32 browser checks at 320 to 1440 on a production build. No real-phone test.

## 2026-12-30: My Learning color A, Gold (owner picked A: "a and make live")
- Owner: keeps the page and its layout ("I like what I have"); wants some color on the page. Two new layouts were turned down.
- Before: white boxes, light gold learned squares, white holding square with a dark border.
- After: soft gold strip (#F6EBD3) behind each sefer name, learned squares deep gold (#7A5A22) with white, the holding square solid site gold with a dark border, section names and Learned in deep gold.
- Unchanged: brown top, gold play button, layout, words, every other page.
- Shown and not picked: green, blue, wine.

## 2026-12-30: follow-along font (owner: the follow-along text the same as the Steinhauer site)
- Owner: "the other doesn't look nice"; every follow-along, now and in the future, uses this font. Follow-along only, the rest of the site stays.
- Before: the Rav's words in Inter 16.5px, step heading and review heading in Playfair bold.
- After: Newsreader regular, 19.2px (18.25px on a phone), line height 1.8; Hebrew inside it Frank Ruhl Libre. Word meanings: medium weight, dotted gold line close under the word.
- Hebrew sources show without trop marks: Frank Ruhl Libre has none, so browsers mixed in another font. Vowels stay; the data is unchanged.
- Then (owner: "in the actual learn along parts"): the list of parts, start card, source translations, pictures, review and word meanings use Newsreader too; labels, times and buttons in the learn along use Jost.
- Unchanged: play bar, header, colors, layout, every page outside the learn along.
