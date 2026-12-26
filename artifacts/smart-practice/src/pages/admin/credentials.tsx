import { useState } from "react";
import { Eye, EyeOff, Key, Search } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useListStudentCredentials, getListStudentCredentialsQueryKey, useResetStudentPassword, type StudentCredentialRow, type StudentCredential } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { AdminLayout } from "@/components/layout/admin-layout";
import { CredentialsDialog } from "@/components/credentials-dialog";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export default function AdminCredentials() {
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [resetting, setResetting] = useState<StudentCredentialRow | null>(null);
  const [credentials, setCredentials] = useState<StudentCredential[] | null>(null);
  const [shown, setShown] = useState<number[]>([]);
  const queryClient = useQueryClient();
  const { data: students = [], isLoading } = useListStudentCredentials();

  const resetMutation = useResetStudentPassword({
    mutation: {
      onSuccess: (data) => {
        setCredentials([data]);
        queryClient.invalidateQueries({ queryKey: getListStudentCredentialsQueryKey() });
      },
      onError: () => toast({ title: "Password reset failed", variant: "destructive" }),
    },
  });

  const term = search.trim().toLowerCase();
  const visible = students.filter(s => [s.fullName, s.studentId, s.courseName].some(v => v.toLowerCase().includes(term)));

  return (
    <AdminLayout>
      <div className="space-y-6 max-w-7xl mx-auto">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-primary flex items-center gap-2">
            <Key className="h-8 w-8 text-accent" />
            Student Credentials
          </h1>
          <p className="text-muted-foreground mt-1">Visible to the admin only. Reset a password to view it for older accounts.</p>
        </div>

        <Card className="shadow-sm border-t-4 border-t-primary">
          <CardHeader className="bg-muted/10 border-b pb-4">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                <CardTitle>All Credentials</CardTitle>
                <CardDescription>{isLoading ? "Loading..." : `Showing ${visible.length} students`}</CardDescription>
              </div>
              <div className="relative w-full md:w-[280px]">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input type="search" placeholder="Search name, ID or course..." className="pl-9" value={search} onChange={e => setSearch(e.target.value)} />
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="p-6 space-y-4">{[1, 2, 3].map(i => <Skeleton key={i} className="h-14 w-full" />)}</div>
            ) : visible.length === 0 ? (
              <p className="text-center py-16 text-muted-foreground">No students found</p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/5">
                      <TableHead>Student Name</TableHead>
                      <TableHead>Course Name</TableHead>
                      <TableHead>Student ID</TableHead>
                      <TableHead>Password</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visible.map(s => (
                      <TableRow key={s.id} className="hover:bg-muted/30">
                        <TableCell className="font-semibold">{s.fullName}</TableCell>
                        <TableCell>{s.courseName}</TableCell>
                        <TableCell className="font-mono text-xs text-primary whitespace-nowrap">{s.studentId}</TableCell>
                        <TableCell className="whitespace-nowrap">
                          {s.password === null ? (
                            <Badge variant="outline">Reset to view</Badge>
                          ) : (
                            <>
                              <span className="font-mono inline-block min-w-[90px]">{shown.includes(s.id) ? s.password : "••••••••"}</span>
                              <Button variant="ghost" size="icon" aria-label={`${shown.includes(s.id) ? "Hide" : "Show"} password of ${s.fullName}`}
                                onClick={() => setShown(ids => ids.includes(s.id) ? ids.filter(i => i !== s.id) : [...ids, s.id])}>
                                {shown.includes(s.id) ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                              </Button>
                            </>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button variant="outline" size="sm" onClick={() => setResetting(s)} disabled={resetMutation.isPending}>Reset Password</Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        <AlertDialog open={!!resetting} onOpenChange={open => !open && setResetting(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Reset password?</AlertDialogTitle>
              <AlertDialogDescription>
                The current password for <strong className="text-foreground">{resetting?.fullName} ({resetting?.studentId})</strong> will stop working.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={() => resetting && resetMutation.mutate({ id: resetting.id })}>Reset Password</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <CredentialsDialog credentials={credentials} onClose={() => setCredentials(null)} />
      </div>
    </AdminLayout>
  );
}
