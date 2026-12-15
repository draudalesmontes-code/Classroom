import { z } from "zod";

export const outlineSchema = z.object({
  title: z.string(),
  days: z.array(
    z.object({
      dayIndex: z.number(),
      title: z.string(),
      objectives: z.string(),
      points: z.array(
        z.object({
          text: z.string(),
          chunkIds: z.array(z.string()),
        }),
      ),
    }),
  ),
});

export const deckSchema = z.object({
  title: z.string(),
  slides: z.array(
    z.object({
      title: z.string(),
      bullets: z.array(z.string()),
      notes: z.string(),
      citations: z.array(
        z.object({
          target: z.enum(["title", "bullet"]),
          targetIndex: z.number(),
          chunkId: z.string(),
          claim: z.string(),
        }),
      ),
    }),
  ),
});

export type OutlineJson = z.infer<typeof outlineSchema>;
export type DeckJson = z.infer<typeof deckSchema>;
