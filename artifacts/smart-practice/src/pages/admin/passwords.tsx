import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, Lock, Search } from "lucide-react";
import { useListStudentCredentials, getListStudentCredentialsQueryKey, useResetStudentPassword, type StudentCredentialRow } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { AdminLayout } from "@/components/layout/admin-layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export default function AdminPasswords() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [shown, setShown] = useState<number[]>([]);
  const [resetting, setResetting] = useState<StudentCredentialRow | null>(null);
  const { data: students = [], isLoading, isError } = useListStudentCredentials();

  const resetMutation = useResetStudentPassword({
    mutation: {
      onSuccess: async (data) => {
        await queryClient.invalidateQueries({ queryKey: getListStudentCredentialsQueryKey() });
        setShown(current => [...current, data.id]);
        toast({ title: `New password set for ${data.fullName}` });
      },
      onError: () => toast({ title: "Password reset failed", variant: "destructive" }),
    },
  });

  const term = search.trim().toLowerCase();
  const visible = students.filter(s => s.fullName.toLowerCase().includes(term));

  return (
    <AdminLayout>
      <div className="space-y-6 max-w-7xl mx-auto">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-primary flex items-center gap-2">
            <Lock className="h-8 w-8 text-accent" />
            All Students &amp; Passwords
          </h1>
          <p className="text-muted-foreground mt-1">Visible to the admin only.</p>
        </div>

        <Card className="shadow-sm border-t-4 border-t-primary">
          <CardHeader className="bg-muted/10 border-b pb-4">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                <CardTitle>All Students</CardTitle>
                <CardDescription>{isLoading ? "Loading..." : `Showing ${visible.length} students`}</CardDescription>
              </div>
              <div className="relative w-full md:w-[280px]">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input type="search" aria-label="Search by Student Name" placeholder="Search by Student Name" className="pl-9" value={search} onChange={e => setSearch(e.target.value)} />
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="p-6 space-y-4">{[1, 2, 3].map(i => <Skeleton key={i} className="h-14 w-full" />)}</div>
            ) : isError ? (
              <p className="text-center py-16 text-destructive">Could not load students. Refresh the page or log in again.</p>
            ) : visible.length === 0 ? (
              <p className="text-center py-16 text-muted-foreground">No students found</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/5">
                    <TableHead>Student Name</TableHead>
                    <TableHead>Password</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visible.map(s => (
                    <TableRow key={s.id} className="hover:bg-muted/30">
                      <TableCell className="font-semibold">{s.fullName}</TableCell>
                      <TableCell>
                        {s.password === null ? (
                          <Button variant="outline" size="sm" onClick={() => setResetting(s)} disabled={resetMutation.isPending}>Reset Password</Button>
                        ) : (
                          <span className="flex items-center gap-2">
                            <span className="font-mono inline-block min-w-[90px]">{shown.includes(s.id) ? s.password : "••••••••"}</span>
                            <Button variant="ghost" size="icon" aria-label={`${shown.includes(s.id) ? "Hide" : "Show"} password of ${s.fullName}`}
                              onClick={() => setShown(current => current.includes(s.id) ? current.filter(id => id !== s.id) : [...current, s.id])}>
                              {shown.includes(s.id) ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </Button>
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <AlertDialog open={!!resetting} onOpenChange={open => !open && setResetting(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Reset password?</AlertDialogTitle>
              <AlertDialogDescription>
                The current password for <strong className="text-foreground">{resetting?.fullName}</strong> will stop working.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={() => resetting && resetMutation.mutate({ id: resetting.id })}>Reset Password</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </AdminLayout>
  );
}
