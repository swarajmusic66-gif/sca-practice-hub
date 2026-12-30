import { useState, useEffect } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { 
  Plus, 
  Search, 
  Edit, 
  Trash2, 
  HelpCircle,
  Upload,
  Filter,
  CheckCircle2
} from "lucide-react";
import { 
  useListQuestions, 
  useCreateQuestion, 
  useUpdateQuestion, 
  useDeleteQuestion,
  useBulkUploadQuestions,
  useListCourses,
  getListQuestionsQueryKey,
  Question,
  QuestionDifficulty
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";

import { AdminLayout } from "@/components/layout/admin-layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Textarea } from "@/components/ui/textarea";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { MultiOptionsEditor, OPTION_LETTERS } from "@/components/multi-options-editor";
import { TranslationFields, TRANSLATION_LANGUAGES } from "@/components/translation-fields";

const translationSchema = z.object({
  topic: z.string(), question: z.string(), a: z.string(), b: z.string(), c: z.string(), d: z.string(),
});
const blankTranslation = () => ({ topic: "", question: "", a: "", b: "", c: "", d: "" });

const questionSchema = z.object({
  courseId: z.coerce.number().min(1, "Course selection is required"),
  topic: z.string().min(2, "Topic is required"),
  question: z.string().min(5, "Question text is required"),
  questionType: z.enum(["single", "multiple"]),
  optionA: z.string(),
  optionB: z.string(),
  optionC: z.string(),
  optionD: z.string(),
  correctAnswer: z.string(),
  options: z.array(z.object({ text: z.string(), correct: z.boolean(), hi: z.string(), mr: z.string() })),
  tr: z.object({ hi: translationSchema, mr: translationSchema }),
  marks: z.coerce.number(),
  partialMarking: z.boolean(),
  difficulty: z.enum(["easy", "medium", "hard"]),
}).superRefine((v, ctx) => {
  const fail = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
  // A started translation must be complete, so students never see a mix of languages.
  for (const { code, name } of TRANSLATION_LANGUAGES) {
    const t = v.tr[code];
    const fields = [
      { path: ["tr", code, "topic"], value: t.topic },
      { path: ["tr", code, "question"], value: t.question },
      ...(v.questionType === "multiple"
        ? v.options.map((o, i) => ({ path: ["options", i, code], value: o[code] }))
        : (["a", "b", "c", "d"] as const).map((k) => ({ path: ["tr", code, k], value: t[k] }))),
    ];
    if (fields.some((f) => f.value.trim())) {
      fields.filter((f) => !f.value.trim()).forEach((f) => fail(f.path, `Complete the ${name} translation or clear it`));
    }
  }
  if (v.questionType === "single") {
    (["A", "B", "C", "D"] as const).forEach((l) => {
      if (!v[`option${l}`].trim()) fail([`option${l}`], `Option ${l} is required`);
    });
    return;
  }
  v.options.forEach((o, i) => { if (!o.text.trim()) fail(["options", i, "text"], "Enter the option text or delete it"); });
  if (v.options.filter((o) => o.correct).length < 2) fail(["correctAnswer"], "Tick at least two correct answers");
  if (!(v.marks > 0 && v.marks <= 100)) fail(["marks"], "Marks must be between 0 and 100");
});

type QuestionFormValues = z.infer<typeof questionSchema>;

// Shown in the empty bulk upload box: one question of each type.
const BULK_EXAMPLE = `[
  {
    "topic": "Word",
    "question": "What is Ctrl+C?",
    "optionA": "Copy",
    "optionB": "Paste",
    "optionC": "Cut",
    "optionD": "Undo",
    "correctAnswer": "A",
    "difficulty": "easy",
    "translations": {
      "hi": { "topic": "वर्ड", "question": "Ctrl+C क्या करता है?", "options": ["कॉपी", "पेस्ट", "कट", "अनडू"] },
      "mr": { "topic": "वर्ड", "question": "Ctrl+C काय करते?", "options": ["कॉपी", "पेस्ट", "कट", "अनडू"] }
    }
  },
  {
    "questionType": "multiple",
    "topic": "Hardware",
    "question": "Which are input devices?",
    "options": ["Keyboard", "Monitor", "Mouse", "Speaker"],
    "correctAnswer": "A,C",
    "marks": 2,
    "partialMarking": true,
    "difficulty": "easy"
  }
]`;

const blankOption = () => ({ text: "", correct: false, hi: "", mr: "" });
const blankOptions = () => [0, 1, 2, 3].map(blankOption);

const blankQuestion = (courseId: number): QuestionFormValues => ({
  courseId, topic: "", question: "", questionType: "single",
  optionA: "", optionB: "", optionC: "", optionD: "", correctAnswer: "A",
  options: blankOptions(), tr: { hi: blankTranslation(), mr: blankTranslation() }, marks: 1, partialMarking: false, difficulty: "medium",
});

const toFormValues = (q: Question): QuestionFormValues => {
  const multiple = q.questionType === "multiple";
  const correct = q.correctAnswer.split(",");
  return {
    courseId: q.courseId, topic: q.topic, question: q.question, difficulty: q.difficulty,
    questionType: multiple ? "multiple" : "single",
    optionA: q.optionA, optionB: q.optionB, optionC: q.optionC, optionD: q.optionD,
    correctAnswer: multiple ? "A" : q.correctAnswer,
    options: multiple && q.options
      ? q.options.map((text, i) => ({
          text, correct: correct.includes(OPTION_LETTERS[i]),
          hi: q.translations?.hi?.options[i] ?? "", mr: q.translations?.mr?.options[i] ?? "",
        }))
      : [q.optionA, q.optionB, q.optionC, q.optionD].map((text) => ({ ...blankOption(), text })),
    tr: Object.fromEntries(TRANSLATION_LANGUAGES.map(({ code }) => {
      const t = q.translations?.[code];
      const [a = "", b = "", c = "", d = ""] = multiple ? [] : (t?.options ?? []);
      return [code, { topic: t?.topic ?? "", question: t?.question ?? "", a, b, c, d }];
    })) as QuestionFormValues["tr"],
    marks: q.marks ?? 1,
    partialMarking: q.partialMarking ?? false,
  };
};

// What the API stores: multiple-select sends the option list and the correct letters, e.g. "A,C".
const toPayload = ({ options, tr, ...rest }: QuestionFormValues) => {
  const translated = (code: "hi" | "mr") => ({
    topic: tr[code].topic,
    question: tr[code].question,
    options: rest.questionType === "multiple" ? options.map((o) => o[code]) : [tr[code].a, tr[code].b, tr[code].c, tr[code].d],
  });
  const v = { ...rest, translations: { hi: translated("hi"), mr: translated("mr") } };
  if (v.questionType === "single") return { ...v, options: null };
  const text = options.map((o) => o.text.trim());
  return {
    ...v,
    options: text,
    optionA: text[0] ?? "", optionB: text[1] ?? "", optionC: text[2] ?? "", optionD: text[3] ?? "",
    correctAnswer: options.flatMap((o, i) => (o.correct ? [OPTION_LETTERS[i]] : [])).join(","),
  };
};

export default function AdminQuestions() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  // Filters
  const [searchTerm, setSearchTerm] = useState("");
  const [courseFilter, setCourseFilter] = useState<string>("all");
  const [difficultyFilter, setDifficultyFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const limit = 20;
  
  // Modals state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [deletingQuestion, setDeletingQuestion] = useState<Question | null>(null);
  const [jsonInput, setJsonInput] = useState("");
  const [uploadCourseId, setUploadCourseId] = useState<string>("");

  // Queries
  const { data: courses = [] } = useListCourses({ status: "active" });
  
  // Auto-select first course if available
  useEffect(() => {
    if (courses.length > 0 && courseFilter === "all") {
      setCourseFilter(courses[0].id.toString());
    }
  }, [courses, courseFilter]);

  const questionParams = {
    courseId: courseFilter !== "all" ? parseInt(courseFilter) : undefined,
    difficulty: difficultyFilter !== "all" ? (difficultyFilter as QuestionDifficulty) : undefined,
    search: searchTerm || undefined,
    limit,
    offset: (page - 1) * limit
  };
  const { data: questionsData, isLoading } = useListQuestions(questionParams, {
    query: {
      queryKey: getListQuestionsQueryKey(questionParams),
      enabled: courseFilter !== "all"
    }
  });

  const questions = questionsData?.questions || [];
  // The whole course, to show how much is left to translate.
  const allParams = { courseId: questionParams.courseId, limit: 5000 };
  const { data: all } = useListQuestions(allParams, {
    query: { queryKey: getListQuestionsQueryKey(allParams), enabled: courseFilter !== "all" },
  });
  const course = courses.find((c) => c.id.toString() === courseFilter);
  const total = questionsData?.total || 0;
  const totalPages = Math.ceil(total / limit);

  // Mutations
  const createMutation = useCreateQuestion({
    mutation: {
      onSuccess: () => {
        toast({ title: "Question added successfully" });
        queryClient.invalidateQueries({ queryKey: getListQuestionsQueryKey() });
        setIsFormOpen(false);
      },
      onError: () => toast({ title: "Failed to add question", variant: "destructive" })
    }
  });

  const updateMutation = useUpdateQuestion({
    mutation: {
      onSuccess: () => {
        toast({ title: "Question updated successfully" });
        queryClient.invalidateQueries({ queryKey: getListQuestionsQueryKey() });
        setIsFormOpen(false);
        setEditingQuestion(null);
      },
      onError: () => toast({ title: "Update failed", variant: "destructive" })
    }
  });

  const deleteMutation = useDeleteQuestion({
    mutation: {
      onSuccess: () => {
        toast({ title: "Question deleted" });
        queryClient.invalidateQueries({ queryKey: getListQuestionsQueryKey() });
        setIsDeleteOpen(false);
      },
      onError: () => toast({ title: "Deletion failed", variant: "destructive" })
    }
  });

  const uploadMutation = useBulkUploadQuestions({
    mutation: {
      onSuccess: (data) => {
        toast({ 
          title: "Bulk upload complete", 
          description: `Successfully inserted ${data.inserted} questions. ${data.failed > 0 ? `Failed: ${data.failed}. ${(data.errors ?? []).slice(0, 3).join('; ')}` : ''}`
        });
        queryClient.invalidateQueries({ queryKey: getListQuestionsQueryKey() });
        setIsUploadOpen(false);
        setJsonInput("");
      },
      onError: (error) => {
        toast({ 
          title: "Upload failed", 
          description: (error?.data as any)?.error || "Invalid JSON format or data structure",
          variant: "destructive" 
        });
      }
    }
  });

  // Form setup
  const form = useForm<QuestionFormValues>({
    resolver: zodResolver(questionSchema) as any,
    defaultValues: blankQuestion(courseFilter !== "all" ? parseInt(courseFilter) : 0),
  });
  const questionType = form.watch("questionType");
  const optionList = useFieldArray({ control: form.control, name: "options" });

  // Reset form when editing changes
  useEffect(() => {
    form.reset(editingQuestion
      ? toFormValues(editingQuestion)
      : blankQuestion(courseFilter !== "all" ? parseInt(courseFilter) : 0));
  }, [editingQuestion, form, courseFilter, isFormOpen]);

  const onSubmit = (values: QuestionFormValues) => {
    const data = toPayload(values);
    if (editingQuestion) {
      updateMutation.mutate({ id: editingQuestion.id, data });
    } else {
      createMutation.mutate({ data });
    }
  };

  const handleBulkUpload = () => {
    if (!uploadCourseId) {
      toast({ title: "Please select a course", variant: "destructive" });
      return;
    }
    
    try {
      const parsedJson = JSON.parse(jsonInput);
      if (!Array.isArray(parsedJson)) {
        throw new Error("JSON must be an array of questions");
      }
      
      uploadMutation.mutate({
        data: {
          courseId: parseInt(uploadCourseId),
          questions: parsedJson
        }
      });
    } catch (e) {
      toast({ 
        title: "Invalid JSON", 
        description: e instanceof Error ? e.message : "Parse error",
        variant: "destructive" 
      });
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6 max-w-7xl mx-auto">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-primary flex items-center gap-2">
              <HelpCircle className="h-8 w-8 text-accent" />
              Question Bank
            </h1>
            <p className="text-muted-foreground mt-1">Manage questions across all courses.</p>
          </div>
          
          <div className="flex gap-2 shrink-0">
            <Button 
              variant="outline"
              onClick={() => {
                setUploadCourseId(courseFilter !== "all" ? courseFilter : "");
                setJsonInput("");
                setIsUploadOpen(true);
              }} 
            >
              <Upload className="h-4 w-4 mr-2" /> Bulk Upload
            </Button>
            <Button 
              onClick={() => {
                setEditingQuestion(null);
                setIsFormOpen(true);
              }} 
            >
              <Plus className="h-4 w-4 mr-2" /> Add Question
            </Button>
          </div>
        </div>

        {/* Filters Card */}
        <Card className="shadow-sm border-t-4 border-t-primary">
          <CardContent className="p-4 flex flex-col md:flex-row gap-4 items-end md:items-center bg-muted/10">
            <div className="w-full md:w-1/3">
              <Label className="mb-2 block text-xs uppercase tracking-wider text-muted-foreground font-bold">Select Course</Label>
              <Select value={courseFilter} onValueChange={(val) => { setCourseFilter(val); setPage(1); }}>
                <SelectTrigger className="bg-background font-semibold">
                  <SelectValue placeholder="Select Course" />
                </SelectTrigger>
                <SelectContent>
                  {courses.map(c => (
                    <SelectItem key={c.id} value={c.id.toString()}>{c.courseName}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            <div className="w-full md:w-1/4">
              <Label className="mb-2 block text-xs uppercase tracking-wider text-muted-foreground font-bold">Difficulty</Label>
              <Select value={difficultyFilter} onValueChange={(val) => { setDifficultyFilter(val); setPage(1); }}>
                <SelectTrigger className="bg-background">
                  <SelectValue placeholder="All Difficulties" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Difficulties</SelectItem>
                  <SelectItem value="easy">Easy</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="hard">Hard</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <div className="w-full md:flex-1">
              <Label className="mb-2 block text-xs uppercase tracking-wider text-muted-foreground font-bold">Search Questions</Label>
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input 
                  type="search" 
                  placeholder="Search by topic or content..." 
                  className="pl-9 bg-background" 
                  value={searchTerm}
                  onChange={(e) => { setSearchTerm(e.target.value); setPage(1); }}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {course && all && (
          <p className="text-sm text-muted-foreground">
            {TRANSLATION_LANGUAGES.map(({ code, name }) => {
              const done = all.questions.filter((x) => x.translations?.[code]).length;
              const named = !!course.nameTranslations?.[code];
              const ready = named && all.total > 0 && done === all.total;
              return `${name}: ${done} of ${all.total} questions translated, course name ${named ? "added" : "missing"}${ready ? " (students can choose it)" : ""}`;
            }).join(" · ")}
          </p>
        )}

        {/* Questions Table */}
        <Card className="shadow-sm">
          <CardHeader className="py-4 border-b">
            <div className="flex justify-between items-center">
              <CardTitle className="text-lg">Questions Directory</CardTitle>
              <Badge variant="outline" className="font-mono">
                {isLoading ? "..." : total} Items
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {courseFilter === "all" ? (
              <div className="text-center py-20 px-4">
                <Filter className="h-12 w-12 text-muted-foreground opacity-20 mx-auto mb-4" />
                <h3 className="text-lg font-medium">Please select a course</h3>
                <p className="text-muted-foreground mt-1">Choose a course from the dropdown above to view its question bank.</p>
              </div>
            ) : isLoading ? (
              <div className="p-6 space-y-4">
                {[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-20 w-full" />)}
              </div>
            ) : questions.length === 0 ? (
              <div className="text-center py-16 px-4">
                <HelpCircle className="h-12 w-12 text-muted-foreground opacity-20 mx-auto mb-4" />
                <h3 className="text-lg font-medium">No questions found</h3>
                <p className="text-muted-foreground mt-1">Start building the bank by adding questions.</p>
              </div>
            ) : (
              <div className="divide-y">
                {questions.map((q) => (
                  <div key={q.id} className="p-4 hover:bg-muted/10 transition-colors">
                    <div className="flex justify-between items-start gap-4 mb-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <Badge variant="outline" className="text-[10px] uppercase font-bold tracking-wider">{q.topic}</Badge>
                          <Badge 
                            variant="secondary" 
                            className={`text-[10px] uppercase font-bold tracking-wider ${
                              q.difficulty === 'easy' ? 'bg-green-100 text-green-700' :
                              q.difficulty === 'medium' ? 'bg-amber-100 text-amber-700' :
                              'bg-red-100 text-red-700'
                            }`}
                          >
                            {q.difficulty}
                          </Badge>
                          {TRANSLATION_LANGUAGES.map(({ code, name }) => (
                            <Badge key={code} variant="outline" className={`text-[10px] ${q.translations?.[code] ? "text-green-700 border-green-300" : "text-muted-foreground"}`}>
                              {name} {q.translations?.[code] ? "✓" : "missing"}
                            </Badge>
                          ))}
                          {q.questionType === "multiple" && (
                            <Badge className="text-[10px] uppercase font-bold tracking-wider">
                              Multiple Select · {q.marks} {q.marks === 1 ? "mark" : "marks"}
                            </Badge>
                          )}
                        </div>
                        <p className="font-semibold text-sm md:text-base leading-snug mt-1">{q.question}</p>
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <Button variant="ghost" size="icon" onClick={() => { setEditingQuestion(q); setIsFormOpen(true); }}>
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" className="text-destructive hover:bg-destructive/10" onClick={() => { setDeletingQuestion(q); setIsDeleteOpen(true); }}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2 mt-3 pl-2">
                      {(q.options ?? [q.optionA, q.optionB, q.optionC, q.optionD]).map((text, i) => {
                        const opt = OPTION_LETTERS[i];
                        const isCorrect = q.correctAnswer.split(",").includes(opt);
                        return (
                          <div 
                            key={opt} 
                            className={`text-xs px-2 py-1.5 rounded border flex items-start gap-2 ${
                              isCorrect ? 'bg-green-50 border-green-200 text-green-900 font-medium' : 'bg-background text-muted-foreground border-border'
                            }`}
                          >
                            <span className="font-bold opacity-50 shrink-0">{opt}.</span>
                            <span className="line-clamp-2">{text}</span>
                            {isCorrect && <CheckCircle2 className="h-3 w-3 ml-auto shrink-0 mt-0.5" />}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
            
            {/* Pagination Controls */}
            {!isLoading && totalPages > 1 && (
              <div className="p-4 border-t bg-muted/5 flex items-center justify-between">
                <span className="text-sm text-muted-foreground">
                  Page {page} of {totalPages}
                </span>
                <div className="flex gap-2">
                  <Button 
                    variant="outline" 
                    size="sm"
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    disabled={page === 1}
                  >
                    Previous
                  </Button>
                  <Button 
                    variant="outline" 
                    size="sm"
                    onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                    disabled={page === totalPages}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Create/Edit Form Dialog */}
        <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
          <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{editingQuestion ? 'Edit Question' : 'Add New Question'}</DialogTitle>
              <DialogDescription>
                Provide the question text, options, and identify the correct answer(s).
              </DialogDescription>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit, () => {
                document.querySelectorAll("[role=dialog] details").forEach((d) => {
                  if (d.querySelector("[aria-invalid=true]")) (d as HTMLDetailsElement).open = true;
                });
                setTimeout(() => document.querySelectorAll<HTMLDetailsElement>("[role=dialog] details").forEach((d) => {
                  if (d.querySelector("[aria-invalid=true]")) d.open = true;
                }), 0);
              })} className="space-y-6 py-4">
                
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <FormField
                    control={form.control as any}
                    name="courseId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Course</FormLabel>
                        <Select 
                          onValueChange={(val) => field.onChange(parseInt(val))} 
                          defaultValue={field.value ? field.value.toString() : ""}
                          value={field.value ? field.value.toString() : ""}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select course" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {courses.map((c) => (
                              <SelectItem key={c.id} value={c.id.toString()}>{c.courseName}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control as any}
                    name="topic"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Topic / Chapter</FormLabel>
                        <FormControl>
                          <Input placeholder="e.g. MS Word Basics" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control as any}
                    name="difficulty"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Difficulty</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value} value={field.value}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select difficulty" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="easy">Easy</SelectItem>
                            <SelectItem value="medium">Medium</SelectItem>
                            <SelectItem value="hard">Hard</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control as any}
                  name="questionType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Question Type</FormLabel>
                      <Select onValueChange={(v) => v && field.onChange(v)} value={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="single">Single Answer MCQ</SelectItem>
                          <SelectItem value="multiple">Multiple Select MCQ</SelectItem>
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control as any}
                  name="question"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Question Text</FormLabel>
                      <FormControl>
                        <Textarea 
                          placeholder="Type your question here..." 
                          className="min-h-[100px] resize-none" 
                          {...field} 
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="space-y-4 border rounded-lg p-4 bg-muted/10">
                  <h4 className="font-semibold text-sm border-b pb-2">Answer Options</h4>
                  
                  {questionType === "multiple" ? (
                    <>
                      <MultiOptionsEditor control={form.control as any} list={optionList as any} />
                      {form.watch("options").filter((o) => o.correct).length < 2 && (
                        <p className="text-sm font-medium text-destructive">{form.formState.errors.correctAnswer?.message}</p>
                      )}
                    </>
                  ) : (
                  <FormField
                    control={form.control as any}
                    name="correctAnswer"
                    render={({ field }) => (
                      <FormItem className="space-y-0">
                        <RadioGroup
                          onValueChange={field.onChange}
                          defaultValue={field.value}
                          value={field.value}
                          className="grid grid-cols-1 gap-4"
                        >
                          {['A', 'B', 'C', 'D'].map((opt) => (
                            <div key={opt} className={`flex items-start space-x-2 border rounded-md p-3 ${field.value === opt ? 'bg-primary/5 border-primary/50' : 'bg-background'}`}>
                              <RadioGroupItem value={opt} id={`opt-${opt}`} className="mt-2" />
                              <div className="flex-1">
                                <Label htmlFor={`opt-${opt}`} className="font-bold cursor-pointer mb-1 block">
                                  Option {opt} {field.value === opt && <Badge variant="default" className="ml-2 py-0 h-4 text-[10px]">Correct</Badge>}
                                </Label>
                                <FormField
                                  control={form.control as any}
                                  name={`option${opt}` as keyof QuestionFormValues}
                                  render={({ field: optField }) => (
                                    <FormItem>
                                      <FormControl>
                                        <Input 
                                          placeholder={`Answer text for option ${opt}`} 
                                          {...optField} 
                                          value={optField.value as string}
                                        />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                              </div>
                            </div>
                          ))}
                        </RadioGroup>
                      </FormItem>
                    )}
                  />
                  )}
                </div>

                <TranslationFields control={form.control as any} optionIds={optionList.fields.map((f) => f.id)} />

                <DialogFooter className="pt-2 sticky -bottom-6 bg-background pb-6 -mb-6">
                  <Button type="button" variant="outline" onClick={() => setIsFormOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending}>
                    {createMutation.isPending || updateMutation.isPending ? "Saving..." : "Save Question"}
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>

        {/* Bulk Upload Dialog */}
        <Dialog open={isUploadOpen} onOpenChange={setIsUploadOpen}>
          <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Bulk Upload Questions</DialogTitle>
              <DialogDescription>
                Paste a JSON array of questions to add them all at once. For multiple-answer questions, list the options and put the correct letters as "A,C".
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>Target Course</Label>
                <Select value={uploadCourseId} onValueChange={setUploadCourseId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select course" />
                  </SelectTrigger>
                  <SelectContent>
                    {courses.map((c) => (
                      <SelectItem key={c.id} value={c.id.toString()}>{c.courseName}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              
              <div className="space-y-2">
                <div className="flex justify-between">
                  <Label>JSON Data</Label>
                  <span className="text-xs text-muted-foreground">Format: [&#123; "topic": "...", "question": "...", "optionA": "...", ... &#125;]</span>
                </div>
                <Textarea 
                  value={jsonInput}
                  onChange={(e) => setJsonInput(e.target.value)}
                  placeholder={BULK_EXAMPLE}
                  className="font-mono text-xs min-h-[300px]"
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsUploadOpen(false)}>
                Cancel
              </Button>
              <Button 
                onClick={handleBulkUpload} 
                disabled={uploadMutation.isPending || !jsonInput.trim()}
              >
                {uploadMutation.isPending ? "Processing..." : "Upload Questions"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Delete Confirmation */}
        <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete Question?</AlertDialogTitle>
              <AlertDialogDescription>
                This will permanently remove the question from the course question bank. This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction 
                onClick={() => deletingQuestion && deleteMutation.mutate({ id: deletingQuestion.id })} 
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                disabled={deleteMutation.isPending}
              >
                {deleteMutation.isPending ? "Deleting..." : "Yes, Delete"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

      </div>
    </AdminLayout>
  );
}
