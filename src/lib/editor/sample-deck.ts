import { citedContent, deckSources } from "./citations";
import { imageSourceLine } from "./images";
import { textElements, type EditorDeck, type ImagePick } from "./types";

export const sampleSources = [
  {
    title: "OpenStax Biology 2e · Overview of Photosynthesis",
    url: "https://openstax.org/books/biology-2e/pages/8-1-overview-of-photosynthesis",
  },
  {
    title: "OpenStax Biology 2e · Light-Dependent Reactions",
    url: "https://openstax.org/books/biology-2e/pages/8-2-the-light-dependent-reactions-of-photosynthesis",
  },
  {
    title: "OpenStax Biology 2e · Using Light Energy to Make Organic Molecules",
    url: "https://openstax.org/books/biology-2e/pages/8-3-using-light-energy-to-make-organic-molecules",
  },
];

export function sampleImages(description: string): ImagePick[] {
  return [
    ["Leaf_Tissue_Structure.svg", "Leaf tissues in cross section", "Zephyris", "3.0"],
    ["Chloroplast.svg", "Inside a chloroplast", "SuperManu", "3.0"],
    [
      "Simple_photosynthesis_overview.svg",
      "Inputs and outputs of photosynthesis",
      "Daniel Mayer and Yerpo",
      "4.0",
    ],
  ].map(([file, alt, creator, version], i) => {
    const sourceKind = i === 0 ? ("openverse" as const) : ("wikimedia" as const);
    const license = "CC BY-SA " + version;
    return {
      sourceKind,
      license,
      creator,
      alt,
      description,
      sourceLine: imageSourceLine({ sourceKind, creator, license }),
      url: "https://commons.wikimedia.org/wiki/Special:FilePath/" + file,
      landingUrl: "https://commons.wikimedia.org/wiki/File:" + file,
    };
  });
}

const content: [string, number, ...string[]][] = [
  ["Photosynthesis", 0, "Plants capture light energy", "They store energy in sugars"],
  [
    "What goes into a leaf?",
    0,
    "Roots take up water",
    "Carbon dioxide enters through tiny pores",
    "Sunlight reaches the green tissue",
  ],
  ["Inside the leaf", 0, "Stomata let gases move in and out", "Leaf cells contain chloroplasts"],
  [
    "Inside a chloroplast",
    1,
    "Thylakoids form stacks called grana",
    "Chlorophyll absorbs light",
    "Fluid called stroma surrounds the stacks",
  ],
  ["Light splits water", 1, "Light powers the reactions in thylakoids", "Splitting water releases oxygen"],
  ["Energy on the move", 1, "Light reactions make ATP and NADPH", "Both help power sugar production"],
  [
    "The Calvin cycle",
    2,
    "The cycle takes place in the stroma",
    "Carbon from carbon dioxide becomes part of G3P",
    "Plants use G3P to build sugars",
  ],
  ["Trace the energy", 0, "Light energy becomes chemical energy", "Sugars store energy for later use"],
];

// Supply database UUIDs for a seeded deck, or use stable local ids for previews.
export function sampleDeck(
  id = "photosynthesis",
  chunkIds = ["overview", "light", "cycle"],
  slideIds = content.map((_, i) => "s" + (i + 1)),
): EditorDeck {
  return {
    id,
    title: "Photosynthesis",
    slides: content.map(([title, index, ...lines], position) => {
      const source = sampleSources[index]!;
      const elements = textElements(
        title,
        lines.map((line) => line + " [" + (index + 1) + "]"),
      );
      const image = position === 3 ? sampleImages("Diagram of a chloroplast")[1] : undefined;
      if (image) elements.push({ id: "image", kind: "image", text: image.alt, position: elements.length });
      return {
        id: slideIds[position]!,
        position,
        elements,
        locked: false,
        image,
        animations: [],
        notes: "",
        citations: lines.map((claim, targetIndex) => ({
          target: "bullet",
          targetIndex,
          claim,
          chunkId: chunkIds[index]!,
          labelTitle: source.title,
          kind: "url",
          url: source.url,
          filename: null,
          pageNumber: null,
          chunkIndex: 0,
        })),
      };
    }),
  };
}

// For create_plan followed by save_editor_deck, supply fresh UUIDs for each teacher.
export function sampleSeed(deckId: string, slideIds: string[], chunkIds: string[]) {
  if (slideIds.length !== content.length || chunkIds.length !== sampleSources.length)
    throw new Error("Missing sample ids");
  const deck = sampleDeck(deckId, chunkIds, slideIds);
  const sources = sampleSources.map(({ title, url }, position) => ({
    kind: "url",
    title,
    url,
    position,
    chunks: [
      {
        id: chunkIds[position],
        chunkIndex: 0,
        text: deck.slides
          .flatMap((s) => s.citations.filter((c) => c.chunkId === chunkIds[position]).map((c) => c.claim))
          .join(". "),
      },
    ],
  }));
  return { deck, plan: { title: deck.title, dayCount: 1, sources } };
}

const sources = deckSources(sampleDeck());
export const recapProposal = {
  kind: "add_slide" as const,
  afterPosition: 5,
  slide: {
    id: "demo-recap",
    position: 6,
    locked: false,
    ...citedContent(
      "Recap: From light to stored energy",
      [
        "Chlorophyll captures light in the thylakoids.",
        "Splitting water releases oxygen.",
        "ATP and NADPH help power sugar production.",
      ].map((text) => ({ text, sourceIndex: 1 })),
      sources,
      sources.map((c) => c.chunkId),
    ),
    notes: "",
    animations: [],
  },
};
