# Affiliation logos

The start list / results views show a logo behind the right end of each
skater's card when this folder has a file named after the skater's
affiliation (club), in lower case:

    <affiliation>.png   (or <affiliation>.jpg when there is no .png)

For example "Gloucester Concordes" -> `gloucester concordes.png`.

Upper/lower case doesn't matter, and neither do periods or extra spaces: when
there is no file under the exact name, the view tries again with each period
turned into a space and runs of spaces made single. So name files without
periods: `st lawrence.png` is found for "St. Lawrence", "St Lawrence" and
"St.Lawrence". Everything else must match, hyphens and accents included.
No file means no logo; the text still shows.

Make logos 160px tall so they stay sharp (the cards are 74-153px tall at 1080p).
After adding or changing a logo, refresh the browser sources in OBS.

The affiliationLogoOpacity and affiliationLogoFade view properties set how
strongly the logo shows and how much of it fades in from the left.

## Included club logos

The folder ships logos for these Ontario-area clubs, under the short
affiliation names used in meet data:

    barrie, brampton, cambridge, durham, gloucester, hamilton, kawartha,
    kingston, kitchener-waterloo, london, markham, meteor, milton,
    newmarket, niagara, oakville, ottawa, quinte, richmond hill,
    st lawrence, sudbury, thunder bay, toronto, york

Each is the club's mark with outside text removed, trimmed to 160px tall on a
transparent background. Several were recoloured so they show on the dark cards:
black or grey parts turned white, dark colours brightened, and see-through line-art
figures filled. A skater listed under a long club name (for example "Oakville
Speedsters Speed Skating Club") gets no logo unless a file with that name is
added too.
