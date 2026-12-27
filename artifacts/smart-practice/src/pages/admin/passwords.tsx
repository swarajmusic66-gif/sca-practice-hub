import { useState } from "react";
import { Lock, Search } from "lucide-react";
import { useListStudentCredentials } from "@workspace/api-client-react";
import { AdminLayout } from "@/components/layout/admin-layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default function AdminPasswords() {
  const [search, setSearch] = useState("");
  const { data: students = [], isLoading, isError } = useListStudentCredentials();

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
                        {s.password === null
                          ? <span className="text-muted-foreground">Not available yet</span>
                          : <span className="font-mono">{s.password}</span>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}
