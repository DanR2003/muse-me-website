import starryNight from "@/assets/art-starry-night.jpg";
import waterLilies from "@/assets/art-water-lilies.jpg";
import littleDancer from "@/assets/art-little-dancer.jpg";
import ginevra from "@/assets/art-ginevra.jpg";
import austin from "@/assets/art-austin.jpg";
import guernicaAsset from "@/assets/art-guernica.jpg.asset.json";
import sonOfManAsset from "@/assets/art-son-of-man.jpg.asset.json";
import number1AAsset from "@/assets/art-number-1a.jpg.asset.json";
import marilynDiptychAsset from "@/assets/art-marilyn-diptych.jpg.asset.json";
import whaamAsset from "@/assets/art-whaam.jpg.asset.json";
import pearlEarringAsset from "@/assets/art-pearl-earring.jpg.asset.json";
import temeraireAsset from "@/assets/art-fighting-temeraire.jpg.asset.json";
import grandeJatteAsset from "@/assets/art-grande-jatte.jpg.asset.json";
import childsBathAsset from "@/assets/art-childs-bath.jpg.asset.json";
import twoSistersAsset from "@/assets/art-two-sisters.jpg.asset.json";
import dreamAsset from "@/assets/art-the-dream.jpg.asset.json";

export type Artwork = {
  id: string;
  title: string;
  artist: string;
  year: string;
  medium: string;
  image: string;
  description: string;
};

// Previous collection, preserved for restoration but excluded from the visitor tour.
export const archivedArtworks: Artwork[] = [
  {
    id: "starry-night",
    title: "The Starry Night",
    artist: "Vincent van Gogh",
    year: "1889",
    medium: "Oil on canvas",
    image: starryNight,
    description:
      "The artist Vincent Van Gogh made The Starry Night in 1889, using oil paint on canvas. The work is about two feet, five inches high and three feet wide. In metric units, it is about 74 centimeters high and 92 centimeters wide. \n The Starry Night is inspired by the view from Vincent van Gogh’s window at an asylum in Saint-Rémy, in southern France, where he spent a year receiving treatment for mental illness. The painting is both an exercise in observation and a departure from it.\nVan Gogh applied the paint—mostly deep blues and vivid yellows—in thick layers of rhythmic brushstrokes resulting in a highly textured surface.\nThe scene is dominated by a crescent moon and starry night sky, which fill the upper two thirds of the canvas. The sky is the most dynamic part of the painting. It stands in contrast to a quiet village, nestled below treetops and rolling hills, in the lower third of the painting. On the far left side, a large cypress tree in the foreground commands attention.\nBeginning at the top, the turbulent sky is painted in hundreds of short, thickly applied brushstrokes, which give the appearance of roiling movement. Towards the top of the canvas the sky is a dark lapis blue, which gets lighter closer to the horizon.\nThe sky is punctuated by 10 dazzling stars. Halos of concentric circles surround these glowing orbs. In most cases, van Gogh dots their center with a saturated yellow or orange, then adds light green to transition from these warmer colors to the deep blues of the sky. The smallest orb is the size of a golf ball and the largest is as big as an apple.\nIn the upper right corner, hangs a vibrant yellow crescent moon, also surrounded by strokes of yellow, green, and blue paint forming a circle around it.\nIn the middle of the sky, swirling light blue bands—like two letter “S’s” on their sides— tumble in horizontally from the left of the canvas, suggesting a tempestuous wind. Below, a lighter, denser band of clouds lines the horizon. Between these layers, is a golden orb surrounded by a white halo of paint that may be Venus, which is known as the morning star.\nIn the lower third of the painting, rolling hills stretch across the width of the canvas. They are made of diagonal blue brushstrokes. Below the hills, on the right side of the painting, are blue-green treetops made from curved brush strokes.\nIn front of the trees, about a dozen rooftops are visible, as if seen from a hill overlooking the town. The houses are rendered with straight horizontal, vertical, and diagonal lines and painted in muted, nighttime tones, including gray, black, blue, and rust brown. A few are dotted with yellow squares to indicate light coming from their interiors. A blue-gray church stands in the center of the town, its pointed steeple barely breaches the horizon. The little village bears no resemblance to the real village of Saint-Rémy but draws inspiration from van Gogh’s native Holland.\nJust left of center, rising up from the bottom of the canvas, a towering cypress tree dominates the foreground, connecting and bisecting land and sky. It’s painted with dark green, brown, and black brushstrokes, and its branches resemble the shape of flames. The tree is wide at the bottom of the canvas and tapers to a point near the top. Of all the features in the painting, the tree is nearest to us, and the darkest in color.\nNow we’ll explore this work further with a curator.\nCurator, Ann Temkin: What's remarkable about The Starry Night is the depiction of the sky itself. We have an intensely turbulent, vibrant, excited, agitated night sky. The stars have radiating concentric rings of light. The moon has the same set of rings around it. And also they're set in a sky which is not like the sky that we look up into at night, but one in which the various blues that Van Gogh uses are positioned into these swirling patterns.\nAnd I think one would be able to speculate, rather than being a portrait of what one might see looking up at a night sky in the summer of 1889, it's much more an expression of the turmoil in the artist's own imagination that he's projecting onto that sky.\nChances are you aren't standing in front of this painting alone. You're probably surrounded by quite a few people also looking at it. And I think with this painting, one realizes that part of the reason for its status as such a treasure, and the way it's beloved by so many people, has to do with Van Gogh's way of touching one's emotions.",
  },
  {
    id: "water-lilies",
    title: "Water Lilies",
    artist: "Claude Monet",
    year: "1914–1926",
    medium: "Oil on canvas (triptych)",
    image: waterLilies,
    description:
      "The artist Claude Monet painted Water Lilies between 1914 and 1926 using oil paint on canvas. The work is composed of three separate panels placed side-by-side. Overall, the painting is about six and a half feet high and 42 feet wide. In metric units, it is about 200 centimeters high and 1,280 centimeters wide.\nWater Lilies depicts the surface of a pond in Monet’s gardens at Giverny, outside of Paris. Two perspectives are visible at once: the water’s surface and the surrounding world it reflects. The water fills the entire painting, so we cannot see the pond’s perimeter. The sky appears only in reflection—clouds float on tranquil, blue-green water punctuated by flowering lily pads. From a distance, it is easier to make out the composition, but as we move closer, the image dissolves into loose brushwork.\nBeginning at the far left panel, the paint is mostly dark shades of blue, green, and purple, suggesting that this part of the pond is in shadow. As we move to the right, the shadows give way and the colors gradually grow lighter.\nThe center panel is the brightest. Floating lily pads glow with shades of violet, amethyst, and emerald green. The vegetation sits on watery reflections of clouds that are powder pink, peach, and pale yellow. These more luminescent colors are dashed across the surface of the canvas, fleeting flashes evoking glinting light mingling with the aquamarine blue sky.\nThe pink clouds continue into the rightmost panel, periodically interrupted by looping strokes of greens, blues, and violets. Further to the right, the palette turns dark again, this time more abruptly. About two-thirds of the rightmost panel appear muddy brown as shades of dark purple, green, and blue intermingle. Perhaps we’re seeing the bottom of the pond through shallow water. Or perhaps this is the shadow of a tree cast over the pond. In the foreground, clusters of floating lilies are suggested by patches of pale green and flashes of magenta.\nMonet worked and reworked the surface of Water Lilies over many years, and he painted it at a time in his career when his work had become increasingly abstract. This may have been related to his gradual loss of eyesight; he had a cataract operation just a couple of years after Water Lilies was completed.\nNow let's explore this work further with a curator.\nCurator, Ann Temkin: This triptych of three mural sized panels was part of a series of Water Lilies paintings that Monet made in the last decade of his life.\nHe decided that he was going to embark on a project of what he called “grand décorations” large decorations. And he thought of these as panels that would line a room or a couple of rooms that were curving. The galleries would have no edges and no corners, just like the water in the lily pond or the sky has no edges or corners.\nIn early Impressionism you had these views of nature where you were out looking at a seaside or out looking at a field and there were kind of markers of location that you could understand here I am as a person. Here's the view that the painter is portraying for me. With the water lily panels, he's changed it completely so that rather than you being larger than the view that you're looking at on an easel-sized canvas, you're just right in the face of those water lilies and the surface of the water with the clouds reflected from above. You become lost in this expanse of water and of light that is unique in modern art.",
  },
  {
    id: "little-dancer",
    title: "Little Dancer Aged Fourteen",
    artist: "Edgar Degas",
    year: "modeled c. 1878–1881, cast c. 1922",
    medium: "Bronze with cotton skirt and satin ribbon (original in wax)",
    image: littleDancer,
    description:
      "NARRATOR:\nWhen Edgar Degas first exhibited this sculpture in Paris in 1881, most critics and viewers were scandalized. They deplored the revolutionary display, in an art gallery, of a figure made of wax, textiles and even human hair. And they found his portrayal of a 14-year-old ballet dancer from the Paris Opera House to be uncomfortably realistic - exposing the grim realities of ballet, usually hidden behind the beauty of the dance costumes and music.  At the time, many young dancers with the Paris Opera came from working class families who were dependent on job opportunities in cultural centers where the well-off spent their time.\nTARA HUTTON:\nMy name is Tara Hutton. As a professional ballerina, I am deeply familiar with her obvious fatigue.  Degas’s model, Marie van Goethem, looks simultaneously proud, obedient, and exhausted - such is the nature of ballet.\nI see pride. I also see melancholy.  I see a worn-down young woman in this position.  She has not only had the normal rigors of training as a ballet dancer, but she also had the financial responsibility to bring money home to her poor family, which was common in this era of ballet.\nNARRATOR:\nThis young model posed for Degas as he made drawings, small studies, and finally this sculpture.\nTARA HUTTON:\nWe are trained, as dancers, to create movement - we are not trained to hold poses for hours on end. The dancer is paused in a relaxed fourth position. Her hips and stomach are thrust forward. This is the look of dancer’s fatigue that you would see at the end of a long rehearsal.\nI do think Degas saw artists as individuals. I very much appreciate how his sculpture captures this vulnerable young dancer, who is facing the harsh realities of the vigor of the art and the toughness that was often unseen to the public eye. I think it's a very honest and real display of what a young woman at that time faced.   ",
  },
  {
    id: "ginevra-de-benci",
    title: "Ginevra de' Benci",
    artist: "Leonardo da Vinci",
    year: "c. 1474–1478",
    medium: "Oil on panel",
    image: ginevra,
    description:
      "EVE STRAUSSMAN-PFLANZER:\nI'm Eve Straussman-Pflanzer, Curator and Head of Italian and Spanish Paintings at the National Gallery of Art.\nNARRATOR:\nThis tranquil, richly detailed portrait depicts Ginevra de’ Benci, the daughter of a wealthy banker in Renaissance Florence. Just around the time of her marriage to Luigi Niccolini in 1474, she was painted by the young Leonardo da Vinci.\nEVE STRAUSSMAN-PFLANZER:\nIt's the first of only three surviving portraits of women by Leonardo.\nNARRATOR:\nPreviously, portraits were usually presented in profile.\nEVE STRAUSSMAN-PFLANZER:\nLeonardo takes the step of pivoting Ginevra ever so slightly, so you see her at a three-quarter angle, and therefore, get a greater expanse of her face, her body, as well as the landscape in the background behind her. We see the care that Leonardo put into building up the soft modeling of the contours and the shading of Ginevra’s face.\nNARRATOR:\nHe also emphasized her smooth, pale skin by placing her against a background of dark juniper leaves. Ginevra’s name is a variant on ginepro, the Italian word for juniper. Leonardo’s visual play on his sitter’s name and the plant behind her seems especially appropriate, since the precision and beauty of words were very important to Ginevra, who wrote poetry.\nThe painting may possibly have been commissioned by another poet - one of Ginevra’s admirers: the Venetian ambassador to Florence at the time, Bernardo Bembo.\nEVE STRAUSSMAN-PFLANZER:\nThis was common in the Renaissance period - that a woman would be married but then also have a platonic lover who she would exchange letters with - they might exchange poetry.\nWhat I find fascinating is how people interpret or analyze her facial expression as being austere or cold or remote. But one could also just see her as confident or direct or composed.  And I think that complexity of both form and then viewer reception is really Leonardo’s gift with this portrait of Ginevra de’ Benci.",
  },
  {
    id: "austin",
    title: "Austin",
    artist: "Ellsworth Kelly",
    year: "2015",
    medium: "Stone building with colored glass windows and a redwood totem",
    image: austin,
    description:
      "Austin is the culmination of Ellsworth Kelly’s seven-decade career. It is the only building he ever designed, though his painting and sculpture were always integrally connected to architecture and space. In Austin, Kelly developed a structure in tandem with multiple artistic elements to create a unified aesthetic statement and an immersive environment. Though it has multiple components, each with their own history within his body of work, Kelly conceived Austin as an unchanging, holistic and integrated single work of art. In simplest terms, Austin is a place to experience the artist’s color, form and light and the harmonious beauty they create together.\nBecause its interior light–defined by three striking stained glass windows–slowly but constantly changes with the intensity and angle of the sun, Austin is also a time-based work, one intimately attuned to nature. Kelly himself was constantly inspired by the natural world and was deeply aware of how perception can transform ordinary things into extraordinary–even spiritual–experiences, if we open ourselves to that possibility.",
  },
  {
    id: "guernica",
    title: "Guernica",
    artist: "Pablo Picasso",
    year: "1937",
    medium: "Oil on canvas",
    image: guernicaAsset.url,
    description:
      "Picasso created Guernica in response to the bombing of the Basque town of Guernica during the Spanish Civil War. Rather than showing the event realistically, he fragments people and animals into sharp, distorted forms. The limited black, white, and grey palette gives the painting the visual intensity of a newspaper photograph. Screaming figures, broken bodies, and chaotic movement turn the work into a broader image of violence, suffering, and the destruction caused by war.",
  },
  {
    id: "the-son-of-man",
    title: "The Son of Man",
    artist: "René Magritte",
    year: "1964",
    medium: "Oil on canvas",
    image: sonOfManAsset.url,
    description:
      "A man in a dark coat and bowler hat stands in front of a low wall overlooking the sea. His face, however, is almost entirely hidden by a floating green apple. Magritte takes familiar objects and places them in impossible situations, creating a tension between what is visible and what remains concealed. The painting reflects his interest in perception and the idea that even ordinary appearances can contain something mysterious or inaccessible.",
  },
  {
    id: "number-1a-1948",
    title: "Number 1A, 1948",
    artist: "Jackson Pollock",
    year: "1948",
    medium: "Oil and enamel paint on canvas",
    image: number1AAsset.url,
    description:
      "Pollock created this work by placing the canvas on the floor and pouring, dripping, and splashing paint across its surface. Instead of using traditional brushstrokes to depict recognizable objects, he turned the act of painting itself into the subject. Layers of lines overlap without a clear centre or hierarchy, recording the movement of the artist's body around the canvas. The work became closely associated with Abstract Expressionism and the development of so-called “action painting.”",
  },
  {
    id: "marilyn-diptych",
    title: "Marilyn Diptych",
    artist: "Andy Warhol",
    year: "1962",
    medium: "Silkscreen ink and acrylic paint on canvas",
    image: marilynDiptychAsset.url,
    description:
      "Warhol repeats the same publicity photograph of Marilyn Monroe fifty times across two large panels. On one side, the image appears in intense artificial colours; on the other, it gradually fades into black and white. By using repetition and a commercial printing technique, Warhol connects celebrity culture with mass production. The work was created shortly after Monroe's death, giving the repeated image a double meaning: both an endlessly reproduced media icon and a reminder of mortality.",
  },
  {
    id: "whaam",
    title: "Whaam!",
    artist: "Roy Lichtenstein",
    year: "1963",
    medium: "Acrylic and oil paint on canvas",
    image: whaamAsset.url,
    description:
      "Inspired by imagery from American war comics, Whaam! depicts a fighter aircraft firing a missile at an enemy plane as a large explosion fills the second panel. Lichtenstein enlarged the visual language of inexpensive comic books, including thick outlines, flat colours, speech bubbles, and printed-looking dots. By transforming a disposable popular image into a monumental painting, he challenged traditional distinctions between fine art, advertising, comics, and mass culture.",
  },
];

// Only this collection is used for exhibition previews, tour stops, and guide requests.
export const artworks: Artwork[] = [
  {
    id: "girl-with-a-pearl-earring",
    title: "Girl with a Pearl Earring",
    artist: "Johannes Vermeer",
    year: "c. 1665",
    medium: "Oil on canvas",
    image: pearlEarringAsset.url,
    description:
      "A young woman turns over her shoulder and meets your gaze. Against a dark background, her blue and yellow turban, softly lit face, and oversized earring seem to emerge into the light. Her lips are slightly parted, as though a conversation has just begun. Johannes Vermeer painted this work around 1665. It belongs to a Dutch genre called a tronie: a study of a character or expression, rather than a commissioned portrait of a named person. The costume and the play of light matter more than the sitter's identity.\nLook closely at the earring. A bright touch of white and a softer reflection below suggest its shape without a carefully drawn outline. The jewel seems solid, yet much of it is an illusion created by light against shadow. Its unusual size has also raised questions about whether it represents a real pearl or an imitation. Notice how the light on the lips and eyes echoes the earring's gleam. These small accents give the still figure a remarkable sense of presence. The painting is in the Mauritshuis in The Hague.",
  },
  {
    id: "the-fighting-temeraire",
    title: "The Fighting Temeraire",
    artist: "J. M. W. Turner",
    year: "1839",
    medium: "Oil on canvas",
    image: temeraireAsset.url,
    description:
      "A pale sailing ship towers above a small, dark steam tug on the left, while a blazing sunset spreads across the river on the right. J. M. W. Turner painted this scene in 1839, recalling the final journey of the Temeraire the previous year. The warship had served at the Battle of Trafalgar in 1805. Now it was being towed along the Thames to be dismantled for scrap.\nCompare the two vessels. The old ship appears almost ghostly, with tall masts and a delicate web of rigging. The tug is compact and forceful, its funnel sending smoke into the sky. Turner transformed a practical towing operation into a meditation on change, as steam power replaced the age of sail. His version is deliberately imaginative: the Temeraire's masts had already been removed before the real journey. The glowing orange and red sunset can be read as an echo of the ship's fading glory, while cool blues soften its silhouette. Follow the reflections across the water and notice how color carries the emotion of the scene. The painting belongs to the National Gallery in London.",
  },
  {
    id: "a-sunday-on-la-grande-jatte",
    title: "A Sunday on La Grande Jatte — 1884",
    artist: "Georges Seurat",
    year: "1884–1886; border added 1888–1889",
    medium: "Oil on canvas",
    image: grandeJatteAsset.url,
    description:
      "On a grassy bank of the Seine, people stroll, sit, fish, and shelter under parasols. Georges Seurat worked on this large painting from 1884 to 1886, later adding its painted border. The setting is La Grande Jatte, an island near Paris where city dwellers spent their leisure time. Yet this lively subject has an unusually still, carefully arranged appearance. Many figures stand in profile, their upright bodies repeating across the lawn like figures in a sculpted frieze.\nLook at the woman with a parasol on the right, and then find the small monkey on a leash near her feet. Such details reward a slow examination of the crowd. Seurat planned the composition through numerous studies rather than capturing a single passing moment. His technique, often called pointillism, places small dots and dashes of contrasting colors beside one another. From farther away they blend into forms and luminous surfaces; up close the scene breaks into separate marks. Compare the warm sunlit grass with the cool foreground shade. Color and precise arrangement turn an ordinary Sunday outing into a monumental image of modern life. The work is in the Art Institute of Chicago.",
  },
  {
    id: "the-childs-bath",
    title: "The Child's Bath",
    artist: "Mary Cassatt",
    year: "1893",
    medium: "Oil on canvas",
    image: childsBathAsset.url,
    description:
      "A woman supports a child on her lap while washing the child's foot in a basin. Both look down at this small, shared task. Mary Cassatt painted The Child's Bath in 1893, making an everyday act of care the center of a carefully constructed composition. The figures' closeness gives the scene warmth without requiring a dramatic gesture or story.\nNotice the viewpoint: you seem to look down from just above their shoulders. The basin, patterned floor, and woman's striped dress tilt toward you, making the space feel shallow. Cassatt's interest in Japanese prints helped shape this high viewpoint and the emphasis on flat areas of pattern. Follow the woman's hands, one steadying the child and the other tending the foot. Their arms draw your attention back to the gentle action at the center. Around them, stripes and floral patterns create a lively surface, while the exposed skin forms quieter areas. The painting invites you to notice how an ordinary routine can express attention and trust. We do not need to know exactly who these people are to recognize the intimacy of their moment. The painting is in the Art Institute of Chicago.",
  },
  {
    id: "two-sisters-on-the-terrace",
    title: "Two Sisters (On the Terrace)",
    artist: "Pierre-Auguste Renoir",
    year: "1881",
    medium: "Oil on canvas",
    image: twoSistersAsset.url,
    description:
      "Two young figures sit on a terrace beside the Seine, framed by greenery, boats, and a soft spring landscape. Pierre-Auguste Renoir painted this work in 1881 at Chatou, a favorite retreat outside Paris. Despite the title, the models were not sisters. Renoir created the impression of companionship through their placement, the shared setting, and the balance of their poses.\nStart with the older figure's bright red hat above her deep blue clothing. Then look at the younger child's flower-covered hat and the basket of colorful yarn at the lower left. These concentrated patches of color connect the figures to the surrounding garden. Their faces are painted with smoother, more controlled strokes than the loose, shimmering foliage and river behind them. That contrast helps them stand out while keeping the whole scene full of light. The terrace railing provides a firm horizontal line between the people and the changing outdoor world. Renoir's interest here is in the pleasure of looking: clear faces, rich color, and an atmosphere of leisure. The painting was shown at the Impressionist exhibition of 1882 and is now in the Art Institute of Chicago.",
  },
  {
    id: "the-dream",
    title: "The Dream",
    artist: "Henri Rousseau",
    year: "1910",
    medium: "Oil on canvas",
    image: dreamAsset.url,
    description:
      "A nude woman reclines on a red sofa in the middle of a dense jungle. Oversized leaves, bright flowers, watchful animals, and a partly hidden musician surround her. Henri Rousseau painted The Dream in 1910. The unexpected sofa makes the scene feel familiar and impossible at the same time. Rousseau explained that the woman was dreaming of being transported into the forest and listening to the musician's instrument.\nRousseau was self-taught and never traveled outside France. His tropical world grew from imagination and from sources such as botanical gardens, natural history museums, and the zoo in Paris. Look for the animals' eyes between the leaves, then find the musician almost absorbed into the vegetation. The plants overlap in distinct layers, but the space feels flatter than a realistic landscape. Crisp outlines and repeated leaf shapes make the foliage resemble an elaborate stage set. The woman's pale body and red sofa stand out against the many greens. This combination of precise detail and impossible setting helped make Rousseau an important influence on later Surrealist artists. The painting is in the Museum of Modern Art in New York.",
  },
];
