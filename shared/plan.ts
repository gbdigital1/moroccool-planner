import type { City } from "../src/glass/hints";

/** Who took a free-licence photo, and where it comes from. The licence asks for this to be shown. */
export type Credit = { by: string; license: string; licenseUrl: string; source: string };
export type Meal = "breakfast" | "brunch" | "lunch" | "dinner" | "sleep";
export type Stop = { id: string; time: string; name: string; why: string; kind: "food" | "sight" | "free" | "stay"; minutes?: number;
  /** Which part of the day this is. "place" is the hotel, when a meal is served there. */
  meal?: Meal; place?: string; photo?: string; credit?: Credit; url?: string; phone?: string; travel?: string; lat?: number | null; lng?: number | null };
export type Stay = Omit<Stop, "time" | "kind" | "travel" | "minutes" | "meal" | "place">;
export type Labels = Record<"day" | "view" | "change" | "stay" | "swap" | "remove" | "undo" | "call" | "back" | "changed" | Meal, string>;
export type Lang = "en" | "fr" | "ar" | "es";
/** What the traveller picks on the options sheet. Every field may be left out. */
export type Options = { who?: "solo" | "couple" | "family" | "friends"; pace?: "slow" | "balanced" | "full"; start?: string; meals?: "three" | "brunch"; wishes: string[]; needs: string[] };
export type Plan = {
  city: City; title: string; summary: string; dir?: "ltr" | "rtl"; labels?: Partial<Labels>; lang: Lang;
  /** One sentence about what the last change did. */
  note?: string;
  days: { city: City; date?: string; theme: string; stay: Stay | null; stops: Stop[] }[];
  /** Private to the server: sent back unchanged when the plan is edited. */
  state?: unknown;
};
/** Changes that need no AI. "open" shows a shared plan; the others rearrange one day, after "now" when it is under way. */
export type EditOp = { op: "swap" | "remove"; id: string; day?: number } | { op: "late" | "rain" | "tired" | "more"; day: number; now?: string } | { op: "open" };
/** "search" is Google's own block of search suggestions, which must be shown with an answer that used the web. */
export type Answer = { ask: string; text: string; sources: { title: string; url: string }[]; search?: string };
export type StoryPart = { id: string; text: string };
export type PlanEvent = { type: "step"; text: string } | { type: "plan"; plan: Plan } | { type: "answer"; answer: Answer } | { type: "error"; message: string };
