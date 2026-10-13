# Active painting collection

The six entries exported as `artworks` in `src/lib/artworks.ts` are the visitor
collection. The previous ten entries remain available as `archivedArtworks` but
are not selected for either exhibition. The existing tour still shuffles the six
active works into three standard-guide and three personalized-guide stops.

Descriptions are original spoken prose based on the museum references below.
They include visual details, technique, and historical context for both the
standard guide and the personalization prompt. Interpretations are presented as
interpretations rather than statements about a sitter's identity or emotions.

| Painting                           | Reference for date, medium, and context                                                                                                                                                                                                                                                       |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Girl with a Pearl Earring          | [Mauritshuis](https://www.mauritshuis.nl/en/our-collection/artworks/670-girl-with-a-pearl-earring)                                                                                                                                                                                            |
| The Fighting Temeraire             | [National Gallery](https://www.nationalgallery.org.uk/paintings/joseph-mallord-william-turner-the-fighting-temeraire), [the ship's actual appearance](https://www.nationalgallery.org.uk/paintings/learn-about-art/paintings-in-depth/heroine-of-trafalgar-the-fighting-temeraire?viewPage=3) |
| A Sunday on La Grande Jatte — 1884 | [Art Institute of Chicago](https://www.artic.edu/artworks/27992/a-sunday-on-la-grande-jatte-1884), [collection metadata](https://api.artic.edu/api/v1/artworks/27992)                                                                                                                         |
| The Child's Bath                   | [Art Institute of Chicago](https://www.artic.edu/artworks/111442/the-childs-bath), [collection metadata](https://api.artic.edu/api/v1/artworks/111442)                                                                                                                                        |
| Two Sisters (On the Terrace)       | [Art Institute of Chicago](https://www.artic.edu/artworks/14655/two-sisters-on-the-terrace), [collection metadata](https://api.artic.edu/api/v1/artworks/14655)                                                                                                                               |
| The Dream                          | [Museum of Modern Art](https://www.moma.org/collection/works/79277)                                                                                                                                                                                                                           |

## Reproductions

New reproductions use the repository's `src/assets/*.jpg.asset.json` pointer
pattern and are imported through `.url`. These pointers reference externally
hosted Wikimedia Commons thumbnails; no new image binaries are checked in.
They do not claim a Lovable upload or R2 asset ID. Each pointer records the image
source page, credit, and public-domain status. A later Lovable-managed upload can
replace the pointer's URL without changing the artwork entry.

Images are displayed with `object-contain` in the exhibition preview and main
artwork view so the complete composition remains visible, including landscape
paintings. Artwork details and sources were checked on 13 October 2026.
