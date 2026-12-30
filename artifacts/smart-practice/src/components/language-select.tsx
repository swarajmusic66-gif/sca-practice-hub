import { Languages } from "lucide-react";
import type { Language } from "@workspace/api-client-react";
import { useLanguage, LANGUAGE_NAMES } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Native dropdown so it behaves well on phones. Languages the course lacks are shown but disabled. */
export function LanguageSelect({ className }: { className?: string }) {
  const { lang, available, setLanguage, t } = useLanguage();
  return (
    <label className={cn("inline-flex items-center gap-1.5 text-sm", className)}>
      <Languages className="h-4 w-4 shrink-0" aria-hidden />
      <span className="sr-only">{t("language")}</span>
      <select
        aria-label={t("language")}
        value={lang}
        onChange={(e) => setLanguage(e.target.value as Language)}
        className="max-w-[9rem] rounded-md border border-input bg-background text-foreground px-2 py-1.5 text-sm font-medium cursor-pointer"
      >
        {(Object.keys(LANGUAGE_NAMES) as Language[]).map((l) => (
          <option key={l} value={l} disabled={!available.includes(l)}>
            {LANGUAGE_NAMES[l]}{available.includes(l) ? "" : ` (${t("notAvailableYet")})`}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Says why English is showing when the remembered language can't be used right now. */
export function LanguageNotice() {
  const { lang, saved, t } = useLanguage();
  if (saved === lang) return null;
  return (
    <p role="status" className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
      {t("languageUnavailable", { language: LANGUAGE_NAMES[saved] })}
    </p>
  );
}
