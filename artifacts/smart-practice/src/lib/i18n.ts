import { format } from "date-fns";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetMe, useGetLanguage, useSetLanguage, getGetLanguageQueryKey,
  type Language, type LanguageState, type Translations,
} from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { STRINGS } from "./i18n-strings";

export const LANGUAGE_NAMES: Record<Language, string> = { en: "English", hi: "हिन्दी", mr: "मराठी" };
const COLUMN: Record<Language, number> = { en: 0, hi: 1, mr: 2 };

export type StringKey = keyof typeof STRINGS;

type Localizable = {
  topic: string; question?: string; questionType?: string; options?: string[] | null;
  optionA?: string; optionB?: string; optionC?: string; optionD?: string;
  translations?: Translations;
};

/**
 * The wording of one question in one language, or null when it has no complete translation.
 * Never mixes languages: callers show a notice instead.
 */
export function localizeQuestion(q: Localizable, lang: Language) {
  const english = q.options ?? [q.optionA ?? "", q.optionB ?? "", q.optionC ?? "", q.optionD ?? ""];
  if (lang === "en") return { topic: q.topic, question: q.question ?? "", options: english };
  const t = q.translations?.[lang];
  return t && t.options.length === english.length ? t : null;
}

/** The student's language, translated wording and the switcher. Changing it only re-renders text. */
export function useLanguage() {
  const { data: me } = useGetMe();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const key = getGetLanguageQueryKey();
  const enabled = me?.role === "student";
  const query = useGetLanguage({ query: { queryKey: key, enabled, staleTime: 60_000, refetchOnWindowFocus: false } });

  const saved: Language = query.data?.language ?? "en";
  const available: Language[] = query.data?.available ?? ["en"];
  const lang: Language = available.includes(saved) ? saved : "en";

  const t = (name: StringKey, vars: Record<string, string | number> = {}) =>
    STRINGS[name][COLUMN[lang]].replace(/\{(\w+)\}/g, (_, v) => String(vars[v] ?? ""));

  const save = useSetLanguage({
    mutation: {
      onError: () => {
        toast({ title: t("languageSaveFailed"), variant: "destructive" });
        queryClient.invalidateQueries({ queryKey: key });
      },
    },
  });

  return {
    lang,
    saved,
    available,
    t,
    isLoading: enabled && query.isPending,
    setLanguage: (language: Language) => {
      queryClient.setQueryData<LanguageState>(key, (old) => old && { ...old, language });
      save.mutate({ data: { language } });
    },
    courseName: (id: number | undefined, english: string | undefined) =>
      lang === "en" ? (english ?? "") : (query.data?.courses.find((c) => c.id === id)?.names?.[lang] ?? t("untranslated")),
    formatDate: (value: string, style: "date" | "time" | "dateTime" | "long") => {
      const date = new Date(value);
      if (lang === "en") {
        const patterns = { date: "MMM d, yyyy", time: "h:mm a", dateTime: "MMM d, yyyy • h:mm a", long: "MMM d, yyyy 'at' h:mm a" };
        return format(date, patterns[style]);
      }
      return new Intl.DateTimeFormat(`${lang}-IN-u-nu-latn`, {
        ...(style !== "time" && { day: "numeric", month: "short", year: "numeric" }),
        ...(style !== "date" && { hour: "numeric", minute: "2-digit" }),
      }).format(date);
    },
  };
}
