import { useWatch, type Control, type UseFieldArrayReturn } from "react-hook-form";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { FormControl, FormField, FormItem, FormMessage } from "@/components/ui/form";

export const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];

/** Options, correct answers and marking for a Multiple Select MCQ. */
export function MultiOptionsEditor({ control, list }: { control: Control<any>; list: UseFieldArrayReturn<any> }) {
  // The list is owned by the form so the translation boxes always match it.
  const { fields, append, remove } = list;
  const options: { correct: boolean }[] = useWatch({ control, name: "options" }) ?? [];

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">Tick every correct answer (at least two).</p>
      {fields.map((item, i) => (
        <div key={item.id} className={`flex items-start gap-2 border rounded-md p-3 ${options[i]?.correct ? "bg-primary/5 border-primary/50" : "bg-background"}`}>
          <FormField
            control={control}
            name={`options.${i}.correct`}
            render={({ field }) => (
              <Checkbox
                className="mt-2"
                aria-label={`Option ${OPTION_LETTERS[i]} is correct`}
                checked={!!field.value}
                onCheckedChange={(v) => field.onChange(v === true)}
              />
            )}
          />
          <div className="flex-1 min-w-0">
            <span className="text-sm font-bold mb-1 block">
              Option {OPTION_LETTERS[i]} {options[i]?.correct && <Badge variant="default" className="ml-2 py-0 h-4 text-[10px]">Correct</Badge>}
            </span>
            <FormField
              control={control}
              name={`options.${i}.text`}
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <Input placeholder={`Answer text for option ${OPTION_LETTERS[i]}`} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <Button
            type="button" variant="ghost" size="icon" className="mt-5 shrink-0 text-destructive hover:bg-destructive/10"
            aria-label={`Delete option ${OPTION_LETTERS[i]}`} disabled={fields.length <= 2} onClick={() => remove(i)}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" disabled={fields.length >= 8} onClick={() => append({ text: "", correct: false, hi: "", mr: "" })}>
        <Plus className="h-4 w-4 mr-1" /> Add Option
      </Button>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t pt-4">
        <FormField
          control={control}
          name="marks"
          render={({ field }) => (
            <FormItem>
              <Label htmlFor="marks">Marks</Label>
              <FormControl>
                <Input id="marks" type="number" min="0.5" max="100" step="0.5" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={control}
          name="partialMarking"
          render={({ field }) => (
            <div className="flex items-start gap-2 sm:pt-7">
              <Checkbox id="partial" checked={!!field.value} onCheckedChange={(v) => field.onChange(v === true)} />
              <Label htmlFor="partial" className="cursor-pointer leading-snug">
                Partial marking
                <span className="block text-xs font-normal text-muted-foreground">Part marks for some correct picks; wrong picks cancel them.</span>
              </Label>
            </div>
          )}
        />
      </div>
    </div>
  );
}
