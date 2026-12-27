import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useBulkCreateStudents, getListStudentsQueryKey, type Course, type StudentCredential } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Row = { key: number; fullName: string; courseId: string };
let nextKey = 0;
const emptyRow = (): Row => ({ key: nextKey++, fullName: "", courseId: "" });

export function MultiAddDialog({ open, onOpenChange, courses, onCreated }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  courses: Course[];
  onCreated: (credentials: StudentCredential[]) => void;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [rows, setRows] = useState<Row[]>(() => [emptyRow()]);

  const mutation = useBulkCreateStudents({
    mutation: {
      onSuccess: (data) => {
        toast({ title: `${data.length} students registered` });
        queryClient.invalidateQueries({ queryKey: getListStudentsQueryKey() });
        setRows([emptyRow()]);
        onOpenChange(false);
        onCreated(data);
      },
      onError: () => toast({ title: "Registration failed. No students were saved.", variant: "destructive" }),
    },
  });

  const update = (key: number, patch: Partial<Row>) =>
    setRows(current => current.map(r => (r.key === key ? { ...r, ...patch } : r)));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (rows.some(r => r.fullName.trim().length < 3 || !r.courseId)) {
      toast({ title: "Each row needs a student name (3+ letters) and a course", variant: "destructive" });
      return;
    }
    mutation.mutate({ data: { students: rows.map(r => ({ fullName: r.fullName.trim(), courseId: Number(r.courseId) })) } });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Multi Add Students</DialogTitle>
          <DialogDescription>Each student gets a unique Student ID. The password is their first name in small letters plus the last 2 digits of the Student ID.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3 py-2">
          {rows.map((row, i) => (
            <div key={row.key} className="flex flex-col sm:flex-row gap-2 border rounded-lg p-3 bg-muted/10">
              <Input aria-label={`Student Name ${i + 1}`} placeholder="Student Name" value={row.fullName}
                onChange={e => update(row.key, { fullName: e.target.value })} className="sm:flex-1" />
              <Select value={row.courseId} onValueChange={courseId => update(row.key, { courseId })}>
                <SelectTrigger aria-label={`Course Name ${i + 1}`} className="sm:w-[220px]"><SelectValue placeholder="Course Name" /></SelectTrigger>
                <SelectContent>
                  {courses.filter(c => c.status === "active").map(c => (
                    <SelectItem key={c.id} value={String(c.id)}>{c.courseName}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button type="button" variant="ghost" size="icon" aria-label={`Remove row ${i + 1}`} disabled={rows.length === 1}
                onClick={() => setRows(current => current.filter(r => r.key !== row.key))}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
          <Button type="button" variant="outline" disabled={rows.length >= 100} onClick={() => setRows(current => [...current, emptyRow()])}>
            <Plus className="h-4 w-4 mr-2" /> Add More
          </Button>
          <DialogFooter className="pt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={mutation.isPending}>{mutation.isPending ? "Saving..." : "Submit All Students"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
