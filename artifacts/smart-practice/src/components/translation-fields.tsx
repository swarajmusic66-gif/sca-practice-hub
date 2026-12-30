import { useWatch, type Control } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormControl, FormField, FormItem, FormMessage } from "@/components/ui/form";
import { OPTION_LETTERS } from "@/components/multi-options-editor";

export const TRANSLATION_LANGUAGES = [
  { code: "hi", name: "Hindi" },
  { code: "mr", name: "Marathi" },
] as const;

/** Hindi and Marathi wording for the question being edited. Marks and answers are shared with English. */
export function TranslationFields({ control, optionIds }: { control: Control<any>; optionIds: string[] }) {
  const type = useWatch({ control, name: "questionType" });
  const count = type === "multiple" ? optionIds.length : 4;

  const box = (name: string, label: string, long = false, key = name) => (
    <FormField
      key={key}
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormControl>
            {long
              ? <Textarea aria-label={label} placeholder={label} className="resize-none" {...field} value={field.value ?? ""} />
              : <Input aria-label={label} placeholder={label} {...field} value={field.value ?? ""} />}
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Translations are optional, but fill a language completely or leave it empty. Students can choose a language only when every question in the course has it.
      </p>
      {TRANSLATION_LANGUAGES.map(({ code, name }) => (
        <details key={code} className="border rounded-lg p-3 bg-muted/10">
          <summary className="font-semibold text-sm cursor-pointer">{name} translation</summary>
          <div className="space-y-3 pt-3" lang={code}>
            {box(`tr.${code}.topic`, `${name} topic`)}
            {box(`tr.${code}.question`, `${name} question`, true)}
            {OPTION_LETTERS.slice(0, count).map((letter, i) =>
              box(
                type === "multiple" ? `options.${i}.${code}` : `tr.${code}.${letter.toLowerCase()}`,
                `${name} option ${letter}`,
                false,
                // Re-created when options move, so each box shows its own option's text.
                type === "multiple" ? `${optionIds[i]}-${i}-${code}` : undefined,
              ),
            )}
          </div>
        </details>
      ))}
    </div>
  );
}
