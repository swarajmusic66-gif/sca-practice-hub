import { Copy } from "lucide-react";
import type { StudentCredential } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/** Shows newly generated passwords. */
export function CredentialsDialog({ credentials, onClose }: { credentials: StudentCredential[] | null; onClose: () => void }) {
  const { toast } = useToast();

  const copyAll = async () => {
    const text = ["Student Name\tCourse Name\tStudent ID\tPassword",
      ...(credentials ?? []).map(c => `${c.fullName}\t${c.courseName}\t${c.studentId}\t${c.password}`)].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: "Copied to clipboard" });
    } catch {
      toast({ title: "Could not copy. Select the table and copy it manually.", variant: "destructive" });
    }
  };

  return (
    <Dialog open={!!credentials} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Login Credentials</DialogTitle>
          <DialogDescription>You can also view these later under Student Credentials.</DialogDescription>
        </DialogHeader>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student Name</TableHead>
                <TableHead>Course Name</TableHead>
                <TableHead>Student ID</TableHead>
                <TableHead>Password</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {credentials?.map(c => (
                <TableRow key={c.id}>
                  <TableCell>{c.fullName}</TableCell>
                  <TableCell>{c.courseName}</TableCell>
                  <TableCell className="font-mono text-xs whitespace-nowrap">{c.studentId}</TableCell>
                  <TableCell className="font-mono">{c.password}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={copyAll}><Copy className="h-4 w-4 mr-2" />Copy All</Button>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
